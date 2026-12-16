"""Stage 6: load the results into MongoDB for the dashboard and wallet lookups.

Usage:
    python src/serve.py                    # mongodb://localhost:27017, db "polybots"

Collections:
  wallets        one document per wallet with >= 20 fills: address, class,
                 p_bot, behaviour features, resolved volume and P&L.
                 Indexed on address, cls and p_bot so the dashboard can look
                 up any wallet or list the biggest bots in milliseconds.
  markets        resolved markets with question text, bot share and Brier
                 score (text index on question for search).
  monthly_share, perf_by_class, perf_by_class_category, flows, wash_summary
                 small aggregate tables, one document per row.

Spark does the joins and hands rows to pymongo in batches through
toLocalIterator, so the driver never holds the whole table.
"""
import os
import sys
import time
from pathlib import Path

import pandas as pd
from pymongo import ASCENDING, DESCENDING, TEXT, MongoClient

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import MARKETS, RESULTS, WALLET_FEATURES, WALLET_SCORES, WALLETS, spark  # noqa: E402
from pyspark.sql import functions as F  # noqa: E402

MONGO_URI = os.environ.get("MONGO_URI", "mongodb://localhost:27017")
DB = os.environ.get("MONGO_DB", "polybots")
BATCH = 20_000


def insert_stream(coll, df):
    coll.drop()
    buf, n = [], 0
    for row in df.toLocalIterator(prefetchPartitions=True):
        buf.append({k: v for k, v in row.asDict().items() if v is not None})
        if len(buf) >= BATCH:
            coll.insert_many(buf, ordered=False)
            n += len(buf)
            buf = []
    if buf:
        coll.insert_many(buf, ordered=False)
        n += len(buf)
    return n


def insert_small(coll, path):
    coll.drop()
    pdf = pd.read_parquet(path)
    recs = pdf.astype(object).where(pdf.notna(), None).to_dict(orient="records")
    if recs:
        coll.insert_many(recs)
    return len(recs)


def build():
    s = spark("serve")
    db = MongoClient(MONGO_URI)[DB]

    t = time.time()
    scores = s.read.parquet(str(WALLET_SCORES)).where(F.col("cls") != "casual")
    feats = s.read.parquet(str(WALLET_FEATURES)).select(
        "wallet_id", "usd_median", "buy_share", "extreme_price_share", "weekend_share", "first_ts", "last_ts")
    pnl = s.read.parquet(str(RESULTS / "wallet_pnl")).select(
        "wallet_id", F.col("usd").alias("resolved_usd"), F.col("pnl").alias("resolved_pnl"))
    addr = s.read.parquet(str(WALLETS))
    wallets = (scores.join(addr, "wallet_id", "left").join(feats, "wallet_id", "left")
               .join(pnl, "wallet_id", "left")
               .withColumn("return_per_usd", F.try_divide("resolved_pnl", "resolved_usd"))
               .withColumn("wallet_id", F.col("wallet_id").cast("string")))
    n = insert_stream(db.wallets, wallets)
    db.wallets.create_index([("address", ASCENDING)], unique=False)
    db.wallets.create_index([("cls", ASCENDING), ("usd_total", DESCENDING)])
    db.wallets.create_index([("p_bot", DESCENDING)])
    print(f"  wallets   {n:>10,} docs  {time.time() - t:5.0f}s", flush=True)

    t = time.time()
    q = s.read.parquet(str(MARKETS)).select("market_id", "question", "event_title", "end_date")
    mk = (s.read.parquet(str(RESULTS / "market_accuracy")).where(F.col("m_trades") >= 20)
          .join(q, "market_id", "left").withColumn("market_id", F.col("market_id").cast("string")))
    n = insert_stream(db.markets, mk)
    db.markets.create_index([("question", TEXT)])
    db.markets.create_index([("bot_share", DESCENDING)])
    print(f"  markets   {n:>10,} docs  {time.time() - t:5.0f}s", flush=True)

    for name in ["monthly_share", "perf_by_class", "perf_by_class_category", "perf_by_class_month",
                 "flows", "wash_summary"]:
        n = insert_small(db[name], RESULTS / name)
        print(f"  {name:22s} {n:>6,} docs")


if __name__ == "__main__":
    build()
