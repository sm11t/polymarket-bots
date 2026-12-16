"""Stage 3: per-wallet behaviour features (PySpark).

Usage:
    python src/features.py                       # all months in the lake
    python src/features.py --months 2026-03      # one month (dev)

Every fill has two wallets (maker and taker), so we first "explode" each trade
into two wallet-side rows. 1.42B trades become 2.85B wallet-side rows. From
those we build five groups of features, each a separate distributed
aggregation keyed by wallet_id:

  1. activity      - fills, volume, markets, days, 10-minute windows, sizes,
                     maker share, buy share, price-level mix
  2. timing        - one window pass over each wallet's time-sorted fills:
                     block bursts (a person clicking cannot land 10 fills in
                     one 2-second Polygon block; a bot sweeping a book can)
                     and gaps (lag(ts): median / 10th pct seconds between the
                     blocks a wallet traded in)
  3. clock profile - fills per hour of day (UTC) -> active hours, entropy and
                     the longest quiet stretch (people sleep, bots do not)
  4. daily         - hours traded on each UTC day -> share of busy days that
                     were round-the-clock (20+ hours), max hours in any day
  5. two-sided     - share of markets where the wallet both bought and sold
                     (market makers quote both sides)

Output: data/processed/wallet_features (one row per wallet).
"""
import argparse
import math
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import TRADES, WALLET_FEATURES, spark  # noqa: E402
from pyspark.sql import Window  # noqa: E402
from pyspark.sql import functions as F  # noqa: E402


def wallet_sides(trades):
    """One row per (trade, wallet) with the wallet's own direction."""
    cols = ["ts", "block", "market_id", "price", "usd", "tok", "month"]
    maker = trades.select(F.col("maker_id").alias("wallet_id"), F.lit(1).cast("tinyint").alias("is_maker"),
                          F.col("maker_buy").alias("buy"), *cols)
    taker = trades.select(F.col("taker_id").alias("wallet_id"), F.lit(0).cast("tinyint").alias("is_maker"),
                          (~F.col("maker_buy")).alias("buy"), *cols)
    return maker.unionByName(taker)


def activity(sides):
    hour = F.hour(F.from_unixtime("ts"))
    dow = F.dayofweek(F.from_unixtime("ts"))
    return sides.groupBy("wallet_id").agg(
        F.count("*").alias("n_fills"),
        F.sum("usd").alias("usd_total"),
        F.avg("usd").alias("usd_mean"),
        F.stddev("usd").alias("usd_std"),
        F.percentile_approx("usd", 0.5, 200).alias("usd_median"),
        F.avg("is_maker").alias("maker_share"),
        F.avg(F.col("buy").cast("int")).alias("buy_share"),
        F.avg(((F.col("price") < 0.05) | (F.col("price") > 0.95)).cast("int")).alias("extreme_price_share"),
        F.avg(((F.col("price") >= 0.4) & (F.col("price") <= 0.6)).cast("int")).alias("mid_price_share"),
        F.avg((F.col("usd") < 1).cast("int")).alias("sub_dollar_share"),
        F.avg(dow.isin(1, 7).cast("int")).alias("weekend_share"),
        F.approx_count_distinct("market_id").alias("n_markets"),
        F.approx_count_distinct(F.to_date(F.from_unixtime("ts"))).alias("n_days"),
        F.approx_count_distinct(F.floor(F.col("ts") / 600)).alias("n_windows10"),
        F.approx_count_distinct("month").alias("n_months"),
        F.min("ts").alias("first_ts"),
        F.max("ts").alias("last_ts"),
        F.approx_count_distinct(hour).alias("n_hours_seen"),
    )


def block_bursts(sides):
    per_block = sides.groupBy("wallet_id", "block").agg(F.count("*").alias("c"))
    return per_block.groupBy("wallet_id").agg(
        F.max("c").alias("max_fills_per_block"),
        F.try_divide(F.sum(F.when(F.col("c") >= 2, F.col("c")).otherwise(0)), F.sum("c")).alias("multi_fill_block_share"),
        F.avg("c").alias("fills_per_active_block"),
    )


def _clock_stats(pdf_iter):
    """Entropy, active hours and longest circular run of empty hours."""
    for pdf in pdf_iter:
        counts = pdf[[f"h{h}" for h in range(24)]].fillna(0).to_numpy()
        rows = []
        for c in counts:
            tot = c.sum()
            p = c[c > 0] / tot
            ent = float(-(p * [math.log2(x) for x in p]).sum()) if tot else 0.0
            empty = list(c == 0) * 2
            best = run = 0
            for e in empty:
                run = run + 1 if e else 0
                best = max(best, run)
            rows.append((ent, int((c > 0).sum()), min(best, 24)))
        out = pd.DataFrame(rows, columns=["hour_entropy", "active_hours", "longest_quiet_hours"])
        out.insert(0, "wallet_id", pdf["wallet_id"].values)
        yield out


