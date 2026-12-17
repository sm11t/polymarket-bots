"""Read-only Spark demo for the presentation. Writes nothing.

    python demo/spark_peek.py            # default month 2026-11
    python demo/spark_peek.py 2026-03

Shows that the lake is partitioned by month (Spark only reads one folder),
counts that month's fills, and lists the busiest wallets with their class.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from config import LAKE, WALLET_SCORES, spark  # noqa: E402
from pyspark.sql import Window, functions as F  # noqa: E402

month = sys.argv[1] if len(sys.argv) > 1 else "2026-11"
s = spark("demo-peek")
s.sparkContext.setLogLevel("ERROR")

trades = s.read.parquet(str(LAKE / "trades")).where(F.col("month") == month)
print(f"\nmonth {month}: {trades.count():,} fills  (partition pruning: only this folder is read)")

sides = trades.select(F.explode(F.array("maker_id", "taker_id")).alias("wallet_id"), "usd")
top = (sides.groupBy("wallet_id").agg(F.count("*").alias("fills"), F.round(F.sum("usd")).alias("usd"))
       .orderBy(F.desc("fills")).limit(10))
cls = s.read.parquet(str(WALLET_SCORES)).select("wallet_id", "cls", F.round("p_bot", 3).alias("p_bot"))
print("busiest wallets this month, with their class from the classifier:")
top.join(F.broadcast(cls), "wallet_id", "left").orderBy(F.desc("fills")).show(truncate=False)

print("bot share of wallet-side volume this month:")
(sides.join(F.broadcast(cls.select("wallet_id", "cls")), "wallet_id", "left")
 .groupBy(F.coalesce("cls", F.lit("casual")).alias("cls"))
 .agg(F.round(F.sum("usd") / 1e6, 1).alias("usd_millions"))
 .withColumn("share", F.round(F.col("usd_millions") / F.sum("usd_millions").over(Window.partitionBy()), 3))
 .orderBy(F.desc("usd_millions")).show())
s.stop()
