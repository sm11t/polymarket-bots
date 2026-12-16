"""Bot radar: Spark Structured Streaming over the Kafka trade feed.

Usage (Kafka and MongoDB running, producer started in another terminal):
    python stream/bot_radar.py

For every 1-minute window of chain time it computes:
  * fills and USD volume
  * share of volume with a known bot on at least one side
  * wallets not seen in the historical scores ("new wallets")
  * "emerging bots": wallets not classified as bots that already did >= 30
    fills inside the minute. These are the alerts a market operator would
    look at first.

The historical wallet classes (data/processed/wallet_scores) are a static
table broadcast-joined to the stream. Results go to MongoDB collection
live_radar (one doc per window, upserted each micro-batch) and live_alerts.
"""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
os.environ.setdefault("PYSPARK_SUBMIT_ARGS",
                      "--packages org.apache.spark:spark-sql-kafka-0-10_2.13:4.0.1 pyspark-shell")
from config import DATA, WALLET_SCORES, spark  # noqa: E402
from pymongo import MongoClient, UpdateOne  # noqa: E402
from pyspark.sql import functions as F  # noqa: E402
from pyspark.sql.types import (BooleanType, DoubleType, IntegerType, LongType,  # noqa: E402
                               StructField, StructType)

SCHEMA = StructType([
    StructField("ts", LongType()), StructField("block", LongType()), StructField("market_id", LongType()),
    StructField("maker_id", LongType()), StructField("taker_id", LongType()), StructField("price", DoubleType()),
    StructField("usd", DoubleType()), StructField("tokens", DoubleType()), StructField("maker_buy", BooleanType()),
    StructField("tok", IntegerType()), StructField("event_time", LongType()),
])
MONGO_URI = os.environ.get("MONGO_URI", "mongodb://localhost:27017")


def write_batch(df, epoch_id):
    rows = df.collect()
    if not rows:
        return
    db = MongoClient(MONGO_URI)["polybots"]
    db.live_radar.bulk_write([
        UpdateOne({"window_start": r["window_start"]}, {"$set": r.asDict()}, upsert=True) for r in rows])


def write_alerts(df, epoch_id):
    rows = df.collect()
    if not rows:
        return
    db = MongoClient(MONGO_URI)["polybots"]
    db.live_alerts.bulk_write([
        UpdateOne({"window_start": r["window_start"], "wallet_id": r["wallet_id"]},
                  {"$set": r.asDict()}, upsert=True) for r in rows])


def main():
    s = spark("bot-radar", mem="6g", partitions=16)
    scores = s.read.parquet(str(WALLET_SCORES)).select("wallet_id", "cls").cache()
    scores.count()

    raw = (s.readStream.format("kafka")
           .option("kafka.bootstrap.servers", os.environ.get("KAFKA", "localhost:9092"))
           .option("subscribe", "polymarket.trades").option("startingOffsets", "latest").load())
    trades = (raw.select(F.from_json(F.col("value").cast("string"), SCHEMA).alias("t")).select("t.*")
              .withColumn("event_ts", F.col("event_time").cast("timestamp")))

    mk = scores.select(F.col("wallet_id").alias("maker_id"), F.col("cls").alias("maker_cls"))
    tk = scores.select(F.col("wallet_id").alias("taker_id"), F.col("cls").alias("taker_cls"))
    j = trades.join(F.broadcast(mk), "maker_id", "left").join(F.broadcast(tk), "taker_id", "left")
    bot_side = (F.col("maker_cls") == "bot") | (F.col("taker_cls") == "bot")

    radar = (j.withWatermark("event_ts", "2 minutes")
             .groupBy(F.window("event_ts", "1 minute").alias("w"))
             .agg(F.count("*").alias("fills"), F.sum("usd").alias("usd"),
                  F.sum(F.when(bot_side, F.col("usd")).otherwise(0)).alias("bot_usd"),
                  F.sum((F.col("maker_cls").isNull() | F.col("taker_cls").isNull()).cast("int")).alias("new_wallet_fills"),
                  F.approx_count_distinct("maker_id").alias("makers"),
                  F.approx_count_distinct("taker_id").alias("takers"))
             .select(F.col("w.start").cast("long").alias("window_start"), "fills", "usd", "bot_usd",
                     (F.col("bot_usd") / F.col("usd")).alias("bot_share"), "new_wallet_fills", "makers", "takers"))

    sides = (j.select("event_ts", "usd", F.col("maker_id").alias("wallet_id"), F.col("maker_cls").alias("cls"))
             .unionByName(j.select("event_ts", "usd", F.col("taker_id").alias("wallet_id"),
                                   F.col("taker_cls").alias("cls"))))
    alerts = (sides.where(F.col("cls").isNull() | (F.col("cls") != "bot"))
              .withWatermark("event_ts", "2 minutes")
              .groupBy(F.window("event_ts", "1 minute").alias("w"), "wallet_id", "cls")
              .agg(F.count("*").alias("fills"), F.sum("usd").alias("usd"))
              .where(F.col("fills") >= 30)
              .select(F.col("w.start").cast("long").alias("window_start"), F.col("wallet_id").cast("string"),
                      F.coalesce("cls", F.lit("unseen")).alias("cls"), "fills", "usd"))

    ck = DATA / "stream-checkpoints"
    q1 = (radar.writeStream.outputMode("update").foreachBatch(write_batch)
          .option("checkpointLocation", str(ck / "radar")).trigger(processingTime="5 seconds").start())
    q2 = (alerts.writeStream.outputMode("update").foreachBatch(write_alerts)
          .option("checkpointLocation", str(ck / "alerts")).trigger(processingTime="5 seconds").start())
    print("bot radar running; writing to MongoDB polybots.live_radar / live_alerts", flush=True)
    s.streams.awaitAnyTermination()


if __name__ == "__main__":
    main()
