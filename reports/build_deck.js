// Builds reports/Bots_vs_Humans_Presentation.pptx from reports/summary.json.
//   node reports/build_deck.js
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const L = require("./deck_lib");
const { P, K, HEAD, BODY, MONO, W, H, MX } = L;
const NOTES = require("./notes");

const S = JSON.parse(fs.readFileSync(path.join(__dirname, "summary.json"), "utf8"));
const T = JSON.parse(fs.readFileSync(path.join(__dirname, "timings.json"), "utf8"));
const MAN = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "raw", "manifest.json"), "utf8"));
const REPO = "github.com/sm11t/polymarket-bots";

const pct = (x, d = 1) => (x * 100).toFixed(d) + "%";
const cents = (x, d = 1) => (x >= 0 ? "+" : "-") + Math.abs(x * 100).toFixed(d) + "¢";
const money = (x, d = 1) => {
  const a = Math.abs(x), sgn = x < 0 ? "-" : "";
  if (a >= 1e9) return sgn + "$" + (a / 1e9).toFixed(d) + "B";
  if (a >= 1e6) return sgn + "$" + (a / 1e6).toFixed(d) + "M";
  if (a >= 1e3) return sgn + "$" + (a / 1e3).toFixed(d) + "K";
  return sgn + "$" + a.toFixed(0);
};
const num = (x) => Math.round(x).toLocaleString("en-US");
const compact = (x) => (x >= 1e6 ? (x / 1e6).toFixed(1) + "M" : x >= 1e3 ? (x / 1e3).toFixed(0) + "K" : String(Math.round(x)));
const mins = (s) => (s >= 3600 ? (s / 3600).toFixed(1) + " h" : Math.round(s / 60) + " min");

const pres = new pptxgen();
L.setup(pres);
pres.title = "Bots vs. Humans on Polymarket";
pres.author = "Asmit Datta";
pres.company = "NYU Tandon";

const ADD = {};  // slide builders by key, in order
const order = [];
function slide(key, section, fn) { order.push([key, section, fn]); }

// ---------------------------------------------------------------- 1. title
slide("title", "Introduction", () => {
  const s = pres.addSlide({ masterName: "DARK_TITLE", sectionTitle: pres._section });
  s.addText("NYU TANDON SCHOOL OF ENGINEERING  ·  CS-GY 6513 BIG DATA  ·  FALL 2026", { x: MX, y: 0.45, w: 10,
    h: 0.3, fontFace: BODY, fontSize: 11, bold: true, color: P.teal, charSpacing: 2, margin: 0, isTextBox: true });
  s.addText("Bots vs. Humans", { x: MX, y: 1.0, w: 11, h: 1.2, fontFace: HEAD, fontSize: 60, bold: true,
    color: P.white, margin: 0, isTextBox: true });
  s.addText("Who really trades on Polymarket, and who makes the money", { x: MX, y: 2.2, w: 11, h: 0.5,
    fontFace: BODY, fontSize: 22, color: P.cyan, margin: 0, isTextBox: true });
  const st = [
    [(MAN.tables.trades.rows / 1e9).toFixed(2) + "B", "on-chain fills"],
    ["51 GB", "Parquet ingested"],
    [(S.wallets_total / 1e6).toFixed(1) + "M", "wallets classified"],
    [pct(S.volume_share_by_class.bot, 0), "of volume is bots"],
  ];
  st.forEach(([v, l], i) => {
    const x = MX + i * 2.75;
    s.addText(v, { x, y: 3.15, w: 2.6, h: 0.7, fontFace: HEAD, fontSize: 34, bold: true, color: [P.teal, P.cyan, P.green, P.amber][i], margin: 0, isTextBox: true });
    s.addText(l, { x, y: 3.85, w: 2.6, h: 0.3, fontFace: BODY, fontSize: 12, color: P.muted, margin: 0, isTextBox: true });
  });
  s.addText("Presented by", { x: MX, y: 4.95, w: 4, h: 0.3, fontFace: BODY, fontSize: 12, color: P.muted, margin: 0, isTextBox: true });
  s.addText([{ text: "Asmit Datta", options: { bold: true, color: P.white } }, { text: "     ard10037", options: { color: P.cyan } }],
    { x: MX, y: 5.25, w: 6, h: 0.4, fontFace: BODY, fontSize: 18, margin: 0, isTextBox: true });
  s.addText(REPO, { x: MX, y: 6.6, w: 6, h: 0.3, fontFace: MONO, fontSize: 11, color: P.dim, margin: 0, isTextBox: true });
  // grid of small dots on the right, echoing the GridPulse cover
  for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
    const bot = (r * 4 + c) % 3 !== 0;
    s.addShape("ellipse", { x: 10.2 + c * 0.6, y: 1.1 + r * 0.6, w: 0.14, h: 0.14,
      fill: { color: bot ? P.amber : P.cyan, transparency: 25 }, line: { type: "none" }, objectName: "dot" });
  }
  s.addText([{ text: "● ", options: { color: P.amber } }, { text: "bot   ", options: { color: P.muted } },
    { text: "● ", options: { color: P.cyan } }, { text: "human", options: { color: P.muted } }],
    { x: 10.2, y: 4.1, w: 2.5, h: 0.3, fontFace: BODY, fontSize: 11, margin: 0, isTextBox: true });
});

