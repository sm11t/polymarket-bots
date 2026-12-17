// Narrative text built from the real numbers in summary.json. Used by the report
// (findings.js) and the deck (build_deck_results.js).
const R = require("./report_lib");

module.exports = (H) => {
  const { S, T, pct, num, money, cents, mins } = H;
  const c = (x, d = 2) => (x >= 0 ? "+" : "−") + Math.abs(x * 100).toFixed(d) + "¢";
  const y = S.bot_share_by_year;
  const r = S.return_per_usd, rr = S.return_by_role;
  const f = S.flows_maker_pnl;
  const q = S.accuracy_quintiles, qk = Object.keys(q);
  const acat = S.accuracy_by_category;
  const sens = S.classifier.cutoff_sensitivity;
  const tot2 = S.volume_usd_total * 2;  // wallet-side volume, wash removed
  const B = S.classifier.B_behaviour_only;
  const bq = S.return_by_quarter.bot;
  const bc = S.bot_share_by_category;
  const rc = S.return_by_category;
  const wb = S.wallets_by_class;
  const lastM = S.share_months[S.share_months.length - 1];

  const deck = {
    whoTradesTitle: "Bots went from a third of volume to two thirds",
    whoTradesNote: "Bot share by year: " + ["2022", "2023", "2024", "2025", "2026"].map((k) => k + " " + pct(y[k], 0)).join(", ") +
      ". Bots also make " + pct(S.bot_fill_share_total, 0) + " of all fills.",
    whoWinsTitle: "Bots make money; humans and casual traders pay for it",
    whoWinsNote: "Per dollar traded on resolved markets, bots made " + c(r.bot) + " and humans lost " + c(r.human).replace("−", "") +
      ". Bots win as makers and as takers; humans lose both ways. One-off 'casual' wallets lose most: " + c(rr.casual.taker, 1) + " per dollar when they take liquidity.",
    whoWinsSide: "Bot profit is concentrated: only " + pct(S.share_wallets_profitable.bot, 0) + " of bot wallets made money, and the top 1% of bots took " +
      pct(S.top1pct_share_of_profits.bot, 0) + " of bot profits.",
    categoryTitle: "Same pattern in every kind of market",
    categoryNote: "Bots are positive in all six categories and humans negative in all six. Casual traders lose most in sports (" + c(rc.casual.sports, 1) +
      " per $). Bots are thickest in crypto (" + pct(bc.crypto, 0) + ") and sports (" + pct(bc.sports, 0) + "), the fast short-dated markets.",
    flowsTitle: "Most of the money moves from human takers to bot makers",
    flowsNote: [
      { text: "Bot makers won " + money(f["bot->human"], 0) + " from humans who crossed the spread. That is the bots' biggest source of profit: they post prices, people trade into them, and the people are wrong slightly more often than the price implies.", options: { breakLine: true } },
      { text: " ", options: { breakLine: true, fontSize: 6 } },
      { text: "When humans post the orders, bot takers pick them off: " + money(-f["human->bot"], 0) + ".", options: { breakLine: true } },
      { text: " ", options: { breakLine: true, fontSize: 6 } },
      { text: "Bots also fight each other: bot takers won " + money(-f["bot->bot"], 0) + " from bot makers, probably the fastest bots catching slower bots' stale quotes." }],
    accuracyTitle: "Bot-heavy markets forecast as well, once you compare like with like",
    accuracyNote: "Across all markets, the quintile with the most bot trading has a worse Brier score (" + q[qk[4]].brier.toFixed(3) + " vs " + q[qk[0]].brier.toFixed(3) +
      "). But that is a mix effect: bot-heavy markets are mostly 15-minute crypto and live sports, which are close to coin flips halfway through. Within politics, economy, weather and other markets, the most bot-heavy fifth is the most accurate (politics " +
      acat.politics[0].toFixed(3) + " → " + acat.politics[4].toFixed(3) + ", economy " + acat.economy[0].toFixed(3) + " → " + acat.economy[4].toFixed(3) + "). By the last trade every group is near-perfect.",
    checks: [
      ["Cut-off for 'bot'", "Moving the p(bot) threshold from 0.5 to 0.95 changes bot wallets from " + num(sens[0].bot_wallets) + " to " + num(sens[4].bot_wallets) +
        ", and bot volume share from " + pct(sens[0].bot_usd / tot2, 0) + " to " + pct(sens[4].bot_usd / tot2, 0) + ". The ranking of who wins does not change.", 0],
      ["Bots that sleep", num(S.bots_sleepy.wallets) + " wallets called bots (" + pct(S.bots_sleepy.share_wallets, 0) + ") never trade more than 14 hours in a day. They could be session bots or very active people, but they hold only " +
        pct(S.bots_sleepy.share_bot_usd, 1) + " of bot volume.", 0],
      ["Seeds vs final labels", "Of " + num(S.classifier.seed_human) + " human seeds, " + num(S.seed_vs_class["0->bot"]) + " (" + pct(S.seed_vs_class["0->bot"] / S.classifier.seed_human, 2) +
        ") ended up classed as bots. Of " + num(S.classifier.seed_bot) + " bot seeds, " + num(S.seed_vs_class["1->human"]) + " became human.", 0],
      ["What P&L misses", "Fees and liquidity rewards are not on-chain in this data. Rewards go to makers, mostly bots, so bot profit is if anything understated.", 0],
    ],
    liveNote: "Replay of 400,000 fills from 12 Dec 2026 at 240× speed: 383 one-minute windows and 177 emerging-bot alerts written to MongoDB. Bot share overnight (UTC) was ~98%.",
    takeaways: [
      "Polymarket is mostly bots now: " + pct(y["2026"], 0) + " of 2026 volume, up from " + pct(y["2023"], 0) + " in 2023.",
      "Bots earn about " + c(r.bot, 1) + " per dollar; humans lose about " + c(r.human, 1).replace("−", "") + ". Small per trade, " + money(S.net_transfer_humans_casual_to_bots, 0) + " in total.",
      "The bot edge is shrinking as bots compete: " + c(bq["2024Q3"], 1) + " per $ in Q3 2024, " + (bq["2026Q2"] * 100).toFixed(1) + "–" + (bq["2026Q1"] * 100).toFixed(1) + "¢ per quarter in 2026.",
      "For a person, taking liquidity against bots in fast markets is the losing trade; casual one-off bets lose " + c(rr.casual.taker, 1).replace("−", "") + " per $.",
      "Bot-heavy markets forecast as well or better within each category; the prices are not 'just noise'.",
      "Simple wash trading (two wallets trading back and forth) is " + pct(S.wash_share_total, 1) + " of volume, peaking at " + pct(S.wash_peak[1], 0) + " in Nov 2024.",
    ],
  };

  // ---------------------------------------------------------------- report text
  const { p, h1, h2, h3, bullet, caption, img, table, spacer } = R;
  const path = require("path");
  const FIG = (n) => path.join(__dirname, "figures", n);

  const keyFindings = () => [
    bullet("**Most trading is bots, and the share is rising.** " + num(wb.bot) + " wallets (" + pct(wb.bot / S.wallets_total, 1) + ") are bots; they make " + pct(S.volume_share_by_class.bot) + " of volume and " + pct(S.bot_fill_share_total, 0) + " of fills. Their volume share rose from " +
      pct(y["2023"], 0) + " in 2023 to " + pct(y["2026"], 0) + " in 2026."),
    bullet("**Bots make money and people lose it.** Per dollar traded on resolved markets, bots earned " + c(r.bot) + " (" + money(S.pnl_usd.bot) + "), humans lost " +
      c(r.human).replace("−", "") + " (" + money(S.pnl_usd.human) + ") and casual wallets lost " + c(r.casual).replace("−", "") + " (" + money(S.pnl_usd.casual) + ")."),
    bullet("**Most of the money moves from human takers to bot makers** (" + money(f["bot->human"]) + "). In total " + money(S.net_transfer_humans_casual_to_bots) + " moved from humans and casual traders to bots."),
    bullet("**The bot edge is shrinking**, from " + c(bq["2024Q3"], 1) + " per dollar in Q3 2024 to " + c(bq["2026Q2"], 2) + "–" + c(bq["2026Q1"], 2).replace("+", "") + " in 2026, and is concentrated: the top 1% of bot wallets earned " + pct(S.top1pct_share_of_profits.bot, 0) + " of bot profit."),
    bullet("**Bot-heavy markets are not worse forecasters.** The overall link to worse Brier scores (Spearman " + S.corr_botshare_brier_spearman.toFixed(2) +
      ") comes from market type; within politics, economy, weather and other, the most bot-heavy fifth is the most accurate."),
    bullet("**Wash trading** (two-wallet round trips) is " + pct(S.wash_share_total, 1) + " of volume, peaking at " + pct(S.wash_peak[1], 0) + " in November 2024."),
  ];

  const modelText = () => "Model A separates the seeds using just the two daily-hours features the bot rule checks. Model B reaches a test AUC of " +
    B.test_auc.toFixed(4) + " without any time features, relying mostly on markets traded per day (" + pct(B.top_features[0][1], 0) +
    " of importance), then maker share, fills per block and two-sided quoting. The two models agree on " + pct(S.classifier.model_A_B_agreement, 1) + " of wallets.";

  const sensitivityText = () => "Raising the cut-off from 0.5 to 0.95 removes " + pct(1 - sens[4].bot_wallets / sens[0].bot_wallets, 0) + " of bot wallets but moves bot volume share only from " +
    pct(sens[0].bot_usd / tot2, 0) + " to " + pct(sens[4].bot_usd / tot2, 0) + "; the large wallets are bots at any threshold. " + num(S.bots_sleepy.wallets) + " bot wallets (" + pct(S.bots_sleepy.share_wallets, 0) +
    ") are never active more than 14 hours a day; Model B calls them bots for how they trade, and they hold " + pct(S.bots_sleepy.share_bot_usd, 1) + " of bot volume. The median bot trades " +
    S.median_profile.bot.markets_per_day.toFixed(0) + " markets a day with " + Math.round(S.median_profile.bot.gap_median_s) + " s between actions; the median human trades " +
    S.median_profile.human.markets_per_day.toFixed(0) + " with " + Math.round(S.median_profile.human.gap_median_s / 60) + " minutes between actions.";

  const results = (add) => {
    const cats = Object.keys(S.volume_by_category);
    const cap = (k) => k[0].toUpperCase() + k.slice(1);
    const LB = { bot: "Bots", uncertain: "Uncertain", human: "Humans", casual: "Casual (<20 fills)" };
    add(h1("7. Results"),
      h2("7.1 Who Trades"),
      img(FIG("fig_share_over_time.png"), 6.2, { title: "Volume share by class" }),
      caption("Figure 5 – Share of monthly volume by wallet class (wash trades removed)"),
      table([["Class", "Wallets", "Share of wallets", "Fills", "Share of volume"],
        ...["bot", "uncertain", "human", "casual"].map((k) => [LB[k], num(wb[k]), pct(wb[k] / S.wallets_total, 1), num(S.fills_by_class[k]), pct(S.volume_share_by_class[k], 1)])],
        [2400, 1700, 1800, 2000, 1820], { boldFirst: true }),
      caption("Table 8 – Wallets, fills and volume by class"),
      p("Bots were about a third of volume in 2022–23 and have climbed since: " + pct(y["2024"], 0) + " in 2024, " + pct(y["2025"], 0) + " in 2025, " + pct(y["2026"], 0) + " in 2026 and " +
        pct(S.bot_share_last_month, 0) + " in " + lastM + ". The dip in late 2024 is the US election, when many new people arrived. Under 4% of wallets make almost four in five fills."),
      h2("7.2 Who Wins"),
      img(FIG("fig_return_by_class.png"), 5.4, { title: "Return per dollar" }),
      caption("Figure 6 – Profit per dollar traded on resolved markets, by class and role"),
      table([["Class", "Resolved volume", "P&L", "Per $", "As maker", "As taker", "Wallets in profit*"],
        ...["bot", "uncertain", "human", "casual"].map((k) => [LB[k].replace(" (<20 fills)", ""), money(S.resolved_usd[k]), money(S.pnl_usd[k]),
          c(r[k]), c(rr[k].maker), c(rr[k].taker), pct(S.share_wallets_profitable[k], 0)])], [1300, 1500, 1350, 1300, 1400, 1400, 1470], { boldFirst: true, size: 17 }),
      caption("Table 9 – Markout-to-resolution P&L by class (*wallets with ≥ $100 resolved)"),
      p("Bots win as makers and even more as takers; humans lose about a cent per dollar either way, and casual wallets lose " + c(rr.casual.taker).replace("−", "") + " per dollar as takers. Profit is concentrated: only " +
        pct(S.share_wallets_profitable.bot, 0) + " of bot wallets made money and the top 1% took " + pct(S.top1pct_share_of_profits.bot, 0) + " of bot profit."),
      img(FIG("fig_return_by_quarter.png"), 5.4, { title: "Return by quarter" }),
      caption("Figure 7 – Return per dollar by quarter"),
      p("The bot edge fell from " + c(bq["2024Q3"]) + " per dollar in Q3 2024 to about a cent through 2025 and " + c(bq["2026Q2"]) + " to " + c(bq["2026Q1"]) + " in 2026, as more bots compete for the same order flow."),
      h2("7.3 By Market Category"),
      img(FIG("fig_return_by_category.png"), 5.8, { title: "Return by category" }),
      caption("Figure 8 – Return per dollar by market category"),
      table([["Category", "Volume", "Bot share", "Bots per $", "Humans per $", "Casual per $"],
        ...cats.map((k) => [cap(k), money(S.volume_by_category[k]), pct(bc[k], 0), c(rc.bot[k]), c(rc.human[k]), c(rc.casual[k])])], [1600, 1700, 1500, 1600, 1660, 1660], { boldFirst: true }),
      caption("Table 10 – Volume, bot share and return per dollar by category"),
      p("Bots > humans > casual in every category. Bots dominate the fast markets, crypto (" + pct(bc.crypto, 0) + ") and sports (" + pct(bc.sports, 0) + "), where a few seconds of speed matter."),
      h2("7.4 Who Pays Whom"),
      img(FIG("fig_flows.png"), 4.0, { title: "Money flows" }),
      caption("Figure 9 – Money won by the maker (row) from the taker (column) on resolved markets"),
      p("Because every resolved fill is zero-sum, the matrix shows exactly who paid whom. Bot makers won " + money(f["bot->human"]) + " from human takers, the largest cell. Bot takers won " +
        money(-f["human->bot"]) + " from human makers by picking off stale orders, and " + money(-f["bot->bot"]) + " from bot makers. Net, " + money(S.net_transfer_humans_casual_to_bots) + " moved from humans and casual traders to bots."),
      h2("7.5 Are Bot-Heavy Markets Better Forecasters?"),
      img(FIG("fig_accuracy.png"), 5.6, { title: "Accuracy by bot share" }),
      caption("Figure 10 – Brier score at each market's midpoint, by bot-share quintile"),
      table([["Quintile", "Avg bot share", "Markets", "Brier at midpoint", "Brier at last trade"],
        ...qk.map((k) => [k, pct(q[k].bot, 0), num(q[k].n), q[k].brier.toFixed(3), q[k].brier_last.toFixed(4)])], [2400, 1800, 1700, 1900, 1920], { boldFirst: true }),
      caption("Table 11 – Accuracy by bot-share quintile (" + num(S.accuracy_markets) + " markets with ≥ 100 trades)"),
      p("Overall, more bots means a worse midpoint Brier score (" + q[qk[0]].brier.toFixed(3) + " → " + q[qk[4]].brier.toFixed(3) + "), but that is a mix effect: bot-heavy markets are mostly 15-minute crypto and live sports, near coin flips at their midpoint. Within categories it reverses: politics " +
        acat.politics[0].toFixed(3) + " → " + acat.politics[4].toFixed(3) + ", economy " + acat.economy[0].toFixed(3) + " → " + acat.economy[4].toFixed(3) + ", weather " + acat.weather[0].toFixed(3) + " → " + acat.weather[4].toFixed(3) +
        "; crypto and sports barely change. At the last trade every quintile is near-perfect. This is correlation, not causation (bots may choose easier markets), but bot-driven prices are not noise."),
      h2("7.6 Wash Trading"),
      img(FIG("fig_wash.png"), 5.6, { title: "Wash share" }),
      caption("Figure 11 – Share of volume flagged as two-wallet round-trip trading"),
      p("The filter removed " + num(S.wash_trades_total) + " trades, " + pct(S.wash_share_total, 1) + " of volume, peaking at " + pct(S.wash_peak[1], 0) + " in November 2024 and mostly 1–5% a month since 2025 (9% in October 2025)."),
      spacer());

    add(h1("8. What This Means"),
      bullet("**For traders:** the average person loses about a cent per dollar, mostly to bots whose prices they trade into; losses are largest in fast crypto and sports markets."),
      bullet("**For Polymarket:** two thirds of volume comes from about " + num(wb.bot) + " automated wallets. Their liquidity keeps spreads tight, but their profit comes from ordinary users, and their margin is shrinking."),
      bullet("**For people reading prices as forecasts:** bot-dominated markets are as accurate as others of the same type, and more accurate in politics and economy."),
      spacer());
  };

  const streamText = () => "A test replay of 400,000 fills from 12 December 2026 at 240× speed produced 383 one-minute windows and 177 alerts; bot share overnight (UTC) was about 98%.";

  return { deck, keyFindings, results, modelText, sensitivityText, streamText };
};
