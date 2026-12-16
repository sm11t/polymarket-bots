"""Shared paths and the Spark session used by every pipeline stage."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
RAW = DATA / "raw" / "2026-12-14"
LAKE = DATA / "lake"
OUT = DATA / "processed"
MODELS = ROOT / "models"

TRADES_RAW = RAW / "trades.parquet"
MARKETS_RAW = RAW / "markets.parquet"
MANIFEST = DATA / "raw" / "manifest.json"

# lake tables written by src/lake.py and src/markets.py
TRADES = LAKE / "trades"            # one row per fill, partitioned by month
WALLETS = LAKE / "wallets"          # wallet_id -> address
MARKETS = LAKE / "markets"          # cleaned markets with outcome + category

# outputs of the analysis stages
WALLET_FEATURES = OUT / "wallet_features"
WALLET_SCORES = OUT / "wallet_scores"
WASH_PAIRS = OUT / "wash_pairs"
RESULTS = OUT / "results"           # small aggregate tables for the report/dashboard

os.environ.setdefault("JAVA_HOME", "/opt/homebrew/opt/openjdk@17")
os.environ.setdefault("PYSPARK_PYTHON", __import__("sys").executable)
# let Python workers import the pipeline modules (functions passed to mapInPandas)
os.environ["PYTHONPATH"] = os.pathsep.join(filter(None, [str(ROOT / "src"), os.environ.get("PYTHONPATH")]))


def spark(app="polymarket-bots", mem="10g", partitions=400):
    """Local Spark session. The same code runs on a cluster by changing master."""
    from pyspark.sql import SparkSession

    master = os.environ.get("SPARK_MASTER", "local[*]")
    tmp = DATA / "spark-tmp"
    tmp.mkdir(parents=True, exist_ok=True)
    s = (
        SparkSession.builder.appName(app)
        .master(master)
        .config("spark.driver.memory", mem)
        .config("spark.sql.shuffle.partitions", partitions)
        .config("spark.sql.session.timeZone", "UTC")
        .config("spark.sql.ansi.enabled", "false")
        .config("spark.sql.adaptive.enabled", "true")
        .config("spark.sql.adaptive.coalescePartitions.enabled", "true")
        .config("spark.sql.files.maxPartitionBytes", "256m")
        .config("spark.sql.parquet.compression.codec", "zstd")
        .config("spark.local.dir", str(tmp))
        .config("spark.driver.extraJavaOptions", "-XX:+UseG1GC")
        .config("spark.ui.showConsoleProgress", "false")
        .config("spark.sql.execution.arrow.maxRecordsPerBatch", "200000")
        .getOrCreate()
    )
    s.sparkContext.setLogLevel("WARN")
    return s