// ---------------------------------------------------------------- 2. overview
slide("overview", "Introduction", () => {
  const s = L.content(pres, "Project overview", "The question, and the pipeline that answers it");
  L.text(s, "Polymarket prices are read as the crowd's forecast. But a lot of the crowd is software. This project " +
    "uses every trade since the exchange launched to separate bot wallets from human ones, then measures who " +
    "trades, who wins, and whether markets full of bots are better at predicting.", { x: MX, y: 1.4, w: 12.2, h: 0.75, fontSize: 14 });
  const steps = [
    ["Hugging Face", "trades + markets\n51 GB Parquet", P.muted],
    ["Ingest", "src/ingest.py\nresume + SHA-256", P.cyan],
    ["Data lake", "src/lake.py\nSpark, by month", P.teal],
    ["Features", "src/features.py\n2.85B wallet rows", P.green],
    ["Classifier", "src/classify.py\nMLlib GBT", P.amber],
    ["Performance", "src/performance.py\nP&L, flows, accuracy", P.red],
    ["Serve", "MongoDB + Streamlit\nKafka live radar", P.purple],
  ];
  const bw = 1.6, gap = 0.17, y = 2.45;
  steps.forEach(([h, b, c], i) => {
    const x = MX + i * (bw + gap);
    L.card(s, x, y, bw, 1.35, c, h, b, { size: 10, hsize: 12, hgap: 0.36 });
    if (i < steps.length - 1) L.arrow(s, x + bw + 0.01, y + 0.68, x + bw + gap - 0.01, y + 0.68, P.muted);
  });
  L.label(s, "Three questions", MX, 4.15);
  const qs = [
    ["Who trades?", "What share of volume is bots, and how has it changed since 2022?", P.cyan],
    ["Who wins?", "Return per dollar for bots vs humans, as maker and taker, by category. Who pays whom?", P.amber],
    ["Does it matter?", "Are markets with more bot trading more accurate forecasters?", P.green],
  ];
  qs.forEach(([h, b, c], i) => L.card(s, MX + i * 4.1, 4.45, 3.95, 1.25, c, h, b, { size: 12 }));
  L.text(s, [{ text: "Outputs: ", options: { bold: true, color: P.teal } },
    { text: "wallet_scores (bot probability per wallet) · result tables · MongoDB collections · Streamlit dashboard · live bot radar" }],
  { x: MX, y: 5.95, w: 12.2, h: 0.4, fontSize: 12, color: P.muted });
});

