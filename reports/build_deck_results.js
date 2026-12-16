// Results + closing slides, then writes the deck with speaker notes.
const fs = require("fs");
const path = require("path");
const L = require("./deck_lib");
const { P, K, HEAD, BODY, MONO, W, H, MX } = L;
const B = require("./build_deck");
const { pres, order, S, T, MAN, pct, cents, money, num, mins, slide, compact } = B;
const N = require("./narrative")({ S, T, pct, cents, money, num, mins });
const LABEL = { bot: "Bots", human: "Humans", uncertain: "Uncertain", casual: "Casual" };
const ORDER = ["bot", "uncertain", "human", "casual"];

// ---------------------------------------------------------------- 12. who trades
slide("who_trades", "Results", () => {
  const s = L.content(pres, "Results · who trades", N.deck.whoTradesTitle);
  const months = S.share_months;
  const data = ORDER.map((c) => ({ name: LABEL[c], labels: months.map((m) => m.slice(2)), values: S.share_series[c].map((v) => +(v * 100).toFixed(1)) }));
  s.addChart(pres.charts.BAR, data, L.chartBase({ x: MX, y: 1.4, w: 8.6, h: 5.45, barDir: "col", barGrouping: "percentStacked",
    chartColors: ORDER.map((c) => K[c]), showLegend: true, legendPos: "t", showTitle: true,
    title: "Share of monthly volume by wallet class (2024 → Dec 2026)", catAxisLabelFontSize: 8, barGapWidthPct: 15,
    valAxisLabelFormatCode: "0%" }));
  L.stat(s, 9.45, 1.4, 3.35, pct(S.volume_share_by_class.bot), "of all volume since 2022 is bots", P.amber);
  L.stat(s, 9.45, 2.8, 3.35, pct(S.bot_share_last_month), "bot share in " + months[months.length - 1], P.amber);
  L.stat(s, 9.45, 4.2, 3.35, pct((S.wallets_by_class.bot || 0) / S.wallets_total, 2), "of wallets are bots (" + num(S.wallets_by_class.bot || 0) + ")", P.cyan);
  L.text(s, N.deck.whoTradesNote, { x: 9.45, y: 5.6, w: 3.35, h: 1.3, fontSize: 11.5, color: P.muted });
});

