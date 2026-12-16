---
license: mit
language:
- en
pretty_name: Polymarket Data
size_categories:
- 1B<n<10B
task_categories:
- time-series-forecasting
tags:
- polymarket
- prediction-markets
- blockchain
- polygon
- finance
- trading
- on-chain
configs:
- config_name: trades
  data_files: "*/trades.parquet"
  default: true
- config_name: orderfilled
  data_files: "*/orderfilled.parquet"
- config_name: quant
  data_files: "*/quant.parquet"
- config_name: users
  data_files: "*/users.parquet"
- config_name: markets
  data_files: "2026-12-14/markets.parquet"
---

<div align="center">

<h1>Polymarket Data</h1>

<h3>Complete on-chain trading history of Polymarket, ready for analysis</h3>

<p style="max-width: 750px; margin: 0 auto;">
7.4 billion on-chain trading records from Polymarket's CLOB exchange contracts on Polygon, from the CLOB launch (November 2022) to December 2026, in five analysis-ready tables: raw events, trades linked to markets, market metadata, a unified YES-price view and a per-wallet view.
</p>

<p>
<b>Zhengjie Wang</b><sup>1,2</sup>, <b>Leiyu Chao</b><sup>1,3</sup>, <b>Yu Bao</b><sup>1,4</sup>, <b>Lian Cheng</b><sup>1,3</sup>, <b>Jianhan Liao</b><sup>1,5</sup>, <b>Yikang Li</b><sup>1,†</sup>
</p>

<p>
<sup>1</sup>Shanghai Innovation Institute &nbsp;&nbsp; <sup>2</sup>Westlake University &nbsp;&nbsp; <sup>3</sup>Shanghai Jiao Tong University
<br>
<sup>4</sup>Harbin Institute of Technology &nbsp;&nbsp; <sup>5</sup>Fudan University
</p>

<p>
<sup>†</sup>Corresponding author
</p>

</div>

<p align="center">
  <a href="https://huggingface.co/datasets/SII-WANGZJ/Polymarket_data">
    <img src="https://img.shields.io/badge/Hugging%20Face-Dataset-yellow.svg" alt="HuggingFace Dataset"/>
  </a>
  <a href="https://github.com/SII-WANGZJ/Polymarket_data">
    <img src="https://img.shields.io/badge/GitHub-Code-black.svg?logo=github" alt="GitHub Repository"/>
  </a>
  <a href="https://github.com/SII-WANGZJ/Polymarket_data/blob/main/LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License"/>
  </a>
  <a href="#data-quality">
    <img src="https://img.shields.io/badge/Data-Verified-green.svg" alt="Data Quality"/>
  </a>
</p>

---

## TL;DR