// ---------------------------------------------------------------- 3. repo
slide("repo", "Introduction", () => {
  const s = L.content(pres, "Repository", "Repository structure: polymarket-bots");
  const tree = [
    ["polymarket-bots/", ""], ["├── src/", ""], ["│   ├── config.py", "paths + Spark session"],
    ["│   ├── ingest.py", "download, resume, verify"], ["│   ├── lake.py", "raw → month-partitioned lake"],
    ["│   ├── markets.py", "outcomes + categories"], ["│   ├── features.py", "per-wallet features"],
    ["│   ├── classify.py", "weak labels + GBT"], ["│   ├── performance.py", "P&L, flows, accuracy"],
    ["│   ├── figures.py", "report charts + summary"], ["│   └── serve.py", "load MongoDB"],
    ["├── stream/", ""], ["│   ├── producer.py", "Kafka replay"], ["│   └── bot_radar.py", "Spark Structured Streaming"],
    ["├── dashboard/app.py", "Streamlit"], ["├── notebooks/  01–04", "exploration + results"],
    ["├── run_pipeline.sh", "runs every stage"], ["└── data/  (gitignored)", "raw · lake · processed"],
  ];
  s.addShape("roundRect", { x: MX, y: 1.4, w: 6.3, h: 5.55, fill: { color: P.card }, line: { color: P.line, width: 1 }, rectRadius: 0.05, objectName: "tree" });
  tree.forEach(([a, b], i) => {
    s.addText(a, { x: MX + 0.2, y: 1.55 + i * 0.295, w: 3.2, h: 0.28, fontFace: MONO, fontSize: 10.5, color: i === 0 ? P.teal : P.text, margin: 0, isTextBox: true });
    if (b) s.addText("# " + b, { x: MX + 3.4, y: 1.55 + i * 0.295, w: 2.8, h: 0.28, fontFace: MONO, fontSize: 9.5, color: P.dim, margin: 0, isTextBox: true });
  });
  const cards = [
    ["lake.py + features.py", "Spark jobs over 1.42B fills. Cast, hash wallets, partition by month; then 5 wallet-level aggregations and a window function.", P.teal],
    ["classify.py", "Rule-based seed labels, two MLlib GBT models with 3-fold cross-validation, bot probability for every active wallet.", P.amber],
    ["performance.py", "Markout P&L for every resolved fill, a wash-trading filter, maker × taker money flows, and market accuracy.", P.red],
    ["serve.py · stream/ · dashboard/", "MongoDB collections with indexes, a Kafka → Spark Streaming live radar, and a Streamlit app on top.", P.purple],
  ];
  cards.forEach(([h, b, c], i) => L.card(s, 7.15, 1.4 + i * 1.42, 5.65, 1.28, c, h, b, { size: 11.5 }));
});

// ---------------------------------------------------------------- 4. dataset
slide("dataset", "Data", () => {
  const s = L.content(pres, "Dataset", "Polymarket on-chain trade history (Hugging Face)");
  L.text(s, "Every OrderFilled event from Polymarket's exchange contracts on Polygon, decoded and linked to markets. " +
    "One row per matched fill: a maker wallet, a taker wallet, a price and a size.", { x: MX, y: 1.4, w: 7.4, h: 0.7, fontSize: 13 });
  L.table(s, [
    ["Attribute", "Detail"],
    ["Source", "huggingface.co/datasets/SII-WANGZJ/Polymarket_data"],
    ["Release", "2026-12-14 (data to 2026-12-12 23:59 UTC)"],
    ["trades.parquet", "51.2 GB · 1,422,998,687 rows · 1,414 row groups"],
    ["markets.parquet", "0.8 GB · 6,428,845 markets"],
    ["Date range", "2022-11-21 → 2026-12-12 (4 years)"],
    ["Contracts", "CTF + NegRisk exchanges, V1, V2, V3"],
    ["Wallets", num(S.wallets_total) + " distinct addresses"],
    ["Resolved markets", "5.66M with a clean 1/0 payout"],
  ], MX, 2.2, 7.4, [2.0, 5.4], { size: 11, rowH: 0.36 });
  L.label(s, "Columns we use", 8.3, 1.4);
  const f = [
    ["timestamp · block_number", "uint64 → long. Block = 2-second Polygon block", P.cyan],
    ["maker · taker", "42-char addresses → 64-bit xxhash ids", P.amber],
    ["price · usd_amount · token_amount", "price 0–1, USDC value, outcome tokens", P.green],
    ["maker_direction · nonusdc_side", "BUY/SELL and which outcome token (YES/NO)", P.purple],
    ["markets: outcome_prices · question", "winner token, category from slug + text", P.red],
  ];
  f.forEach(([h, b, c], i) => L.card(s, 8.3, 1.7 + i * 1.02, 4.5, 0.9, c, h, b, { size: 10.5, hsize: 11.5, hgap: 0.32 }));
  L.text(s, "The taker-order summary events (where the exchange contract is the taker) are dropped by the dataset, so each fill is counted once.",
    { x: MX, y: 5.65, w: 7.4, h: 0.6, fontSize: 11, color: P.muted });
});