// ---------------------------------------------------------------- 13. who wins
slide("who_wins", "Results", () => {
  const s = L.content(pres, "Results · who wins", N.deck.whoWinsTitle);
  const roles = ["maker", "taker"];
  const data = roles.map((r) => ({ name: "as " + r, labels: ORDER.map((c) => LABEL[c]),
    values: ORDER.map((c) => +((((S.return_by_role[c] || {})[r]) || 0) * 100).toFixed(2)) }));
  s.addChart(pres.charts.BAR, data, L.chartBase({ x: MX, y: 1.4, w: 7.6, h: 4.3, barDir: "col", chartColors: ["2F6F9F", "8FB8DE"],
    showLegend: true, legendPos: "t", showTitle: true, title: "Profit per $1 traded, in cents (resolved markets, wash removed)",
    showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.0", valAxisLabelFormatCode: "0.0" }));
  ORDER.forEach((c, i) => {
    const r = S.return_per_usd[c];
    L.stat(s, 8.45 + (i % 2) * 2.2, 1.4 + Math.floor(i / 2) * 1.45, 2.05, cents(r, 1), LABEL[c] + " overall\n" + money(S.pnl_usd[c], 0) + " total",
      r >= 0 ? P.green : P.red, { size: 24, h: 1.3 });
  });
  L.text(s, N.deck.whoWinsNote, { x: MX, y: 5.85, w: 12.2, h: 1.0, fontSize: 12.5 });
  L.text(s, N.deck.whoWinsSide, { x: 8.45, y: 4.4, w: 4.3, h: 1.4, fontSize: 11.5, color: P.muted });
});

// ---------------------------------------------------------------- 14. category
slide("category", "Results", () => {
  const s = L.content(pres, "Results · by market type", N.deck.categoryTitle);
  const cats = Object.keys(S.volume_by_category);
  const data = ["bot", "human", "casual"].map((c) => ({ name: LABEL[c], labels: cats.map((k) => k[0].toUpperCase() + k.slice(1)),
    values: cats.map((k) => +(S.return_by_category[c][k] * 100).toFixed(2)) }));
  s.addChart(pres.charts.BAR, data, L.chartBase({ x: MX, y: 1.4, w: 8.2, h: 5.4, barDir: "col", chartColors: [K.bot, K.human, K.casual],
    showLegend: true, legendPos: "t", showTitle: true, title: "Profit per $1 traded by category, in cents", valAxisLabelFormatCode: "0.0" }));
  L.table(s, [["Category", "Volume", "Bot share"], ...cats.map((k) => [k[0].toUpperCase() + k.slice(1), money(S.volume_by_category[k], 1), pct(S.bot_share_by_category[k], 0)])],
    9.05, 1.4, 3.75, [1.35, 1.2, 1.2], { size: 11, rowH: 0.34 });
  L.text(s, N.deck.categoryNote, { x: 9.05, y: 1.6 + 0.34 * (cats.length + 1), w: 3.75, h: 2.8, fontSize: 11.5, color: P.muted });
});

// ---------------------------------------------------------------- 15. money flow
slide("flows", "Results", () => {
  const s = L.content(pres, "Results · who pays whom", N.deck.flowsTitle);
  const f = S.flows_maker_pnl;
  const vals = ORDER.flatMap((a) => ORDER.map((b) => f[a + "->" + b] || 0));
  const vmax = Math.max(...vals.map(Math.abs));
  const shade = (v) => {
    const t = Math.min(1, Math.abs(v) / vmax);
    const mix = (c1, c2) => c1.map((x, i) => Math.round(x + (c2[i] - x) * t));
    const base = [12, 30, 48], pos = [39, 201, 122], neg = [255, 90, 90];
    return mix(base, v >= 0 ? pos : neg).map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
  };
  const rows = [[{ text: "maker ↓   taker →", options: { color: P.muted } }, ...ORDER.map((c) => LABEL[c])]];
  ORDER.forEach((a) => rows.push([LABEL[a], ...ORDER.map((b) => {
    const v = f[a + "->" + b] || 0;
    return { text: money(v, 0), options: { fill: { color: shade(v) }, color: P.white, bold: true, align: "center" } };
  })]));
  L.table(s, rows, MX, 1.5, 7.4, [1.8, 1.4, 1.4, 1.4, 1.4], { size: 13, rowH: 0.62 });
  L.text(s, "Each cell: money the maker (row) won from the taker (column) on resolved markets. Green = maker won, red = maker lost.",
    { x: MX, y: 4.75, w: 7.4, h: 0.6, fontSize: 11, color: P.muted });
  L.stat(s, MX, 5.45, 3.6, money(S.net_transfer_humans_casual_to_bots, 0), "net from humans + casual to bots", S.net_transfer_humans_casual_to_bots >= 0 ? P.amber : P.cyan);
  L.stat(s, 4.3, 5.45, 3.6, pct(S.top1pct_share_of_profits.bot || 0, 0), "of bot profit goes to the top 1% of bots", P.amber);
  L.card(s, 8.3, 1.5, 4.5, 5.2, P.teal, "Reading it", N.deck.flowsNote, { size: 12 });
});

// ---------------------------------------------------------------- 16. accuracy
slide("accuracy", "Results", () => {
  const s = L.content(pres, "Results · does it matter", N.deck.accuracyTitle);
  const q = S.accuracy_quintiles;
  const labs = Object.keys(q);
  s.addChart(pres.charts.BAR, [{ name: "Brier at mid-life", labels: labs.map((l) => l.replace(" fewest bots", "\nfewest bots").replace(" most bots", "\nmost bots")), values: labs.map((l) => +q[l].brier.toFixed(4)) },
    { name: "Brier at last trade", labels: labs, values: labs.map((l) => +q[l].brier_last.toFixed(4)) }],
  L.chartBase({ x: MX, y: 1.4, w: 7.3, h: 4.5, barDir: "col", chartColors: [P.amber, "6B5A2E"], showLegend: true, legendPos: "t",
    showTitle: true, title: "Brier score by bot-share quintile (lower = more accurate)", showValue: true, dataLabelPosition: "outEnd",
    dataLabelFormatCode: "0.000", valAxisLabelFormatCode: "0.00" }));
  L.table(s, [["Quintile", "Avg bot share", "Markets"], ...labs.map((l) => [l.split(" ")[0], pct(q[l].bot, 0), num(q[l].n)])],
    8.2, 1.4, 4.6, [1.4, 1.7, 1.5], { size: 11, rowH: 0.34 });
  L.text(s, N.deck.accuracyNote, { x: 8.2, y: 3.65, w: 4.6, h: 3.1, fontSize: 11.5, color: P.text });
  L.text(s, "Method: YES price at the halfway point of each market's trading life vs the outcome, " + num(S.accuracy_markets) +
    " resolved markets with 100+ trades. Spearman(bot share, Brier) = " + S.corr_botshare_brier_spearman.toFixed(3) + ".",
  { x: MX, y: 6.05, w: 7.3, h: 0.8, fontSize: 11, color: P.muted });
});

// ---------------------------------------------------------------- 17. robustness
slide("robust", "Results", () => {
  const s = L.content(pres, "Results · checks", "Wash trading and other ways the numbers could be wrong");
  const w = S.wash_by_month || {};
  L.stat(s, MX, 1.4, 3.0, pct(S.wash_share_total), "of volume flagged as wash (pairs trading back and forth)", P.red);
  L.stat(s, MX, 2.85, 3.0, compact(S.wash_trades_total), "wash trades removed before any P&L", P.red);
  L.card(s, MX, 4.3, 3.0, 2.5, P.red, "The filter", "Same two wallets, same market, ≥ 4 trades both ways, ≥ $100, net position change < 10%. A lower bound: rings of 3+ wallets slip through.", { size: 11 });
  const checks = N.deck.checks;
  checks.forEach(([h, b, c], i) => L.card(s, 3.8, 1.4 + i * 1.37, 9.0, 1.25, [P.amber, P.cyan, P.green, P.purple][i], h, b, { size: 11.5 }));
});

// ---------------------------------------------------------------- 18. live
slide("live", "System", () => {
  const s = L.content(pres, "Serving + real time", "MongoDB, a Streamlit dashboard, and a live bot radar");
  const steps = [["Lake (Dec 12)", "1 day of fills", P.muted], ["producer.py", "Kafka topic\npolymarket.trades", P.cyan], ["bot_radar.py", "Spark Structured\nStreaming", P.amber], ["MongoDB", "live_radar\nlive_alerts", P.green], ["Streamlit", "radar tab", P.purple]];
  steps.forEach(([h, b, c], i) => {
    const x = MX + i * 2.5;
    L.card(s, x, 1.45, 2.15, 1.15, c, h, b, { size: 10.5, hsize: 12, hgap: 0.34 });
    if (i < steps.length - 1) L.arrow(s, x + 2.16, 2.02, x + 2.49, 2.02, P.muted);
  });
  const shot = path.join(__dirname, "figures", "dash_wallets_live.png");
  const shot2 = path.join(__dirname, "figures", "dash_who_trades.png");
  if (fs.existsSync(shot2)) s.addImage({ path: shot2, x: MX, y: 2.8, w: 5.9, h: 5.9 * 950 / 1440, objectName: "dashboard" });
  if (fs.existsSync(shot)) s.addImage({ path: shot, x: 6.9, y: 2.8, w: 5.9, h: 5.9 * 950 / 1440, objectName: "live radar" });
  L.text(s, N.deck.liveNote, { x: MX, y: 6.78, w: 12.3, h: 0.3, fontSize: 11, color: P.muted });
});

// ---------------------------------------------------------------- 19. challenges
slide("challenges", "System", () => {
  const s = L.content(pres, "Engineering", "Problems that cost real time, and the fixes");
  const ch = [
    ["01 Download stalled at 47.5 GB", "Xet dropped to 0.5 MB/s.", "Keep prefix, 8 parallel HTTP ranges, SHA-256 matches the Hub.", P.cyan],
    ["02 uint64 read as decimal(20,0)", "Spark has no unsigned long; time functions broke.", "Cast timestamp and block to long once, in the lake.", P.teal],
    ["03 Five-hour time shift", "Session time zone was the laptop's; pymongo stored naive local times as UTC.", "spark.sql.session.timeZone=UTC; epoch seconds in MongoDB.", P.amber],
    ["04 Classifier copied the rules", "Perfect AUC by splitting on fill count, then on fills per block.", "Drop counts; score with model B, which never sees rule features.", P.red],
    ["05 Window stuck on a 21M-fill wallet", "lag() over Window buffers a wallet's whole history; 9 tasks ran 47+ min.", "Sort within partitions + mapInPandas that streams each wallet with constant memory.", P.purple],
    ["06 ANSI divide-by-zero", "One $0 wallet killed a 2.85B-row job in Spark 4.", "try_divide for ratios; ANSI off for analytics.", P.green],
  ];
  ch.forEach(([h, prob, fix, c], i) => {
    const x = MX + (i % 3) * 4.1, y = 1.4 + Math.floor(i / 3) * 2.75;
    L.card(s, x, y, 3.95, 2.6, c, h, [
      { text: "PROBLEM", options: { bold: true, color: P.muted, fontSize: 9.5, breakLine: true } },
      { text: prob, options: { breakLine: true } },
      { text: " ", options: { fontSize: 6, breakLine: true } },
      { text: "FIX", options: { bold: true, color: P.muted, fontSize: 9.5, breakLine: true } },
      { text: fix }], { size: 11.5 });
  });
});

// ---------------------------------------------------------------- 20. summary
slide("summary", "Wrap-up", () => {
  const s = L.content(pres, "Results summary", "The numbers");
  const st = [
    ["1.42B", "fills processed", P.teal], ["2.85B", "wallet-side rows", P.teal], [(S.wallets_total / 1e6).toFixed(1) + "M", "wallets scored", P.teal], [mins(T.features_s), "feature build, 10 cores", P.teal],
    [pct(S.volume_share_by_class.bot, 0), "bot share of volume", P.amber], [pct(S.bot_share_last_month, 0), "bot share, latest month", P.amber], [S.classifier.B_behaviour_only.test_auc.toFixed(4), "model B test AUC", P.amber], [num(S.wallets_by_class.bot || 0), "bot wallets", P.amber],
    [cents(S.return_per_usd.bot, 1), "bots, per $ traded", S.return_per_usd.bot >= 0 ? P.green : P.red], [cents(S.return_per_usd.human, 1), "humans, per $ traded", S.return_per_usd.human >= 0 ? P.green : P.red],
    [cents(S.return_per_usd.casual, 1), "casual, per $ traded", S.return_per_usd.casual >= 0 ? P.green : P.red], [money(S.net_transfer_humans_casual_to_bots, 0), "net to bots", P.green],
    [pct(S.wash_share_total, 1), "wash volume removed", P.red], [num(S.accuracy_markets), "markets in accuracy test", P.purple], [S.corr_botshare_brier_spearman.toFixed(2), "Spearman bot share vs Brier", P.purple], [T.lake_gb.toFixed(0) + " GB", "lake on disk", P.purple],
  ];
  st.forEach(([v, l, c], i) => L.stat(s, MX + (i % 4) * 3.1, 1.4 + Math.floor(i / 4) * 1.37, 2.95, v, l, c, { size: 26, h: 1.22 }));
});

// ---------------------------------------------------------------- 21. conclusion
slide("conclusion", "Wrap-up", () => {
  const s = L.content(pres, "Conclusion", "What this means, and what I'd do next");
  L.label(s, "Takeaways", MX, 1.4);
  N.deck.takeaways.forEach((t, i) => {
    s.addShape("roundRect", { x: MX, y: 1.7 + i * 0.86, w: 6.6, h: 0.76, fill: { color: P.card }, line: { color: P.line, width: 0.75 }, rectRadius: 0.05, objectName: "takeaway" });
    s.addShape("ellipse", { x: MX + 0.18, y: 1.7 + i * 0.86 + 0.28, w: 0.2, h: 0.2, fill: { color: P.teal }, line: { type: "none" }, objectName: "dot" });
    s.addText(t, { x: MX + 0.52, y: 1.7 + i * 0.86, w: 5.95, h: 0.76, fontFace: BODY, fontSize: 12, color: P.text, valign: "middle", margin: 0, isTextBox: true });
  });
  L.label(s, "Future work", 7.45, 1.4);
  const fw = [
    ["Cluster run", "Same jobs on Dataproc with the 143 GB orderfilled table, to include fees and the taker summary events.", P.amber],
    ["Positions, not fills", "Rebuild positions with split/merge/redeem events for true realised P&L.", P.cyan],
    ["Wallet clusters", "Link wallets funded from the same address to find firms running many bots.", P.green],
    ["Live on-chain feed", "Replace the Kafka replay with a Polygon websocket so the radar runs on real time.", P.purple],
    ["Better wash detection", "Graph cycles of 3+ wallets (GraphFrames), not just pairs.", P.red],
  ];
  fw.forEach(([h, b, c], i) => L.card(s, 7.45, 1.7 + i * 1.03, 5.35, 0.93, c, h, b, { size: 10.5, hsize: 11.5, hgap: 0.3 }));
});

// ---------------------------------------------------------------- 22. thanks
slide("thanks", "Wrap-up", () => {
  const s = pres.addSlide({ masterName: "DARK_TITLE", sectionTitle: pres._section });
  s.addText("Thank you", { x: MX, y: 1.6, w: 9, h: 1.3, fontFace: HEAD, fontSize: 60, bold: true, color: P.white, margin: 0, isTextBox: true });
  s.addText("Questions?", { x: MX, y: 2.9, w: 9, h: 0.6, fontFace: BODY, fontSize: 24, color: P.cyan, margin: 0, isTextBox: true });
  s.addShape("roundRect", { x: MX, y: 3.95, w: 6.2, h: 0.6, fill: { color: P.card }, line: { color: P.teal, width: 1 }, rectRadius: 0.05, objectName: "repo" });
  s.addText("github.com/sm11t/polymarket-bots", { x: MX, y: 3.95, w: 6.2, h: 0.6, fontFace: MONO, fontSize: 14, color: P.teal, align: "center", valign: "middle", margin: 0, isTextBox: true });
  s.addText([
    { text: "NYU Tandon School of Engineering  ·  CS-GY 6513 Big Data  ·  Fall 2026", options: { breakLine: true } },
    { text: "PySpark 4.0 · Spark MLlib · Structured Streaming · Kafka 4.4 · MongoDB 9.0 · Streamlit · DuckDB", options: { breakLine: true } },
    { text: "Data: SII-WANGZJ/Polymarket_data (Hugging Face), Nov 2022 – Dec 2026" }],
  { x: MX, y: 4.9, w: 10, h: 1.0, fontFace: BODY, fontSize: 12, color: P.muted, margin: 0, isTextBox: true, paraSpaceAfter: 4 });
  s.addText([{ text: "Asmit Datta", options: { bold: true, color: P.white } }, { text: "     ard10037", options: { color: P.cyan } }],
    { x: MX, y: 6.2, w: 6, h: 0.4, fontFace: BODY, fontSize: 16, margin: 0, isTextBox: true });
});

// ---------------------------------------------------------------- build
const notes = require("./notes")({ S, T, pct, cents, money, num, mins });
const sections = new Set();
const titles = {};
for (const [key, section, fn] of order) {
  pres._lastTitle = { title: "Title slide: Bots vs. Humans", thanks: "Thank you / questions" }[key] || null;
  if (!sections.has(section)) { pres.addSection({ title: section }); sections.add(section); }
  pres._section = section;
  fn();
  titles[key] = pres._lastTitle;
  const sl = pres.slides[pres.slides.length - 1];
  if (notes[key]) sl.addNotes(notes[key]);
  else console.warn("no notes for", key);
}
const out = path.join(__dirname, "Bots_vs_Humans_Presentation.pptx");
pres.writeFile({ fileName: out }).then(() => {
  console.log("wrote", out, pres.slides.length, "slides");
  fs.writeFileSync(path.join(__dirname, "slide_titles.json"), JSON.stringify(titles, null, 1));
  fs.writeFileSync(path.join(__dirname, "talking_notes.json"), JSON.stringify(order.map(([k]) => [k, notes[k]]), null, 1));
});