- **What**: every `OrderFilled` event emitted by Polymarket's CLOB exchange contracts on Polygon, from the CLOB launch (first record 2022-11-21 UTC) through **2026-12-12 23:59:59 UTC**.
- **Size**: 7.41 billion rows, 311 GB of Parquet, 6.4 million markets.
- **Tables**: `trades` (recommended), `orderfilled` (raw events), `markets`, `quant` (YES-price view), `users` (per-wallet view).
- **Layout**: one folder per release. The first folder, `2026-12-14/`, holds the full history; each later folder holds only the trades added since the previous release. Read all folders together for the full history.
- **Load**: `load_dataset("SII-WANGZJ/Polymarket_data", "trades")`, or download the files and query them with DuckDB or Polars (see [Quick Start](#quick-start)).

## What's New (2026-12-14 release)

- **New folder layout**: the files now live in release folders instead of the repository root. This release is `2026-12-14/`. Future releases add a new folder with only the new trades, so updating a local copy means downloading only the newest folder. See [Repository Layout and Updates](#repository-layout-and-updates).
- **Data through 2026-12-12 23:59:59 UTC**: all five tables share this cutoff.
- **New exchange contract `CTF_EXCHANGE_V3`** (`0xe3333700cA9d93003F00f0F71f8515005F6c00Aa`): its first fills date from May 2026, and since early December 2026 it carries most Polymarket trading. All of its fills are included, from the first one.
- **Breaking change: file paths moved.** `trades.parquet` is now `2026-12-14/trades.parquet` (and the same name in later folders); the same applies to the other tables. The root-level files of earlier releases have been removed; this folder covers their whole period.

## Repository Layout and Updates

```
2026-12-14/                 # release 2026-12-14: full history, every trade before 2026-12-13 00:00:00 UTC
├── trades.parquet
├── orderfilled.parquet
├── quant.parquet
├── users.parquet
├── markets.parquet         # snapshot of all markets at export time
└── manifest.json           # time range, row counts (total and per month), column types
<next release>/             # only trades from the previous cutoff up to the new cutoff, plus a new markets snapshot
```

- **Trade tables** (`trades`, `orderfilled`, `quant`, `users`): a folder contains the rows with `data_from_utc <= timestamp < data_until_utc`, as recorded in its `manifest.json`. The first folder starts at the beginning of the data. Folders do not overlap, so concatenating the same table across all folders gives the complete history without duplicates.
- **`markets.parquet`** is a full snapshot of all markets in every folder. Use the one in the newest folder; it has the latest metadata (status, resolution).
- **`manifest.json`** records the release folder, whether it is a full or incremental release, the time range, the row count, the earliest and latest timestamp, the monthly row counts and the column types of each table.
- **Releases** are published on an as-needed basis rather than a fixed schedule. Each release is tagged (for example `v2026-12-14`); pass `revision="v2026-12-14"` to pin exactly the data of that release. Published folders are not modified; any correction to earlier data will be announced in the [Changelog](#changelog).

## Dataset Overview

Release `2026-12-14/` (data through 2026-12-12 23:59:59 UTC):

| File | Size | Records | Description |
|------|------|---------|-------------|
| `trades.parquet` | 51.2 GB | 1,422,998,687 | **Recommended.** Processed trades linked to market metadata |
| `orderfilled.parquet` | 143.2 GB | 2,279,584,147 | Raw `OrderFilled` events from the blockchain logs |
| `markets.parquet` | 0.8 GB | 6,428,845 | Market information and metadata (one row per market) |
| `quant.parquet` | 49.8 GB | 1,422,998,686 | Derived: unified YES perspective (for quantitative research) |
| `users.parquet` | 66.0 GB | 2,273,675,994 | Derived: every fill keyed by the trader's wallet address (for user-level research) |

**Total**: 311 GB, 7.41 billion records. Sizes are in decimal GB.

## Quick Start

### Download

```bash
pip install -U huggingface_hub

# One table, all release folders (about 51 GB for trades)
hf download SII-WANGZJ/Polymarket_data --repo-type dataset --include "*/trades.parquet" --local-dir polymarket

# Everything (about 311 GB)
hf download SII-WANGZJ/Polymarket_data --repo-type dataset --local-dir polymarket

# Update an existing copy: download only the newest release folder
hf download SII-WANGZJ/Polymarket_data --repo-type dataset --include "<newest-folder>/*" --local-dir polymarket
```

### Query with DuckDB or Polars (recommended for the full tables)

The trade tables are far larger than typical memory, so query them with an engine that reads Parquet lazily instead of loading whole files into pandas.

```python
import duckdb

# Top markets by volume; the glob reads the same table from every release folder
duckdb.sql("""
    SELECT t.market_id, m.question, SUM(t.usd_amount) AS volume_usd, COUNT(*) AS trades
    FROM read_parquet('polymarket/*/trades.parquet') AS t
    JOIN read_parquet('polymarket/2026-12-14/markets.parquet') AS m ON t.market_id = m.id
    GROUP BY ALL
    ORDER BY volume_usd DESC
    LIMIT 20
""").show()
```

```python
import polars as pl

# All trades of one market, in chain order
one_market = (
    pl.scan_parquet("polymarket/*/trades.parquet")
    .filter(pl.col("market_id") == "your-market-id")
    .sort(["block_number", "log_index"])
    .collect()
)
```

Replace `2026-12-14` with the newest release folder to get the latest market metadata.

### Load with Hugging Face Datasets

```python
from datasets import load_dataset

# Configs: "trades" (default), "orderfilled", "quant", "users", "markets"
trades = load_dataset("SII-WANGZJ/Polymarket_data", "trades", split="train", streaming=True)
for row in trades.take(3):
    print(row)

# Pin the data of one release
markets = load_dataset("SII-WANGZJ/Polymarket_data", "markets", split="train", revision="v2026-12-14")
```

### Load a subset with pandas

```python
import glob
import pandas as pd

files = sorted(glob.glob("polymarket/*/trades.parquet"))
df = pd.concat(pd.read_parquet(f, filters=[("market_id", "==", "your-market-id")]) for f in files)
markets = pd.read_parquet("polymarket/2026-12-14/markets.parquet")
```

## File Selection Guide

> **We recommend `trades.parquet` as the primary dataset for most use cases.** It preserves all original trade semantics with market metadata linked, requiring no assumptions about token normalization.

`quant.parquet` and `users.parquet` are derived datasets designed for our internal research. `quant.parquet` normalizes every trade to the YES (token1) perspective; `users.parquet` re-keys every fill by the trader's wallet address. These transformations may not suit every analysis scenario — detailed logic is documented below.

## Data Structure

Rows are grouped by month in time order, but are not sorted within a month. Sort by `(block_number, log_index)` when you need exact chain order. `(transaction_hash, log_index)` identifies an event uniquely in every table.

### trades.parquet - Processed Trades (Recommended)

Trade records with market metadata linkage, one row per matched fill. Prices and directions keep their original on-chain meaning (no YES/NO normalization). When a taker order is matched, the exchange emits one `OrderFilled` event per maker order plus one summary event for the taker order (whose `taker` is the exchange contract itself); the summary events are omitted here so that each fill is counted once. They are kept in `orderfilled.parquet` and `users.parquet`.

**Best for:** General-purpose analysis, custom research, building your own pipelines.

**Schema:**
| Column | Type | Description |
|--------|------|-------------|
| `timestamp` | uint64 | Unix timestamp of the block (seconds, UTC) |
| `block_number` | uint64 | Polygon block number |
| `transaction_hash` | string | Transaction hash (`0x`-prefixed lowercase hex) |
| `log_index` | uint32 | Log index within the block |
| `contract` | string | Exchange contract: `CTF_EXCHANGE`, `NEGRISK_CTF_EXCHANGE` (V1), `CTF_EXCHANGE_V2`, `NEGRISK_CTF_EXCHANGE_V2`, `CTF_EXCHANGE_V3` |
| `market_id` | string | Polymarket market identifier |
| `condition_id` | string | CTF condition ID |
| `event_id` | string | Event group identifier |
| `maker` | string | Maker wallet address (lowercase) |
| `taker` | string | Taker wallet address (lowercase) |
| `price` | float64 | Trade price (0–1) |
| `usd_amount` | float64 | USD (USDC) value of the trade |
| `token_amount` | float64 | Number of outcome tokens traded |
| `maker_direction` | string | Maker's direction: `BUY` or `SELL` |
| `taker_direction` | string | Taker's direction: `BUY` or `SELL` |
| `nonusdc_side` | string | Which outcome token was traded: `token1` (YES) or `token2` (NO) |
| `asset_id` | string | The non-USDC token's asset ID |

### orderfilled.parquet - Raw Blockchain Events

Unprocessed `OrderFilled` events directly from Polygon blockchain logs. No decoding, no market linkage — pure on-chain data.

**Best for:** Blockchain research, data verification, building custom processing pipelines from scratch.

**Schema:**
| Column | Type | Description |
|--------|------|-------------|
| `timestamp` | uint64 | Unix timestamp of the block (seconds, UTC) |
| `block_number` | uint64 | Polygon block number |
| `transaction_hash` | string | Transaction hash (`0x`-prefixed lowercase hex) |
| `log_index` | uint32 | Log index within the block |
| `contract` | string | Exchange contract: `CTF_EXCHANGE`, `NEGRISK_CTF_EXCHANGE` (V1), `CTF_EXCHANGE_V2`, `NEGRISK_CTF_EXCHANGE_V2`, `CTF_EXCHANGE_V3` |
| `order_hash` | string | Order hash (`0x`-prefixed lowercase hex) |
| `maker` | string | Maker wallet address (lowercase) |
| `taker` | string | Taker wallet address (lowercase; the exchange contract for a taker-order summary event) |
| `maker_asset_id` | string | Asset ID the maker gave (`0` = collateral, i.e. USDC) |
| `taker_asset_id` | string | Asset ID the taker gave (`0` = collateral, i.e. USDC) |
| `maker_amount_filled` | fixed_size_binary[32] | Amount filled for maker (uint256, 32-byte little-endian) |
| `taker_amount_filled` | fixed_size_binary[32] | Amount filled for taker (uint256, 32-byte little-endian) |
| `maker_fee` | fixed_size_binary[32] | Maker fee (uint256, 32-byte little-endian) |
| `taker_fee` | fixed_size_binary[32] | Taker fee (uint256, 32-byte little-endian) |
| `protocol_fee` | fixed_size_binary[32] | Protocol fee (uint256, 32-byte little-endian) |

> Note: Amount and fee fields are raw uint256 values from the blockchain, stored as 32-byte little-endian binary because they exceed the standard integer range. Both USDC and outcome tokens use 6 decimals:
>
> ```python
> df['maker_amount'] = df['maker_amount_filled'].map(lambda b: int.from_bytes(b, 'little') / 1e6)
> ```

### markets.parquet - Market Metadata

Market information, outcome token details, and event grouping. One row per market, with its metadata as of the export time of the release. It can include markets created after the trade cutoff.

**Best for:** Linking trades to market context, filtering by market attributes, understanding market outcomes.

**Schema:**
| Column | Type | Description |
|--------|------|-------------|
| `id` | string | Market identifier (join key with `market_id` in other tables) |
| `question` | string | Market question text |
| `slug` | string | URL slug |
| `condition_id` | string | CTF condition ID |
| `token1` | string | Asset ID of outcome token 1 (YES) |
| `token2` | string | Asset ID of outcome token 2 (NO) |
| `answer1` | string | Label for token1 outcome (e.g., "Yes") |
| `answer2` | string | Label for token2 outcome (e.g., "No") |
| `closed` | uint8 | 0 = active, 1 = settled |
| `active` | uint8 | Whether the market is currently active |
| `archived` | uint8 | Whether the market is archived |
| `outcome_prices` | string | JSON array of final prices, e.g. `["0.99", "0.01"]` means answer1 won |
| `volume` | float64 | Total traded volume (USD) |
| `event_id` | string | Parent event identifier |
| `event_slug` | string | Parent event URL slug |
| `event_title` | string | Parent event title |
| `created_at` | timestamp (ms, UTC) | Market creation time |
| `end_date` | timestamp (ms, UTC) | Market end / resolution time |
| `updated_at` | timestamp (ms, UTC) | Last metadata update time |
| `neg_risk` | uint8 | 1 = negative-risk (multi-outcome) market, traded on the NegRisk exchange |

### quant.parquet - Unified YES Perspective (For Quantitative Research)

> **Note:** This is a derived dataset built for our own quantitative research. It normalizes all trades to the YES (token1) perspective: for trades originally on token2 (NO), the price is converted to `1 - price`, and the buy/sell direction is flipped. Trades whose taker is an exchange contract are filtered out, keeping only real user trades. **If you need the original trade semantics, use `trades.parquet` instead.**

**Schema:**
| Column | Type | Description |
|--------|------|-------------|
| `timestamp` | uint64 | Unix timestamp of the block (seconds, UTC) |
| `block_number` | uint64 | Polygon block number |
| `transaction_hash` | string | Transaction hash (`0x`-prefixed lowercase hex) |
| `log_index` | uint32 | Log index within the block |
| `market_id` | string | Market identifier |
| `condition_id` | string | CTF condition ID |
| `event_id` | string | Event group identifier |
| `price` | float64 | YES token price (0–1). For original token2 trades: `1 - original_price` |
| `usd_amount` | float64 | USD value |
| `token_amount` | float64 | Token amount |
| `side` | string | `BUY` or `SELL` (from YES token perspective). For original token2 trades: direction is flipped |
| `maker` | string | Maker wallet address (lowercase) |
| `taker` | string | Taker wallet address (lowercase) |

### users.parquet - User-Level Behavior Data (For User-Level Research)

> **Note:** This is a derived dataset built for our own research. It contains one record for **every** `OrderFilled` event (including the taker-order summary events that `trades.parquet` omits), keyed by the wallet whose order was filled. Because both sides of every match appear, each trader's full activity can be aggregated by `address`. Prices and amounts are the raw values of the traded outcome token (no YES/NO normalization; amounts are positive and `direction` gives buy/sell). **If you need one row per trade, use `trades.parquet` instead.**

**Schema:**
| Column | Type | Description |
|--------|------|-------------|
| `timestamp` | uint64 | Unix timestamp of the block (seconds, UTC) |
| `block_number` | uint64 | Polygon block number |
| `transaction_hash` | string | Transaction hash (`0x`-prefixed lowercase hex) |
| `log_index` | uint32 | Log index within the block |
| `address` | string | Wallet whose order was filled (the event's maker, lowercase) |
| `role` | string | `taker` if this was the taker order of the match (event's taker is the exchange contract), otherwise `maker` |
| `direction` | string | `BUY` or `SELL` of the outcome token, from this wallet's perspective |
| `usd_amount` | float64 | USD (USDC) value |
| `token_amount` | float64 | Number of outcome tokens (positive) |
| `price` | float64 | Price of the traded outcome token (0–1) |
| `market_id` | string | Market identifier |
| `condition_id` | string | CTF condition ID |
| `event_id` | string | Event group identifier |
| `nonusdc_side` | string | Which outcome token was traded: `token1` (YES) or `token2` (NO) |

## Data Processing Pipeline

```
Polygon Blockchain (RPC)                 Polymarket Gamma API
         ↓                                        ↓
  orderfilled (raw OrderFilled events)     markets
         ↓  (+ market linkage)
         ├─→ trades (one row per matched fill)
         │        └─→ quant (unified YES perspective)
         │
         └─→ users (every fill, keyed by trader address)
```

**Key Transformations:**

1. **trades**:
   - Decode each `OrderFilled` event into price, USD amount, token amount and directions
   - Link the outcome token to its market via `markets`
   - Omit the taker-order summary events (taker = exchange contract) so each fill is counted once
2. **quant**:
   - Filter out trades whose taker is an exchange contract (keep only user trades)
   - Normalize all trades to YES token perspective
   - Preserve maker/taker information
3. **users**:
   - One record per `OrderFilled` event, keyed by the wallet whose order was filled
   - `role` marks whether that order was the maker or the taker side of the match

Fills whose outcome token does not belong to any market listed by the Polymarket Gamma API remain in `orderfilled` only (about 5.9 million events, 0.26% of `orderfilled`; see [Known Limitations](#known-limitations)).

**Contracts Tracked:**

| `contract` value | Address | Notes |
|------------------|---------|-------|
| `CTF_EXCHANGE` | `0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E` | V1, from the CLOB launch |
| `NEGRISK_CTF_EXCHANGE` | `0xC5d563A36AE78145C45a50134d48A1215220f80a` | V1, negative-risk markets |
| `CTF_EXCHANGE_V2` | `0xE111180000d2663C0091e4f400237545B87B996B` | V2, live since 2026-04-28 |
| `NEGRISK_CTF_EXCHANGE_V2` | `0xe2222d279d744050d28e00520010520000310F59` | V2 negative-risk, live since 2026-04-28 |
| `CTF_EXCHANGE_V3` | `0xe3333700cA9d93003F00f0F71f8515005F6c00Aa` | First fills in May 2026; most trading since early December 2026 |

## Data Quality

- **Complete history**: every `OrderFilled` event of the five exchange contracts above, from the CLOB launch to the cutoff.
- **Checked against the chain**: blocks with no recorded fills are re-checked against Polygon RPC and any missing fills re-fetched. In December 2026, random samples of block ranges (about 1.6 million events) were compared with the on-chain logs event by event and no missing events were found.
- **No duplicates**: exactly one row per event in every table, checked by `(transaction_hash, log_index)`.
- **Consistent cutoff**: all trade tables end at 2026-12-12 23:59:59 UTC, so they join consistently.
- **Consistent formats**: `transaction_hash` / `order_hash` are `0x`-prefixed lowercase hex and wallet addresses are lowercase in every table.

## Known Limitations

- **Fills without a listed market**: about 5.9 million `OrderFilled` events (0.26%) trade outcome tokens that the Polymarket Gamma API does not list. Most are on `CTF_EXCHANGE_V3` before December 2026. They appear in `orderfilled` only, not in `trades`, `quant` or `users`.
- **Market metadata is a snapshot**: `markets.parquet` reflects the state at the export time of the release. Fields such as `closed`, `outcome_prices` and `volume` can change later; use the newest folder.
- **CLOB era only**: trades from the earlier FPMM/AMM era (2020 – November 2022), which predate these exchange contracts, are not included.
- **Row order**: rows are not sorted within a month (see [Data Structure](#data-structure)).

## Changelog

- **2026-12-14** (`2026-12-14/`, tag `v2026-12-14`): new folder layout with incremental releases; data through 2026-12-12 23:59:59 UTC; new exchange contract `CTF_EXCHANGE_V3` included from its first fill. The root-level files of earlier releases were removed from the repository.
- **2026-10-05**: data through 2026-10-04 23:59:59 UTC; the two V2 exchange contracts added (including sell-side V2 fills missing from earlier snapshots); fills missed by the live collector re-fetched from the chain; duplicates removed; hash and address formats unified; `neg_risk` added to `markets`.
- **January – July 2026**: earlier releases as single files in the repository root.

## Collection Tools

Data collected using our open-source toolkit: [Polymarket_data](https://github.com/SII-WANGZJ/Polymarket_data)

## License

MIT License — free for commercial and research use. See the [LICENSE](https://github.com/SII-WANGZJ/Polymarket_data/blob/main/LICENSE) in the GitHub repository.

The data is derived from public Polygon blockchain logs and the public Polymarket Gamma API. This project is not affiliated with Polymarket, and nothing here is financial advice.

## Contact & Support

- **Email**: [wangzhengjie@sii.edu.cn](mailto:wangzhengjie@sii.edu.cn)
- **Issues**: [GitHub Issues](https://github.com/SII-WANGZJ/Polymarket_data/issues)
- **Dataset**: [HuggingFace](https://huggingface.co/datasets/SII-WANGZJ/Polymarket_data)
- **Code**: [GitHub Repository](https://github.com/SII-WANGZJ/Polymarket_data)

## Citation

If you use this dataset in your research, please cite it and mention the release you used (for example `v2026-12-14`):

```bibtex
@misc{polymarket_data_2026,
  title={Polymarket Data: Complete Data Infrastructure for Polymarket},
  author={Wang, Zhengjie and Chao, Leiyu and Bao, Yu and Cheng, Lian and Liao, Jianhan and Li, Yikang},
  year={2026},
  howpublished={\url{https://huggingface.co/datasets/SII-WANGZJ/Polymarket_data}},
  note={A comprehensive dataset and toolkit for Polymarket prediction markets}
}
```

## Acknowledgments

- **Polymarket** for building the leading prediction market platform
- **Polygon** for providing reliable blockchain infrastructure
- **HuggingFace** for hosting and distributing large datasets
- The open-source community for tools and libraries