// ---------------------------------------------------------------- 5. growth
slide("growth", "Data", () => {
  const s = L.content(pres, "Dataset · growth", "Trading exploded in 2025–26, and so did the data");
  const m = MAN.tables.trades.monthly_rows;
  const months = Object.keys(m).filter((k) => k >= "2024-01");
  s.addChart(pres.charts.BAR, [{ name: "Fills (millions)", labels: months.map((k) => k.slice(2)), values: months.map((k) => +(m[k] / 1e6).toFixed(2)) }],
    L.chartBase({ x: MX, y: 1.4, w: 8.4, h: 5.4, barDir: "col", chartColors: [P.teal], showLegend: false,
      showTitle: true, title: "Fills per month, millions (2024 → Dec 2026)", catAxisLabelFontSize: 8, barGapWidthPct: 40,
      valAxisLabelFormatCode: "0" }));
  const peak = Object.entries(m).sort((a, b) => b[1] - a[1])[0];
  L.stat(s, 9.3, 1.4, 3.5, (peak[1] / 1e6).toFixed(0) + "M", "fills in the busiest month (" + peak[0] + ")", P.teal);
  L.stat(s, 9.3, 2.85, 3.5, (m["2026-03"] / m["2025-03"]).toFixed(0) + "×", "more fills in Mar 2026 than Mar 2025", P.amber);
  L.stat(s, 9.3, 4.3, 3.5, pct(Object.entries(m).filter(([k]) => k >= "2026-01").reduce((a, [, v]) => a + v, 0) / MAN.tables.trades.rows, 0), "of all fills happened in 2026", P.cyan);
  L.text(s, "Most of the growth is short-dated crypto and sports markets that settle in minutes or hours.",
    { x: 9.3, y: 5.75, w: 3.5, h: 0.9, fontSize: 11.5, color: P.muted });
});