def clock_profile(sides):
    hourly = (sides.withColumn("h", F.hour(F.from_unixtime("ts")))
              .groupBy("wallet_id").pivot("h", list(range(24))).count())
    hourly = hourly.toDF("wallet_id", *[f"h{h}" for h in range(24)])
    schema = "wallet_id long, hour_entropy double, active_hours int, longest_quiet_hours int"
    return hourly.mapInPandas(_clock_stats, schema)


class _WalletTimer:
    """Running timing stats for one wallet while its fills stream past in
    (ts, block) order. Memory stays small even for a 21M-fill wallet: gaps
    are kept as arrays until there are too many, then folded into a
    histogram of whole seconds."""
    MAX_GAPS = 2_000_000
    HIST = 86_401  # 0 s .. 1 day; longer gaps are clipped to 1 day

    def __init__(self, wid):
        self.wid, self.n, self.blocks, self.max_c, self.multi = wid, 0, 0, 0, 0
        self.last_block = self.last_ts = None
        self.open_c = 0
        self.gaps, self.n_gaps, self.hist = [], 0, None

    def add(self, ts, blk):
        n = len(ts)
        prev_b = np.concatenate(([self.last_block if self.last_block is not None else -1], blk[:-1]))
        prev_t = np.concatenate(([self.last_ts if self.last_ts is not None else -1], ts[:-1]))
        new = blk != prev_b
        if self.last_block is None:
            new[0] = True
        # gaps: time from the previous active block to this one
        has_prev = new.copy()
        if self.last_block is None:
            has_prev[0] = False
        g = (ts - prev_t)[has_prev]
        if len(g):
            self._add_gaps(g)
        # block run lengths; the first run may continue the block left open last batch
        run = np.cumsum(new) - (1 if new[0] else 0)
        counts = np.bincount(run)
        if not new[0]:
            counts[0] += self.open_c
        elif self.last_block is not None:
            self._close(self.open_c)
        closed = counts[:-1]
        if len(closed):
            self.blocks += len(closed)
            self.max_c = max(self.max_c, int(closed.max()))
            self.multi += int(closed[closed >= 2].sum())
        self.open_c = int(counts[-1])
        self.n += n
        self.last_block, self.last_ts = int(blk[-1]), int(ts[-1])

    def _close(self, c):
        if c:
            self.blocks += 1
            self.max_c = max(self.max_c, c)
            self.multi += c if c >= 2 else 0

    def _add_gaps(self, g):
        self.n_gaps += len(g)
        if self.hist is not None:
            self.hist += np.bincount(np.minimum(g, self.HIST - 1), minlength=self.HIST)
            return
        self.gaps.append(g)
        if self.n_gaps > self.MAX_GAPS:
            allg = np.concatenate(self.gaps)
            self.hist = np.bincount(np.minimum(allg, self.HIST - 1), minlength=self.HIST)
            self.gaps = []

    def result(self):
        self._close(self.open_c)
        self.open_c = 0
        if self.n_gaps == 0:
            med = p10 = le2 = None
        elif self.hist is not None:
            cum = np.cumsum(self.hist)
            med = int(np.searchsorted(cum, 0.5 * cum[-1]))
            p10 = int(np.searchsorted(cum, 0.1 * cum[-1]))
            le2 = float(cum[2] / cum[-1])
        else:
            allg = np.concatenate(self.gaps)
            med, p10 = float(np.median(allg)), float(np.quantile(allg, 0.1))
            le2 = float((allg <= 2).mean())
        return (self.wid, self.max_c, self.multi / self.n if self.n else 0.0,
                self.n / self.blocks if self.blocks else None, med, p10, le2, self.n_gaps)


def _timing_partition(batches):
    """mapInPandas body. Rows arrive sorted by (wallet_id, ts, block) and one
    wallet can span many Arrow batches, so state carries across batches."""
    cur, out = None, []
    for pdf in batches:
        w = pdf["wallet_id"].to_numpy()
        ts = pdf["ts"].to_numpy()
        blk = pdf["block"].to_numpy()
        cuts = np.flatnonzero(w[1:] != w[:-1]) + 1
        starts = np.concatenate(([0], cuts))
        ends = np.concatenate((cuts, [len(w)]))
        for a, b in zip(starts, ends):
            wid = int(w[a])
            if cur is None or cur.wid != wid:
                if cur is not None:
                    out.append(cur.result())
                cur = _WalletTimer(wid)
            cur.add(ts[a:b], blk[a:b])
        if len(out) >= 50_000:
            yield pd.DataFrame(out, columns=_TIMING_COLS)
            out = []
    if cur is not None:
        out.append(cur.result())
    if out:
        yield pd.DataFrame(out, columns=_TIMING_COLS)


_TIMING_COLS = ["wallet_id", "max_fills_per_block", "multi_fill_block_share", "fills_per_active_block",
                "gap_median_s", "gap_p10_s", "gap_le2s_share", "n_actions"]


