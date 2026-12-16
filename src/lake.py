"""Stage 2: turn the raw 51 GB trades file into a month-partitioned data lake.

Usage:
    python src/lake.py                 # full history
    python src/lake.py --input data/sample/trades_2026-03-15.parquet   # dev run

What it does (all in Spark):
  * casts the uint64 columns (which Spark reads as decimal(20,0)) to long
  * replaces the two 42-character wallet strings with 64-bit xxhash ids, which
    cuts shuffle size for every later groupBy on wallets by roughly 4x
  * keeps only the columns later stages use and adds a month column
  * writes data/lake/trades/month=YYYY-MM/ (zstd Parquet), so later stages can
    prune by month and work on one month at a time
  * writes data/lake/wallets (wallet_id -> address) for lookups and checks that
    the hash produced no collisions
"""
import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import TRADES, TRADES_RAW, WALLETS, spark  # noqa: E402
from pyspark.sql import functions as F  # noqa: E402


def build(input_path):
    s = spark("lake")
    t0 = time.time()
    raw = s.read.parquet(str(input_path))

    trades = raw.select(
        F.col("timestamp").cast("long").alias("ts"),
        F.col("block_number").cast("long").alias("block"),
        F.col("log_index").cast("int").alias("log_index"),
        F.col("market_id").cast("long").alias("market_id"),
        F.xxhash64("maker").alias("maker_id"),
        F.xxhash64("taker").alias("taker_id"),
        F.col("price"),
        F.col("usd_amount").alias("usd"),
        F.col("token_amount").alias("tokens"),
        (F.col("maker_direction") == "BUY").alias("maker_buy"),
        F.when(F.col("nonusdc_side") == "token1", 1).otherwise(2).cast("tinyint").alias("tok"),
        F.date_format(F.from_unixtime(F.col("timestamp").cast("long")), "yyyy-MM").alias("month"),
    )
    # the raw file is already grouped by month, so each input split maps to one
    # or two months and partitionBy needs no shuffle
    trades.write.mode("overwrite").partitionBy("month").parquet(str(TRADES))
    print(f"trades lake written in {time.time() - t0:.0f}s", flush=True)

    t1 = time.time()
    addrs = (raw.select(F.col("maker").alias("address"))
             .union(raw.select(F.col("taker").alias("address")))
             .distinct()
             .withColumn("wallet_id", F.xxhash64("address")))
    addrs.write.mode("overwrite").parquet(str(WALLETS))
    w = s.read.parquet(str(WALLETS))
    n_addr = w.count()
    n_ids = w.select("wallet_id").distinct().count()
    print(f"wallets: {n_addr:,} addresses, {n_ids:,} distinct ids "
          f"({'no collisions' if n_addr == n_ids else 'COLLISION'}) in {time.time() - t1:.0f}s")

    lake = s.read.parquet(str(TRADES))
    print(lake.groupBy("month").count().orderBy("month").toPandas().to_string(index=False))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", default=str(TRADES_RAW))
    build(ap.parse_args().input)