// ---------------------------------------------------------------- 6. big data
slide("bigdata", "Data", () => {
  const s = L.content(pres, "Big data justification", "Why this needs distributed processing");
  s.addShape("roundRect", { x: MX, y: 1.4, w: 7.6, h: 0.95, fill: { color: P.card }, line: { color: P.red, width: 1.25 }, rectRadius: 0.05, objectName: "scale" });
  s.addText([{ text: "1.42B fills  ×  2 wallets each  =  2.85B wallet-side rows\n", options: { color: P.cyan, bold: true, fontSize: 15 } },
    { text: "every feature is a group-by over ~" + (S.wallets_total / 1e6).toFixed(1) + "M wallets, several are group-bys over billions of (wallet, block) and (wallet, market) pairs", options: { color: P.red, fontSize: 11.5 } }],
  { x: MX + 0.2, y: 1.48, w: 7.3, h: 0.8, fontFace: BODY, margin: 0, isTextBox: true, align: "center", valign: "middle" });
  L.label(s, "Memory: what the same job needs", MX, 2.6);
  const bars = [
    ["pandas, trades table in memory", T.pandas_gb_estimate, P.red],
    ["pandas, wallet-side view (2×)", T.pandas_gb_estimate * 2, P.red],
    ["Spark driver heap (local[10])", 10, P.green],
    ["This laptop's RAM", 16, P.muted],
  ];
  const maxv = Math.max(...bars.map((b) => b[1]));
  bars.forEach(([l, v, c], i) => {
    const y = 2.95 + i * 0.55;
    s.addShape("rect", { x: MX, y, w: 7.6, h: 0.42, fill: { color: P.card }, line: { type: "none" }, objectName: "track" });
    s.addShape("rect", { x: MX, y, w: 7.6 * v / maxv, h: 0.42, fill: { color: c, transparency: 20 }, line: { type: "none" }, objectName: "bar " + l });
    s.addText(l + "  ·  ~" + Math.round(v) + " GB", { x: MX + 0.12, y, w: 7.3, h: 0.42, fontFace: BODY, fontSize: 11.5, bold: true, color: P.white, margin: 0, valign: "middle", isTextBox: true });
  });
  L.label(s, "Other reasons", MX, 5.25);
  L.text(s, [
    { text: "Shuffles: wallet-level group-bys need all of a wallet's rows together; the biggest wallets have tens of millions of fills.", options: { bullet: true, breakLine: true } },
    { text: "Window functions: gaps between actions need each wallet's fills sorted in time, which is a distributed sort.", options: { bullet: true, breakLine: true } },
    { text: "Growth: the source adds ~70M fills a month, so the same code must run unchanged on a cluster.", options: { bullet: true } },
  ], { x: MX, y: 5.55, w: 7.6, h: 1.4, fontSize: 11.5 });
  const cards = [
    ["Month partitions", "The lake is partitioned by month, so a job on recent data skips the rest and months process in parallel.", P.teal],
    ["64-bit wallet ids", "xxhash64 replaces 42-byte address strings, cutting shuffle size for every wallet group-by about 4×.", P.amber],
    ["Spill, not crash", "Spark sorts and aggregates out of core: shuffle files spill to disk instead of running out of RAM.", P.green],
    ["Same code on a cluster", "Only SPARK_MASTER changes. Dataproc / HPC would run the identical jobs.", P.purple],
  ];
  cards.forEach(([h, b, c], i) => L.card(s, 8.45, 1.4 + i * 1.39, 4.35, 1.27, c, h, b, { size: 11 }));
});

// ---------------------------------------------------------------- 7. ingest
slide("ingest", "Pipeline", () => {
  const s = L.content(pres, "Pipeline · stage 1", "Data ingestion: src/ingest.py");
  s.addShape("roundRect", { x: MX, y: 1.4, w: 12.25, h: 0.45, fill: { color: P.card }, line: { color: P.teal, width: 1 }, rectRadius: 0.05, objectName: "url" });
  s.addText([{ text: "URL  →  ", options: { color: P.teal, bold: true } }, { text: "huggingface.co/datasets/SII-WANGZJ/Polymarket_data/resolve/main/2026-12-14/trades.parquet", options: { color: P.text } }],
    { x: MX + 0.2, y: 1.4, w: 12, h: 0.45, fontFace: MONO, fontSize: 11, margin: 0, valign: "middle", isTextBox: true });
  L.label(s, "What happened", MX, 2.1);
  const flow = [
    ["hf download (Xet)", "~10 MB/s for the first 40 GB", P.cyan],
    ["Stalled at 47.5 GB", "throughput fell to ~0.5 MB/s", P.red],
    ["Keep the prefix", "drop the last 64 MB, may be half-written", P.amber],
    ["8 parallel ranges", "curl -r a-b, ~19 MB/s total", P.green],
    ["Concatenate + verify", "size, row count, SHA-256", P.teal],
  ];
  flow.forEach(([h, b, c], i) => {
    const y = 2.4 + i * 0.88;
    L.card(s, MX, y, 3.9, 0.74, c, h, b, { size: 10.5, hsize: 11.5, hgap: 0.3 });
    if (i < flow.length - 1) L.arrow(s, MX + 1.95, y + 0.74, MX + 1.95, y + 0.88, P.muted);
  });
  const cards = [
    ["Three checks, cheapest first", "File size and Parquet footer row count against manifest.json (instant). Then SHA-256 of all 51 GB against the hash the Hub publishes (~90 s). Only the hash can catch a bad byte in the middle.", P.teal],
    ["Resumable by design", "--ranges N keeps whatever is already on disk, so a dropped connection costs minutes, not the whole 51 GB again.", P.amber],
    ["Only what we need", "Two of the five tables (52 GB of 311 GB). orderfilled (143 GB) has the same fills undecoded; users (66 GB) is a re-keyed copy we rebuild ourselves in Spark.", P.cyan],
    ["Result", "sha256 ccbd5c55…53756f4 matches the Hub. 1,422,998,687 rows, 1,414 row groups.", P.green],
  ];
  cards.forEach(([h, b, c], i) => L.card(s, 4.75, 2.1 + i * 1.2, 8.0, 1.08, c, h, b, { size: 11 }));
});

