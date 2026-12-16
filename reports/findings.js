// Result-dependent parts of the report: tables built from summary.json and the
// narrative for sections 1.1, 7 and 8 (in narrative.js).
const fs = require("fs");
const path = require("path");
const R = require("./report_lib");
const { C, p, h1, h2, h3, bullet, caption, img, table, spacer } = R;

module.exports = function (H) {
  const { pct, num, money, cents, mins, S, T, FIG } = H;
  const LABEL = { bot: "Bots", human: "Humans", uncertain: "Uncertain", casual: "Casual (<20 fills)" };
  const ORDER = ["bot", "uncertain", "human", "casual"];
  const N = require("./narrative")(H);

  const F = {
    share2026: S.growth.share_2026,
    peakFills: S.growth.peak_fills,
    keyFindings: () => N.keyFindings(),
    results: (add) => N.results(add),
    streamText: () => N.streamText(),
    extraChallenges: () => N.extraChallenges ? N.extraChallenges() : [],

    categoryTable: () => {
      const cats = Object.keys(S.volume_by_category);
      return table([["Category", "Volume (USD)", "Bot share of volume", "Examples"],
        ...cats.map((k) => [k[0].toUpperCase() + k.slice(1), money(S.volume_by_category[k]), pct(S.bot_share_by_category[k]),
          ({ sports: "NBA, NFL, soccer, tennis, esports match winners and in-play lines",
            crypto: "Bitcoin / Ethereum Up or Down (5–15 min), price targets",
            politics: "elections, nominations, wars and ceasefires",
            economy: "Fed decisions, CPI, stocks, tariffs",
            weather: "daily highest temperature in a city",
            other: "culture, tech, awards, everything else" })[k] || ""])], [1500, 1700, 2000, 4520], { boldFirst: true });
    },

    featureTimings: () => Object.entries(T.feature_parts || {}).map(([k, v]) => k + " " + mins(v)).join(", "),

    modelTable: () => {
      const A = S.classifier.A_all_features, B = S.classifier.B_behaviour_only;
      return table([["Model", "Features", "Test AUC", "Test PR-AUC", "Accuracy", "Best depth / step", "Top features"],
        ["A – all features", String(A.n_features), A.test_auc.toFixed(4), A.test_pr_auc.toFixed(4), pct(A.test_accuracy), A.max_depth + " / " + A.step_size,
          A.top_features.slice(0, 3).map((x) => x[0]).join(", ")],
        ["B – behaviour only (used)", String(B.n_features), B.test_auc.toFixed(4), B.test_pr_auc.toFixed(4), pct(B.test_accuracy), B.max_depth + " / " + B.step_size,
          B.top_features.slice(0, 3).map((x) => x[0]).join(", ")]],
      [1700, 900, 1000, 1100, 1000, 1200, 2820], { boldFirst: true, size: 17 });
    },
    modelText: () => N.modelText(),

    sensitivityTable: () => {
      const s = S.classifier.cutoff_sensitivity;
      const tot = S.volume_usd_total * 2;
      return table([["Cut-off p(bot) ≥", ...s.map((x) => x.cutoff.toFixed(2))],
        ["Bot wallets", ...s.map((x) => num(x.bot_wallets))],
        ["Bot volume (wallet-side)", ...s.map((x) => money(x.bot_usd))],
        ["Share of all volume", ...s.map((x) => pct(x.bot_usd / tot))]], [2470, 1450, 1450, 1450, 1450, 1450], { boldFirst: true });
    },
    sensitivityText: () => N.sensitivityText(),

    profileTable: () => {
      const m = S.median_profile;
      const rows = [["Median of", "Bots", "Humans"],
        ["fills", num(m.bot.n_fills), num(m.human.n_fills)],
        ["volume (USD)", money(m.bot.usd_total), money(m.human.usd_total)],
        ["active UTC hours", m.bot.active_hours.toFixed(0), m.human.active_hours.toFixed(0)],
        ["longest quiet stretch (h)", m.bot.longest_quiet_hours.toFixed(0), m.human.longest_quiet_hours.toFixed(0)],
        ["gap between actions", Math.round(m.bot.gap_median_s) + " s", mins(m.human.gap_median_s).replace(" min", " min")],
        ["max fills in one block", m.bot.max_fills_per_block.toFixed(0), m.human.max_fills_per_block.toFixed(0)],
        ["share of fills as maker", pct(m.bot.maker_share, 0), pct(m.human.maker_share, 0)],
        ["markets traded on both sides", pct(m.bot.two_sided_market_share, 0), pct(m.human.two_sided_market_share, 0)]];
      return table(rows, [4320, 2700, 2700], { boldFirst: true });
    },

    mongo: (k) => (T.mongo && T.mongo[k] ? num(T.mongo[k]) : "–"),

    dashboardImages: () => {
      const out = [];
      [["dash_who_trades.png", "Figure 12 – Dashboard: who trades"], ["dash_who_wins.png", "Figure 13 – Dashboard: who wins"],
        ["dash_wallets_live.png", "Figure 14 – Dashboard: wallet lookup and live bot radar"]].forEach(([f, c]) => {
        const fp = FIG(f);
        if (fs.existsSync(fp)) out.push(img(fp, 6.4, { title: c }), caption(c));
      });
      return out;
    },

    metricsTable: () => {
      const rows = [["Metric", "Value"],
        ["Raw data size", "51.2 GB trades + 0.84 GB markets (Parquet)"],
        ["Fills", "1,422,998,687"], ["Wallet-side rows", "2,845,997,374"],
        ["Wallets", num(S.wallets_total)], ["Markets / resolved", "6,428,845 / 5,660,084"],
        ["Lake size (zstd)", T.lake_gb.toFixed(1) + " GB, " + T.lake_months + " month partitions"],
        ["Lake build", mins(T.lake_s)], ["Feature build", mins(T.features_s)], ["Classifier (CV, 2 models)", mins(T.classify_s)],
        ["Performance stage", mins(T.performance_s)], ["MongoDB load", mins(T.serve_s || 0)],
        ["Seed wallets (bot / human)", num(S.classifier.seed_bot) + " / " + num(S.classifier.seed_human)],
        ["Model B test AUC", S.classifier.B_behaviour_only.test_auc.toFixed(4)],
        ["Wallets: bot / uncertain / human / casual", ORDER.map((k) => num(S.wallets_by_class[k] || 0)).join(" / ")],
        ["Bot share of volume (all time)", pct(S.volume_share_by_class.bot)],
        ["Bot share of volume, " + S.share_months[S.share_months.length - 1], pct(S.bot_share_last_month)],
        ["Bot share of fills (all time)", pct(S.bot_fill_share_total)],
        ["Return per $: bots", cents(S.return_per_usd.bot)], ["Return per $: humans", cents(S.return_per_usd.human)],
        ["Return per $: casual", cents(S.return_per_usd.casual)],
        ["Net transfer from humans + casual to bots", money(S.net_transfer_humans_casual_to_bots)],
        ["Wash volume removed", pct(S.wash_share_total)],
        ["Markets in accuracy test", num(S.accuracy_markets)],
        ["Spearman(bot share, Brier)", S.corr_botshare_brier_spearman.toFixed(3)]];
      return table(rows, [4600, 5120], { boldFirst: true });
    },
  };
  return F;
};
