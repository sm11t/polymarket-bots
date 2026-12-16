# Bots vs. Humans on Polymarket

CS-GY 6513 Big Data (Fall 2026) final project · Asmit Datta (ard10037)

Who actually trades on Polymarket, and who makes the money? This project takes every
on-chain fill since the exchange launched (1.42 billion of them, 51 GB of Parquet),
separates bot wallets from human ones with a weakly supervised Spark MLlib classifier,
and measures each group's volume share, return per dollar, the money that flows
between them, and whether bot-heavy markets forecast better.

## Pipeline

| Stage | Script | Engine | What it does |
|---|---|---|---|
| 1 | `src/ingest.py` | huggingface_hub / curl | Download trades + markets, resume with parallel ranges, verify rows and SHA-256 |
| 2 | `src/lake.py` | PySpark | Cast types, hash wallets to 64-bit ids, write a month-partitioned zstd lake |
| 2b | `src/markets.py` | PySpark | Market outcome (winning token) and category |
| 3 | `src/features.py` | PySpark | 2.85B wallet-side rows → 40 behaviour features per wallet |
| 4 | `src/classify.py` | Spark MLlib | Rule-based seed labels, two GBT models with cross-validation, p(bot) per wallet |
| 5 | `src/performance.py` | PySpark | Markout-to-resolution P&L, wash filter, maker×taker flows, market accuracy |
| 6 | `src/figures.py` | pandas / matplotlib | Report charts and `reports/summary.json` |
| 7 | `src/serve.py` | MongoDB | Wallet, market and result collections with indexes |
| live | `stream/producer.py`, `stream/bot_radar.py` | Kafka + Spark Structured Streaming | Replays trades, computes per-minute bot share and emerging-bot alerts |
| app | `dashboard/app.py` | Streamlit + Plotly | Dashboard over the results, wallet lookup and the live radar |

## Running it

Needs Python 3.12, Java 17, ~200 GB free disk, MongoDB (and Kafka for the live part).

```bash
brew install openjdk@17 mongodb/brew/mongodb-community kafka
uv venv .venv && uv pip install -r requirements.txt
export JAVA_HOME=/opt/homebrew/opt/openjdk@17

python src/ingest.py              # or: python src/ingest.py --ranges 8 to resume a partial download
./run_pipeline.sh                 # stages 2-7
streamlit run dashboard/app.py

# live radar (three terminals)
brew services start kafka
python stream/bot_radar.py
python stream/producer.py --day 2026-12-12 --speed 120
```

To run on a cluster, set `SPARK_MASTER` (for example `yarn` on Dataproc) and point the
paths in `src/config.py` at HDFS or GCS. Nothing else changes.

## Layout

```
src/         pipeline stages (config, ingest, lake, markets, features, classify, performance, figures, serve, diagram)
stream/      Kafka producer and Spark Structured Streaming bot radar
dashboard/   Streamlit app
notebooks/   01 raw data, 02 features and labels, 03 classifier, 04 results
reports/     report (.docx), presentation (.pptx), talking notes, figures, summary.json
data/        raw, lake and processed data (not in git)
```

## Data

[SII-WANGZJ/Polymarket_data](https://huggingface.co/datasets/SII-WANGZJ/Polymarket_data), release
2026-12-14, MIT licence. We use `trades.parquet` (1,422,998,687 rows) and `markets.parquet`
(6,428,845 rows).