// ---------------------------------------------------------------- 8. lake
slide("lake", "Pipeline", () => {
  const s = L.content(pres, "Pipeline · stage 2", "Data lake: src/lake.py (PySpark)");
  L.text(s, "Reads the raw file once, keeps 12 columns, and writes zstd Parquet partitioned by month. Every later stage reads this lake.",
    { x: MX, y: 1.4, w: 12.2, h: 0.4, fontSize: 13 });
  const steps = ["Read 51 GB\n191 splits", "Cast uint64\n(decimal → long)", "xxhash64\nwallet ids", "Add month\ncolumn", "partitionBy\n(month)", "Wallet dim\n+ collision check"];
  steps.forEach((t, i) => {
    const x = MX + i * 2.07;
    s.addShape("roundRect", { x, y: 2.0, w: 1.85, h: 0.85, fill: { color: P.card }, line: { color: [P.cyan, P.teal, P.amber, P.green, P.purple, P.red][i], width: 1.25 }, rectRadius: 0.06, objectName: "step" });
    s.addText(t, { x, y: 2.0, w: 1.85, h: 0.85, fontFace: BODY, fontSize: 11, bold: true, color: P.white, align: "center", valign: "middle", margin: 0, isTextBox: true });
    if (i < steps.length - 1) L.arrow(s, x + 1.86, 2.42, x + 2.06, 2.42, P.muted);
  });
  L.label(s, "Spark session", MX, 3.15);
  L.table(s, [
    ["Setting", "Value", "Why"],
    ["master", "local[*]", "all 10 cores; a cluster URL on Dataproc"],
    ["spark.driver.memory", "10g", "leaves room for macOS + MongoDB"],
    ["sql.shuffle.partitions", "400–800", "small enough tasks to spill cleanly"],
    ["files.maxPartitionBytes", "256m", "191 input splits for 51 GB"],
    ["session.timeZone", "UTC", "hour-of-day features must not shift"],
    ["adaptive.enabled", "true", "coalesces tiny shuffle partitions"],
  ], MX, 3.45, 7.4, [2.4, 1.3, 3.7], { size: 10.5, rowH: 0.34, monoFirst: true });
  L.stat(s, 8.3, 3.15, 2.15, mins(T.lake_s), "lake build (51 GB in)", P.teal, { size: 26 });
  L.stat(s, 10.6, 3.15, 2.2, (T.lake_gb).toFixed(0) + " GB", "lake on disk (zstd)", P.green, { size: 26 });
  L.card(s, 8.3, 4.55, 4.5, 2.35, P.amber, "Why hash the wallets?",
    "An address is a 42-byte string; an xxhash64 id is 8 bytes. Every wallet group-by downstream shuffles billions of these. We keep a wallet dimension table (id → address) and check that the " + num(S.wallets_total) + " addresses got " + num(S.wallets_total) + " distinct ids: no collisions.", { size: 11 });
});