def timing(sides):
    """Block bursts and gaps in one shuffle, streamed.

    Rows are hash-partitioned by wallet, sorted within each partition by
    (wallet, ts, block), and walked once by _timing_partition. The first
    version used Window functions, but a window buffers a wallet's whole
    history before emitting anything; the busiest wallet has 21M fills, and
    those buffers spilled in 4,096-row pieces until a few tasks ran for an
    hour. Streaming over sorted rows needs constant memory per wallet.
    """
    schema = ("wallet_id long, max_fills_per_block long, multi_fill_block_share double, "
              "fills_per_active_block double, gap_median_s double, gap_p10_s double, "
              "gap_le2s_share double, n_actions long")
    return (sides.select("wallet_id", "ts", "block")
            .repartition(800, "wallet_id")
            .sortWithinPartitions("wallet_id", "ts", "block")
            .mapInPandas(_timing_partition, schema))


def daily(sides):
    """Per UTC day: which hours the wallet traded in (24-bit mask), then per
    wallet how many of its busy days (10+ fills) were round-the-clock.
    Counting hours over a wallet's whole life is not enough: a person who
    trades for a year at different times also covers all 24 hours."""
    per_day = (sides.select("wallet_id", (F.col("ts") / 86400).cast("long").alias("day"),
                            F.hour(F.from_unixtime("ts")).alias("h"))
               .groupBy("wallet_id", "day")
               .agg(F.count("*").alias("n"), F.bit_or(F.expr("shiftleft(1, h)")).alias("mask"))
               .withColumn("hours", F.bit_count("mask")))
    busy = F.col("n") >= 10
    return per_day.groupBy("wallet_id").agg(
        F.max("hours").alias("max_hours_per_day"),
        F.avg(F.when(busy, F.col("hours"))).alias("avg_hours_busy_day"),
        F.avg(F.when(busy, (F.col("hours") >= 20).cast("int"))).alias("allday_share"),
        F.sum(busy.cast("int")).alias("busy_days"),
    )


def two_sided(sides):
    per_mkt = sides.groupBy("wallet_id", "market_id").agg(
        F.max(F.col("buy").cast("int")).alias("b"),
        F.min(F.col("buy").cast("int")).alias("s_inv"),
        # min != max instead of countDistinct: an exact distinct inside a
        # multi-aggregate makes Spark Expand (duplicate) every input row
        (F.min("tok") != F.max("tok")).alias("both_toks"),
    )
    return per_mkt.groupBy("wallet_id").agg(
        F.avg(((F.col("b") == 1) & (F.col("s_inv") == 0)).cast("int")).alias("two_sided_market_share"),
        F.avg(F.col("both_toks").cast("int")).alias("both_tokens_market_share"),
    )


def build(months=None):
    s = spark("features", partitions=800)
    trades = s.read.parquet(str(TRADES))
    if months:
        trades = trades.where(F.col("month").isin(months))
    sides = wallet_sides(trades)

    parts = {}
    tmp = WALLET_FEATURES.parent / "_feature_parts"
    for name, fn in [("activity", activity), ("timing", timing), ("clock", clock_profile),
                     ("daily", daily), ("two_sided", two_sided)]:
        t = time.time()
        if (tmp / name / "_SUCCESS").exists() and not months:
            # resume: a finished part from an earlier run is reused
            parts[name] = s.read.parquet(str(tmp / name))
            print(f"  {name:10s} reused", flush=True)
            continue
        fn(sides).write.mode("overwrite").parquet(str(tmp / name))
        parts[name] = s.read.parquet(str(tmp / name))
        print(f"  {name:10s} {time.time() - t:6.0f}s", flush=True)

    feats = parts["activity"]
    for name in ["timing", "clock", "daily", "two_sided"]:
        feats = feats.join(parts[name], "wallet_id", "left")
    span_days = (F.col("last_ts") - F.col("first_ts")) / 86400.0
    feats = (feats
             .withColumn("span_days", span_days)
             .withColumn("usd_cv", F.try_divide(F.col("usd_std"), F.col("usd_mean")))
             .withColumn("fills_per_day", F.col("n_fills") / F.greatest(F.col("n_days"), F.lit(1)))
             .withColumn("window_coverage", F.least(F.lit(1.0), F.col("n_windows10") /
                         F.greatest(F.lit(1.0), (F.col("last_ts") - F.col("first_ts")) / 600.0 + 1)))
             .withColumn("markets_per_day", F.col("n_markets") / F.greatest(F.col("n_days"), F.lit(1)))
             .fillna(0, subset=["usd_cv", "usd_std", "multi_fill_block_share", "allday_share", "busy_days"]))
    feats.write.mode("overwrite").parquet(str(WALLET_FEATURES))
    out = s.read.parquet(str(WALLET_FEATURES))
    print(f"wallet_features: {out.count():,} wallets, {len(out.columns)} columns")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--months", nargs="*")
    t0 = time.time()
    build(ap.parse_args().months)
    print(f"done in {time.time() - t0:.0f}s")
