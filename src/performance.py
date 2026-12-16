"""Stage 5: who wins? Markout-to-resolution P&L, money flows, wash filter,
and market accuracy vs bot share.

Usage:
    python src/performance.py

Per-fill P&L ("markout to resolution"): a fill that buys q tokens at price p
in a market whose token later pays 1 earns q * (1 - p); if the token pays 0
it loses q * p. The seller gets the opposite. Maker P&L = -(taker P&L), so
every resolved trade moves a known amount of money from one wallet to the
other. We do not need each wallet's full position history, which matters
because splits, merges and redemptions are not in the trades table.

Fees and Polymarket's liquidity rewards are not in the data, so the numbers
are gross trading P&L. Rewards go to makers, which are mostly bots, so bot
P&L is if anything understated.

Wash filter: for each (wallet pair, market) we net the tokens that moved
between the two wallets. Pairs that traded >= 4 times in both directions,
>= $100 gross, and ended with < 10% net position change are flagged as
round-tripping, and those trades are left out of the P&L and share numbers.

Outputs (small tables, data/processed/results/*.parquet):
    monthly_share, perf_by_class, perf_by_class_category, perf_by_class_month,
    flows, wallet_pnl, market_accuracy, wash_summary
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import MARKETS, RESULTS, TRADES, WALLET_SCORES, WASH_PAIRS, spark  # noqa: E402
from pyspark.sql import functions as F  # noqa: E402


def timed(name, fn):
    t = time.time()
    out = fn()
    print(f"  {name:22s} {time.time() - t:6.0f}s", flush=True)
    return out


def wash_pairs(trades):
    a = F.least("maker_id", "taker_id")
    b = F.greatest("maker_id", "taker_id")
    a_buys = F.when(F.col("maker_id") == a, F.col("maker_buy")).otherwise(~F.col("maker_buy"))
    # buying token2 is economically selling token1, so put everything on token1
    sign = F.when(a_buys == (F.col("tok") == 1), 1.0).otherwise(-1.0)
    g = (trades.withColumn("a", a).withColumn("b", b).withColumn("signed", sign * F.col("tokens"))
         .groupBy("a", "b", "market_id")
         .agg(F.count("*").alias("n"), F.sum("usd").alias("usd"), F.sum("tokens").alias("gross_tokens"),
              F.sum("signed").alias("net_tokens"),
              F.sum((F.col("signed") > 0).cast("int")).alias("n_up"),
              F.sum((F.col("signed") < 0).cast("int")).alias("n_down")))
    return g.where((F.col("n") >= 4) & (F.col("n_up") > 0) & (F.col("n_down") > 0) & (F.col("usd") >= 100)
                   & (F.abs(F.col("net_tokens")) < 0.1 * F.col("gross_tokens")))


def build():
    s = spark("performance", partitions=800)
    s.conf.set("spark.sql.autoBroadcastJoinThreshold", str(256 * 1024 * 1024))
    RESULTS.mkdir(parents=True, exist_ok=True)
    trades = s.read.parquet(str(TRADES))
    markets = s.read.parquet(str(MARKETS)).select("market_id", "winner", "category")
    scores = s.read.parquet(str(WALLET_SCORES)).select("wallet_id", "cls")

    # ---- wash pairs ---------------------------------------------------------
    timed("wash pairs", lambda: wash_pairs(trades).write.mode("overwrite").parquet(str(WASH_PAIRS)))
    wash = s.read.parquet(str(WASH_PAIRS)).select("a", "b", "market_id").withColumn("wash", F.lit(True))

    # ---- enrich every trade ------------------------------------------------
    mk = scores.select(F.col("wallet_id").alias("maker_id"), F.col("cls").alias("maker_cls"))
    tk = scores.select(F.col("wallet_id").alias("taker_id"), F.col("cls").alias("taker_cls"))
    payout = F.when(F.col("winner") == F.col("tok"), 1.0).otherwise(0.0)
    t = (trades
         .withColumn("a", F.least("maker_id", "taker_id")).withColumn("b", F.greatest("maker_id", "taker_id"))
         .join(wash, ["a", "b", "market_id"], "left")
         .join(F.broadcast(markets), "market_id", "left")
         .join(F.broadcast(mk), "maker_id", "left")
         .join(F.broadcast(tk), "taker_id", "left")
         .withColumn("wash", F.coalesce("wash", F.lit(False)))
         .withColumn("category", F.coalesce("category", F.lit("unlisted")))
         .withColumn("resolved", F.col("winner").isNotNull())
         .withColumn("maker_pnl", F.when(F.col("resolved"),
                     F.col("tokens") * (payout - F.col("price")) * F.when(F.col("maker_buy"), 1.0).otherwise(-1.0))))
    enriched = RESULTS.parent / "_trades_enriched"
    timed("enrich trades", lambda: t.select(
        "month", "ts", "market_id", "maker_id", "taker_id", "maker_cls", "taker_cls", "category", "price",
        "tok", "maker_buy", "usd", "tokens", "wash", "resolved", "winner", "maker_pnl")
        .write.mode("overwrite").partitionBy("month").parquet(str(enriched)))
    e = s.read.parquet(str(enriched))

    # wallet-side view: each trade twice, once per wallet, with that wallet's P&L
    side_cols = ["month", "ts", "market_id", "category", "usd", "wash", "resolved"]
    sides = (e.select(*side_cols, F.col("maker_id").alias("wallet_id"), F.col("maker_cls").alias("cls"),
                      F.lit("maker").alias("role"), F.col("maker_pnl").alias("pnl"))
             .unionByName(e.select(*side_cols, F.col("taker_id").alias("wallet_id"),
                                   F.col("taker_cls").alias("cls"), F.lit("taker").alias("role"),
                                   (-F.col("maker_pnl")).alias("pnl"))))
    clean = sides.where(~F.col("wash"))

    def save(df, name):
        df.coalesce(1).write.mode("overwrite").parquet(str(RESULTS / name))

    timed("wash summary", lambda: save(
        e.groupBy("month").agg(F.count("*").alias("trades"), F.sum("usd").alias("usd"),
                               F.sum(F.when(F.col("wash"), F.col("usd")).otherwise(0)).alias("wash_usd"),
                               F.sum(F.col("wash").cast("int")).alias("wash_trades")), "wash_summary"))

    timed("monthly share", lambda: save(
        clean.groupBy("month", "cls", "role").agg(F.count("*").alias("fills"), F.sum("usd").alias("usd"),
                                                  F.approx_count_distinct("wallet_id").alias("wallets")),
        "monthly_share"))

    agg = [F.count("*").alias("fills"), F.sum("usd").alias("usd"), F.sum("pnl").alias("pnl"),
           F.approx_count_distinct("wallet_id").alias("wallets")]
    res = clean.where("resolved")
    timed("perf by class", lambda: save(res.groupBy("cls", "role").agg(*agg), "perf_by_class"))
    timed("perf by category", lambda: save(res.groupBy("cls", "category").agg(*agg), "perf_by_class_category"))
    timed("perf by month", lambda: save(res.groupBy("cls", "month").agg(*agg), "perf_by_class_month"))

    timed("flows", lambda: save(
        e.where(F.col("resolved") & ~F.col("wash"))
         .groupBy("maker_cls", "taker_cls", "category")
         .agg(F.count("*").alias("trades"), F.sum("usd").alias("usd"),
              F.sum("maker_pnl").alias("maker_pnl")), "flows"))

    timed("wallet pnl", lambda: res.groupBy("wallet_id", "cls")
          .agg(F.sum("usd").alias("usd"), F.sum("pnl").alias("pnl"), F.count("*").alias("fills"))
          .write.mode("overwrite").parquet(str(RESULTS / "wallet_pnl")))

    # ---- market accuracy -----------------------------------------------------
    # YES-price of each trade; the market's price at the halfway point of its
    # trading life (last trade before the midpoint) is scored against the result
    p1 = F.when(F.col("tok") == 1, F.col("price")).otherwise(1 - F.col("price"))
    m_e = e.where(F.col("resolved") & ~F.col("wash")).withColumn("p1", p1)
    life = m_e.groupBy("market_id").agg(F.min("ts").alias("t0"), F.max("ts").alias("t1"),
                                        F.count("*").alias("m_trades"), F.sum("usd").alias("m_usd"))
    bot_usd = (F.when(F.col("maker_cls") == "bot", F.col("usd")).otherwise(0)
               + F.when(F.col("taker_cls") == "bot", F.col("usd")).otherwise(0))
    m = (m_e.join(life, "market_id")
         .withColumn("mid", F.col("t0") + (F.col("t1") - F.col("t0")) / 2)
         .groupBy("market_id", "category", "winner", "m_trades", "m_usd", "t0", "t1")
         .agg(F.max_by("p1", F.when(F.col("ts") <= F.col("mid"), F.col("ts"))).alias("p_mid"),
              F.max_by("p1", "ts").alias("p_last"),
              F.try_divide(F.sum(bot_usd), 2 * F.sum("usd")).alias("bot_share"))
         .withColumn("y", (F.col("winner") == 1).cast("double"))
         .withColumn("brier_mid", (F.col("p_mid") - F.col("y")) ** 2)
         .withColumn("brier_last", (F.col("p_last") - F.col("y")) ** 2))
    timed("market accuracy", lambda: m.write.mode("overwrite").parquet(str(RESULTS / "market_accuracy")))


if __name__ == "__main__":
    t0 = time.time()
    build()
    print(f"done in {time.time() - t0:.0f}s")