// ---------------------------------------------------------------- 9. features
slide("features", "Pipeline", () => {
  const s = L.content(pres, "Pipeline · stage 3", "Wallet features: src/features.py (PySpark)");
  L.text(s, "Each fill is exploded into two wallet-side rows (maker and taker, each with its own buy/sell direction). Separate distributed passes then build " +
    "one row per wallet.", { x: MX, y: 1.4, w: 12.2, h: 0.65, fontSize: 13 });
  const g = [
    ["1 · Activity", "fills, volume, markets, active days and 10-min windows, size median/CV, maker share, buy share, price mix", "groupBy(wallet)", P.cyan],
    ["2 · Block bursts", "fills per Polygon block (~2 s), fills per active block. A model feature only: one big order can sweep many fills", "sorted stream per wallet", P.amber],
    ["3 · Clock + daily", "hours traded per UTC day (bit mask) and overall → round-the-clock days, longest quiet stretch. People sleep", "bit_or per day · pivot(hour)", P.green],
    ["4 · Gaps", "seconds between a wallet's actions: median, 10th pct, share ≤ 2 s", "sortWithinPartitions + mapInPandas", P.purple],
    ["5 · Two-sided", "share of markets where the wallet both bought and sold, or held both outcomes (market making)", "groupBy(wallet, market)", P.red],
  ];
  g.forEach(([h, b, code, c], i) => {
    const y = 2.2 + i * 0.93;
    s.addShape("roundRect", { x: MX, y, w: 12.25, h: 0.82, fill: { color: P.card }, line: { color: c, width: 1.25 }, rectRadius: 0.05, objectName: h });
    s.addText(h, { x: MX + 0.2, y, w: 2.0, h: 0.82, fontFace: BODY, fontSize: 13, bold: true, color: c, valign: "middle", margin: 0, isTextBox: true });
    s.addText(b, { x: MX + 2.25, y, w: 6.4, h: 0.82, fontFace: BODY, fontSize: 11.5, color: P.text, valign: "middle", margin: 0, isTextBox: true });
    s.addText(code, { x: MX + 8.8, y, w: 3.3, h: 0.82, fontFace: MONO, fontSize: 10, color: P.muted, valign: "middle", margin: 0, isTextBox: true });
  });
  L.text(s, [{ text: "Output: ", options: { bold: true, color: P.teal } }, { text: num(S.wallets_total) + " wallets × 40 columns  ·  " + mins(T.features_s) + " on 10 cores" }],
    { x: MX, y: 6.85, w: 12, h: 0.3, fontSize: 12, color: P.muted });
});

// ---------------------------------------------------------------- 10. labels
slide("labels", "Model", () => {
  const s = L.content(pres, "Bot detection", "Weak labels: start from wallets nobody would argue about");
  L.text(s, "There is no list of known bots. So we label only the extremes with strict rules, train on those, and let the model decide the middle.",
    { x: MX, y: 1.4, w: 12.2, h: 0.4, fontSize: 13 });
  L.card(s, MX, 2.0, 6.0, 2.6, P.amber, "Bot seed (all must hold)",
    [{ text: "≥ 1,000 fills and ≥ 3 busy days (10+ fills)", options: { bullet: true, breakLine: true } },
      { text: "on at least half its busy days, trades in 20+ of the 24 UTC hours", options: { bullet: true, breakLine: true } },
      { text: "median gap ≤ 60 s between the blocks it trades in", options: { bullet: true } }], { size: 13 });
  L.card(s, 6.8, 2.0, 6.0, 2.6, P.cyan, "Human seed (all must hold)",
    [{ text: "≥ 20 fills over ≥ 3 days", options: { bullet: true, breakLine: true } },
      { text: "never active in more than 14 hours of any UTC day (it sleeps)", options: { bullet: true, breakLine: true } },
      { text: "median gap ≥ 5 minutes", options: { bullet: true } }], { size: 13 });
  L.stat(s, MX, 4.85, 2.9, num(S.classifier.seed_bot), "bot seeds", P.amber);
  L.stat(s, 3.6, 4.85, 2.9, num(S.classifier.seed_human), "human seeds", P.cyan);
  L.card(s, 6.8, 4.85, 6.0, 1.95, P.teal, "Everyone else",
    "Wallets with ≥ 20 fills that match neither rule get a bot probability from the classifier. Wallets with < 20 fills are 'casual': too little activity to judge, and counted with humans when we compare two groups.", { size: 11.5 });
});

