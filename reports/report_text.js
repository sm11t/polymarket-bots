// Body of the report. Kept apart from build_report.js so the prose is easy to edit.
module.exports = function (add, R, H) {
  const { C, p, h1, h2, h3, bullet, numbered, codeBlock, caption, img, table, spacer, run, pageBreak } = R;
  const { pct, num, money, cents, mins, S, T, FIG, REPO } = H;
  const F = require("./findings")(H);

  // ============================================================ 1 overview
  add(h1("1. Project Overview"),
    p("Polymarket prices are quoted as forecasts, but much of the trading behind them is automated, and nobody publishes how much or whether those bots beat people. Every Polymarket trade settles on Polygon, so the full history is public: " + num(1422998687) + " fills from November 2022 to December 2026. We built a Spark pipeline that profiles every wallet, labels wallets as bots or humans with a weakly supervised Spark MLlib classifier, and measures four things:"),
    numbered("**Who trades?** Bot share of volume, and how it changed since 2022."),
    numbered("**Who wins?** Profit per dollar for bots and humans, as maker or taker and by market type."),
    numbered("**Who pays whom?** Which way money flows when bots and humans trade with each other."),
    numbered("**Does it matter for forecasts?** Whether bot-heavy markets are more or less accurate."),
    h2("1.1 Key Findings"),
    ...F.keyFindings(),
    h2("1.2 Repository Structure"),
    p("All code is in " + REPO + ". `run_pipeline.sh` runs the stages in order; each can also run alone."),
    ...codeBlock([
      "polymarket-bots/",
      "├── src/ingest.py        download, resume, verify rows + SHA-256",
      "├── src/lake.py          raw trades -> month-partitioned Parquet lake (Spark)",
      "├── src/markets.py       market outcome + category (Spark)",
      "├── src/features.py      40 behaviour features per wallet (Spark)",
      "├── src/classify.py      seed labels + GBT classifiers (Spark MLlib)",
      "├── src/performance.py   P&L, wash filter, flows, accuracy (Spark)",
      "├── src/serve.py         load results into MongoDB",
      "├── stream/              Kafka producer + Spark Structured Streaming radar",
      "├── dashboard/app.py     Streamlit dashboard",
      "└── notebooks/, tests/   exploration notebooks, 9 unit tests",
    ]),
    spacer());

  // ============================================================ 2 dataset
  add(h1("2. Dataset"),
    p("We use the public Hugging Face dataset SII-WANGZJ/Polymarket_data (release 2026-12-14), which holds every fill from Polymarket's exchange contracts on Polygon, linked to market metadata. We use two of its five tables."),
    table([["Attribute", "Detail"],
      ["trades.parquet", "51.2 GB, 1,422,998,687 fills, 2022-11-21 to 2026-12-12"],
      ["markets.parquet", "0.84 GB, 6,428,845 markets (5,660,084 resolved with a clean 1/0 payout)"],
      ["Distinct wallets", num(S.wallets_total)],
      ["Not used", "orderfilled (143 GB), quant (50 GB), users (66 GB)"]], [2600, 7120], { boldFirst: true }),
    caption("Table 1 – Dataset summary"),
    p("Each row of `trades` is one matched fill: timestamp, Polygon block, market, maker and taker wallet, outcome token, price (0 to 1), USD and token amounts, and the maker's direction. From `markets` we use the outcome and the question text. A market counts as resolved only if it closed with a payout of exactly [1, 0] or [0, 1]."),
    img(FIG("fig_growth.png"), 6.0, { title: "Fills per month" }),
    caption("Figure 1 – Fills per month. 2026 holds " + pct(F.share2026, 0) + " of all fills."),
    p("Trading grew by two orders of magnitude: March 2026 alone had " + num(F.peakFills) + " fills, more than 2022–2024 combined, mostly in 5- and 15-minute crypto \"Up or Down\" markets and live sports. Markets are put into six categories with keyword rules (`src/markets.py`), crypto checked first:"),
    F.categoryTable(),
    caption("Table 2 – Market categories"),
    spacer());

  // ============================================================ 3 tech stack
  add(h1("3. Technology Stack"),
    table([["Component", "Tool", "Why"],
      ["Distributed compute", "PySpark 4.0.1 (local[*], 10 cores)", "group-bys and sorts over 2.85B wallet-side rows"],
      ["Machine learning", "Spark MLlib GBT + CrossValidator", "classifier trained on the same DataFrames"],
      ["Storage", "Parquet + zstd, partitioned by month", "lake and all intermediate tables"],
      ["Document store", "MongoDB 9.0", "millisecond wallet and market lookups, streaming upserts"],
      ["Message broker", "Apache Kafka 4.4 (KRaft)", "live trade feed (topic polymarket.trades)"],
      ["Stream processing", "Spark Structured Streaming", "per-minute bot share and alerts"],
      ["Dashboard", "Streamlit 1.68 + Plotly", "interactive results and live radar"],
      ["Exploration", "DuckDB, pandas, Jupyter", "notebooks only"]], [2200, 3300, 4220], { boldFirst: true }),
    caption("Table 3 – Technology stack (Python 3.12, Java 17, one laptop with 16 GB RAM)"),
    p("**Why Spark.** Every feature is per wallet, and each fill has two wallets, so the working set is 2.85 billion rows. The 12 columns we need would take about " + Math.round(T.pandas_gb_estimate) + " GB in pandas on a 16 GB machine. Spark hash-partitions the rows by wallet, sorts and aggregates each partition, and spills to disk instead of failing. Nothing large is collected to the driver, so the same code runs on a cluster by changing `SPARK_MASTER`."),
    spacer());

  // ============================================================ 4 pipeline
  add(h1("4. Pipeline"),
    img(FIG("fig_architecture.png"), 6.6, { title: "Pipeline" }),
    caption("Figure 2 – Batch pipeline and the live streaming path"),
    h2("4.1 Ingestion (src/ingest.py)"),
    p("The Hugging Face download stalled at 47.5 of 51.2 GB. The script keeps the part on disk, drops the last 64 MB, fetches the rest as 8 parallel HTTP range requests and appends them. It then checks the row count against the release manifest and the SHA-256 of the full file against the Hub's published hash (matched)."),
    h2("4.2 Data Lake (src/lake.py)"),
    p("Spark reads the raw file once (" + T.lake_tasks + " splits), casts the `uint64` columns that arrive as `decimal(20,0)` to `long`, replaces the 42-character wallet addresses with 64-bit `xxhash64` ids (shuffles shrink about 4×; a check confirms no collisions), and writes zstd Parquet partitioned by month. Because the raw file is already grouped by month, no shuffle is needed. Result: " + T.lake_gb.toFixed(1) + " GB in " + T.lake_months + " partitions, " + mins(T.lake_s) + ". Key settings: session time zone UTC, AQE on, 400–800 shuffle partitions, 256 MB input splits, spill to the local SSD."),
    h2("4.3 Wallet Features (src/features.py)"),
    p("Each fill is exploded into two wallet-side rows with opposite directions (1.42B → 2.85B rows). Five aggregations each write one row per wallet to disk, then join on `wallet_id` (40 columns, " + mins(T.features_s) + " in total):"),
    table([["Group", "Spark operation", "Features"],
      ["Activity", "groupBy(wallet), HyperLogLog, percentile_approx", "fills, volume, trade size, maker and buy share, price mix, distinct markets and days"],
      ["Timing", "repartition(wallet) + sortWithinPartitions + mapInPandas", "max fills in one block, fills per block, gaps between actions"],
      ["Clock", "pivot(hour) + mapInPandas", "active UTC hours, hour entropy, longest quiet stretch"],
      ["Daily", "groupBy(wallet, day) with bit_or(1 << hour), bit_count", "most hours active in one day, share of round-the-clock days"],
      ["Two-sided", "groupBy(wallet, market), then groupBy(wallet)", "share of markets where it both bought and sold"]],
    [1500, 3600, 4620], { boldFirst: true, size: 17 }),
    caption("Table 4 – Feature groups"),
    spacer());

  // ============================================================ 5 classification
  add(h1("5. Bot Classification (src/classify.py)"),
    p("There is no public list of Polymarket bots, so we use weak supervision: label only wallets whose behaviour leaves no doubt, train on those, and let the model score everyone else."),
    h2("5.1 Seed Labels"),
    table([["", "Bot seed (all must hold)", "Human seed (all must hold)"],
      ["Activity", "≥ 1,000 fills, ≥ 3 busy days", "≥ 20 fills over ≥ 3 days"],
      ["Daily rhythm", "20+ of 24 UTC hours on at least half its busy days", "never more than 14 hours in any UTC day"],
      ["Speed", "median gap ≤ 60 s", "median gap ≥ 5 min"],
      ["Wallets", num(S.classifier.seed_bot), num(S.classifier.seed_human)]], [1500, 4110, 4110], { boldFirst: true }),
    caption("Table 5 – Seed rules"),
    p("A first version counted hours over a wallet's whole life and used fills per block. It flagged 100,806 bot seeds and 76% of volume, because anyone trading for a year covers all 24 hours and one market order sweeping ten resting orders gives a person ten fills in a block. The rules now work per day. Wallets with fewer than 20 fills are \"casual\": too little activity to judge, and grouped with humans in two-way comparisons."),
    h2("5.2 Two Models"),
    p("Both are `GBTClassifier` pipelines (60 trees, 3-fold cross-validation over depth {3, 5} and step {0.1, 0.2}), trained on an 80/20 split with humans down-sampled to 5× bots. **Model A** sees every feature and mostly relearns the seed rules. **Model B** sees no hours, days or gaps, only trade size, maker share, price mix, markets per day, fills per block and two-sided quoting. If Model B still separates the seeds, the labels describe a real kind of trader rather than our thresholds. We score every wallet with Model B."),
    F.modelTable(),
    caption("Table 6 – Classifier results on held-out seed wallets"),
    p(F.modelText()),
    img(FIG("fig_importance.png"), 4.2, { title: "Feature importance" }),
    caption("Figure 3 – Model B feature importance"),
    h2("5.3 Classes and Cut-off"),
    p("Wallets with p(bot) ≥ 0.8 are bots, ≤ 0.2 humans, and the rest \"uncertain\", reported as their own group."),
    F.sensitivityTable(),
    caption("Table 7 – Bot wallets and volume share at different cut-offs"),
    p(F.sensitivityText()),
    img(FIG("fig_behaviour.png"), 6.4, { title: "Behaviour distributions" }),
    caption("Figure 4 – Classified bots (amber) and humans (teal)"),
    h2("5.4 From Wallet Labels to Trade Labels"),
    p("We classify wallets, not individual trades: one fill carries too little information to say who made it, but a wallet's behaviour across all its fills does. Each fill is labelled by joining its maker and taker to their wallet classes. Volume share and profit are counted per side; money flows use the pair (maker class × taker class). The live radar counts a fill as bot volume if a bot is on either side, so its shares run higher."),
    spacer());

  // ============================================================ 6 measuring
  add(h1("6. Measuring Performance (src/performance.py)"),
    p("**Markout to resolution.** Each fill in a resolved market is valued as if held to the end. Maker P&L is exactly minus taker P&L, so every resolved fill moves a known amount between two wallets. This avoids rebuilding positions (splits, merges and redemptions are not in the data). Fees and liquidity rewards are not in the data either; rewards go mostly to makers, who are mostly bots, so bot profit is if anything understated."),
    ...codeBlock(["payout    = 1.0 if market.winner == fill.tok else 0.0",
      "maker_pnl = tokens * (payout - price) * (+1 if maker_buy else -1)",
      "taker_pnl = -maker_pnl"]),
    p("**Wash filter.** For each (wallet pair, market) we net the tokens that moved each way. Pairs with ≥ 4 trades in both directions, ≥ $100, and a net position change under 10% of the gross are flagged, and their trades are left out of all results. It only catches two-wallet round trips, so it is a lower bound."),
    p("**Accuracy.** For each resolved market with ≥ 100 trades we take the Yes price at the midpoint of its trading life and compute the Brier score, (p − outcome)²: 0 is perfect, 0.25 a coin flip. We compare quintiles of bot share, overall and within each category. The stage took " + mins(T.performance_s) + "."),
    spacer());

  // ============================================================ 7-8 results
  F.results(add);

  // ============================================================ 9 serving
  add(h1("9. Serving Layer and Real-Time Path"),
    p("**MongoDB (src/serve.py).** Spark joins the results and streams them to `pymongo` in batches of 20,000 via `toLocalIterator`, so the driver never holds a full table. The `wallets` collection holds " + F.mongo("wallets") + " wallets with ≥ 20 fills (indexed on address, class and volume, and p(bot)); `markets` holds " + F.mongo("markets") + " resolved markets (text index on the question); small result tables and the streaming `live_radar` and `live_alerts` collections sit beside them."),
    p("**Dashboard (dashboard/app.py).** Five Streamlit tabs: who trades, who wins, money flow, market accuracy, and wallet lookup with the live radar."),
    p("**Live bot radar (stream/).** A producer replays one day of fills from the lake into the Kafka topic `polymarket.trades` at a chosen speed. A Spark Structured Streaming job parses them, broadcast-joins both wallets to their classes, and computes per-minute windows (event time, 2-minute watermark): fills, volume and bot share. A second query flags \"emerging bots\", wallets not already classed as bots that make 30+ fills in one minute. Both upsert into MongoDB every 5 seconds. " + F.streamText()),
    ...F.dashboardImages(),
    spacer());

  // ============================================================ 10 challenges
  add(h1("10. Engineering Challenges"),
    p("**Download stalled at 47.5 GB.** Resumed with 8 parallel range requests and verified by SHA-256 (`ingest.py --ranges`)."),
    p("**Window function that never finished.** The first gap feature used `lag(ts)` over a window by wallet. The busiest wallet has 21 million fills, and after 47 minutes nine tasks were still buffering the largest wallets. Fix: sort within partitions by wallet and time and walk the rows once with `mapInPandas`, carrying state across Arrow batches. Memory per wallet is now constant and the stage takes 12 minutes."),
    p("**Classifier learned the rules.** The first model split on fill count, then on fills per block, both used by the rules. Fix: Model A vs Model B (section 5.2)."),
    p("**Seed rules called busy humans bots.** Fixed with a per-day feature group (a 24-bit hour mask per day via `bit_or` and `bit_count`). Because each feature group is saved with a `_SUCCESS` marker, only that group was recomputed (190 s)."),
    p("**Time zone.** `hour()` used the laptop's zone (US Eastern) and shifted every hour feature by five hours. Fix: session time zone UTC, and epoch seconds in MongoDB."),
    p("**Smaller fixes.** `uint64` read as decimals (cast once in the lake); Python 3.9 workers against a 3.12 driver (`PYSPARK_PYTHON`); ANSI divide-by-zero on dust wallets (`try_divide`); exact `countDistinct` exploding rows through `Expand` (HyperLogLog and a `min != max` test); 16 GB of RAM (64-bit ids, month partitions, per-group writes, broadcast joins)."),
    spacer());

  // ============================================================ 11 limitations
  add(h1("11. Limitations"),
    bullet("**No ground truth.** Some wallets are misclassified; we report an uncertain group and the cut-off sensitivity, but cannot measure accuracy on the middle wallets without a hand-labelled sample."),
    bullet("**Wallets, not people.** One firm can run many wallets and one person can use several."),
    bullet("**Gross P&L.** No fees or rewards; positions valued at resolution, not exit; unresolved and 50/50 markets excluded."),
    bullet("**Simple filters.** The wash filter misses rings of three or more wallets; keyword categories misplace some markets."),
    spacer());

  // ============================================================ 12 setup
  add(h1("12. Setup and Running"),
    ...codeBlock(["brew install openjdk@17 mongodb/brew/mongodb-community kafka",
      "uv venv .venv && uv pip install -r requirements.txt",
      "export JAVA_HOME=/opt/homebrew/opt/openjdk@17",
      "./run_pipeline.sh                 # all batch stages, then MongoDB",
      "streamlit run dashboard/app.py    # http://localhost:8501",
      "python stream/bot_radar.py        # with Kafka running",
      "python stream/producer.py --day 2026-12-12 --speed 240"]),
    p("Needs Python 3.12, Java 17 and about 200 GB of free disk. Four notebooks (raw data, features and labels, classifier, results) and 9 unit tests (`pytest tests`) sit beside the pipeline."));
};