// ---------------------------------------------------------------- 11. classifier
slide("classifier", "Model", () => {
  const s = L.content(pres, "Bot detection · Spark MLlib", "Two GBT models, and why we score with the weaker one");
  const A = S.classifier.A_all_features, B = S.classifier.B_behaviour_only;
  L.card(s, MX, 1.4, 4.0, 2.35, P.muted, "Model A · all features",
    "Sees the timing features the seed rules were built from. Test AUC " + A.test_auc.toFixed(4) + ". It mostly re-learns the rules, so a high score here proves little.", { size: 11.5 });
  L.card(s, MX, 3.9, 4.0, 2.9, P.amber, "Model B · behaviour only (used)",
    "Never sees anything about hours, days or gaps. Only trade sizes, maker share, price mix, fills per block, two-sided quoting, markets per day. Test AUC " + B.test_auc.toFixed(4) +
    ", accuracy " + pct(B.test_accuracy) + ". Bots differ in ways the labelling rules never looked at, so the labels describe a real type of trader.", { size: 11.5 });
  const imp = B.top_features.slice().reverse();
  s.addChart(pres.charts.BAR, [{ name: "importance", labels: imp.map((d) => d[0].replace(/_/g, " ").replace("log ", "")), values: imp.map((d) => +d[1].toFixed(3)) }],
    L.chartBase({ x: 4.75, y: 1.4, w: 4.4, h: 3.4, barDir: "bar", chartColors: [P.amber], showLegend: false, showTitle: true,
      title: "Model B: top features", showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.00", valAxisHidden: true, valGridLine: { style: "none" } }));
  L.table(s, [["Setting", "Value"], ["Estimator", "GBTClassifier, 60 trees"], ["Tuning", "3-fold CrossValidator"], ["Grid", "depth {3,5} × step {0.1,0.2}"],
    ["Chosen", "depth " + B.max_depth + ", step " + B.step_size], ["Balance", "humans sampled to 5× bots"], ["Split", "80 / 20 on seeds"]],
  9.35, 1.4, 3.45, [1.25, 2.2], { size: 10.5, rowH: 0.33 });
  L.label(s, "Cut-off sensitivity (bot if p ≥ …)", 4.75, 5.0);
  const sens = S.classifier.cutoff_sensitivity;
  L.table(s, [["p ≥", ...sens.map((d) => d.cutoff.toFixed(2))], ["bot wallets", ...sens.map((d) => num(d.bot_wallets))],
    ["bot volume", ...sens.map((d) => money(d.bot_usd, 0))]], 4.75, 5.3, 8.05, [1.55, 1.3, 1.3, 1.3, 1.3, 1.3], { size: 10.5, rowH: 0.34 });
  L.text(s, "We use p ≥ 0.8 for 'bot' and p ≤ 0.2 for 'human'; the rest stay 'uncertain'.", { x: 4.75, y: 6.45, w: 8, h: 0.3, fontSize: 11, color: P.muted });
});

module.exports = { pres, order, S, T, MAN, pct, cents, money, num, mins, slide, compact };

if (require.main === module) {
  require("./build_deck_results");
}
