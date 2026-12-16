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
    bullet("**Most trading is bots, and the share is rising.** " + num(wb.bot) + " wallets (" + pct(wb.bot / S.wallets_total, 1) + " of " + num(S.wallets_total) +
      ") are classified as bots, and they account for " + pct(S.volume_share_by_class.bot) + " of all volume and " + pct(S.bot_fill_share_total, 0) + " of all fills. Their share of volume rose from " +
      pct(y["2023"], 0) + " in 2023 to " + pct(y["2026"], 0) + " in 2026, peaking at " + pct(S.bot_share_peak_month[1], 0) + " in " + S.bot_share_peak_month[0] + "."),
    bullet("**Bots make money and people lose it.** On resolved markets, bots earned " + c(r.bot) + " per dollar traded (" + money(S.pnl_usd.bot) + " in total). Humans lost " +
      c(r.human).replace("−", "") + " per dollar (" + money(S.pnl_usd.human) + ") and casual wallets with fewer than 20 fills lost " + c(r.casual).replace("−", "") + " (" + money(S.pnl_usd.casual) + ")."),
    bullet("**The main transfer is from human takers to bot makers.** Bots that post orders won " + money(f["bot->human"]) + " from humans who traded into them. In total, " +
      money(S.net_transfer_humans_casual_to_bots) + " moved from humans and casual traders to bots."),
    bullet("**The bot edge is shrinking.** Bots made " + c(bq["2024Q3"], 1) + " per dollar in Q3 2024 and between " + c(bq["2026Q2"], 2) + " and " + c(bq["2026Q1"], 2) + " per quarter in 2026, as more bots compete for the same flow. Bot profit is concentrated: the top 1% of bot wallets earned " + pct(S.top1pct_share_of_profits.bot, 0) + " of it."),
    bullet("**Bot-heavy markets are not worse forecasters.** Overall, markets with more bot volume have slightly worse mid-life Brier scores (Spearman " + S.corr_botshare_brier_spearman.toFixed(2) +
      "), but that comes from the type of market. Within politics, economy, weather and other markets, the most bot-heavy fifth is the most accurate."),
    bullet("**Wash trading is visible but small after 2024.** Two-wallet round-trip trading is " + pct(S.wash_share_total, 1) + " of volume overall and peaked at " + pct(S.wash_peak[1], 0) + " in " + S.wash_peak[0] + ", the month of the US election."),
  ];

  const modelText = () => "Both models separate the seeds almost perfectly. Model A does so with two features, the share of round-the-clock days and the most hours in one day, which are exactly what the bot rule checks. Model B gets a test AUC of " +
    B.test_auc.toFixed(4) + " without any of the time features. It relies mostly on how many different markets a wallet trades per day (" + pct(B.top_features[0][1], 0) +
    " of importance), then maker share, fills per block and two-sided quoting. A human seed trades about 1.4 markets a day; a bot seed trades over a hundred. Model A and Model B agree on " +
    pct(S.classifier.model_A_B_agreement, 1) + " of active wallets at a 0.5 cut-off.";

  const sensitivityText = () => "The cut-off changes how many small wallets count as bots much more than it changes volume: from p ≥ 0.5 to p ≥ 0.95 the number of bot wallets falls by " +
    pct(1 - sens[4].bot_wallets / sens[0].bot_wallets, 0) + ", but bot volume share only moves from " + pct(sens[0].bot_usd / tot2, 0) + " to " + pct(sens[4].bot_usd / tot2, 0) +
    ". The large wallets are confidently bots at any threshold. One more check: " + num(S.bots_sleepy.wallets) + " wallets classed as bots (" + pct(S.bots_sleepy.share_wallets, 0) +
    ") are never active in more than 14 hours of a day. Model B calls them bots because they trade dozens of markets a day; they may be bots that run in sessions or very active people. They hold " +
    pct(S.bots_sleepy.share_bot_usd, 1) + " of bot volume, so they barely move any volume-weighted result.";

  const results = (add) => {
    const cats = Object.keys(S.volume_by_category);
    const cap = (k) => k[0].toUpperCase() + k.slice(1);
    add(h1("7. Results"),
      h2("7.1 Who Trades"),
      img(FIG("fig_share_over_time.png"), 6.5, { title: "Volume share by class" }),
      caption("Figure 5 – Share of monthly volume by wallet class (wash trades removed)"),
      p("Bots were already about a third of Polymarket volume in 2022–23, when the exchange was small. Their share rose through 2024 (with a spike to " + pct(Math.max(...S.share_series.bot.slice(0, 6)), 0) +
        " in spring 2024), dipped during the US election in late 2024, when a wave of new people arrived, and has climbed steadily since: " + pct(y["2025"], 0) + " in 2025, " + pct(y["2026"], 0) + " in 2026 and " +
        pct(S.bot_share_last_month, 0) + " in " + lastM + ". By number of fills bots are even more dominant (" + pct(S.bot_fill_share_last_month, 0) + " in " + lastM + "), because they trade in smaller pieces."),
      table([["Class", "Wallets", "Share of wallets", "Fills", "Share of volume"],
        ...["bot", "uncertain", "human", "casual"].map((k) => [({ bot: "Bots", uncertain: "Uncertain", human: "Humans", casual: "Casual (<20 fills)" })[k], num(wb[k]),
          pct(wb[k] / S.wallets_total, 1), num(S.fills_by_class[k]), pct(S.volume_share_by_class[k], 1)])], [2400, 1700, 1800, 2000, 1820], { boldFirst: true }),
      caption("Table 11 – Wallets, fills and volume by class (all time)"),
      p("The picture is a small number of very active machines and a very large number of people. Bots are under 4% of wallets but make almost four in five fills. The median bot made " + num(S.median_profile.bot.n_fills) +
        " fills across " + S.median_profile.bot.markets_per_day.toFixed(0) + " markets a day; the median human made " + num(S.median_profile.human.n_fills) + " fills and trades about two markets a day."),
      h2("7.2 Who Wins"),
      img(FIG("fig_return_by_class.png"), 5.6, { title: "Return per dollar" }),
      caption("Figure 6 – Profit per dollar traded on resolved markets, by class and role"),
      table([["Class", "Resolved volume", "P&L", "Per $ overall", "Per $ as maker", "Per $ as taker", "Wallets in profit*"],
        ...["bot", "uncertain", "human", "casual"].map((k) => [({ bot: "Bots", uncertain: "Uncertain", human: "Humans", casual: "Casual" })[k], money(S.resolved_usd[k]), money(S.pnl_usd[k]),
          c(r[k]), c(rr[k].maker), c(rr[k].taker), pct(S.share_wallets_profitable[k], 0)])], [1300, 1500, 1350, 1300, 1400, 1400, 1470], { boldFirst: true, size: 17 }),
      caption("Table 12 – Markout-to-resolution P&L by class (*wallets with ≥ $100 of resolved volume)"),
      p("Bots made money as makers (" + c(rr.bot.maker) + " per dollar) and even more as takers (" + c(rr.bot.taker) + "). Humans lost about one cent per dollar either way. These are small numbers per trade, which is how a market with tight prices should look, but they add up: " +
        money(S.pnl_usd.bot) + " for bots and " + money(S.pnl_usd.human) + " for humans. Casual wallets, people who made a handful of bets, did worst: " + c(rr.casual.taker) + " per dollar when they took liquidity. Note the small positive number for casual makers: a few small limit orders that happened to be on the right side."),
      p("Profit inside each group is very uneven. Only " + pct(S.share_wallets_profitable.bot, 0) + " of bot wallets with at least $100 of resolved trading made money, fewer than the " + pct(S.share_wallets_profitable.human, 0) +
        " of humans. Many bots lose; the top 1% of bots earned " + pct(S.top1pct_share_of_profits.bot, 0) + " of all bot profits, and " + Math.round(S.top100_pnl_share_bot * 100) + " of the 100 most profitable wallets are bots. \"Bots win\" really means a small number of very good bots win."),
      img(FIG("fig_return_by_quarter.png"), 5.8, { title: "Return by quarter" }),
      caption("Figure 7 – Return per dollar by quarter"),
      p("The bot edge has been shrinking. Bots made " + c(bq["2024Q3"]) + " per dollar in Q3 2024 and around one cent through 2025, but between " + c(bq["2026Q2"]) + " and " + c(bq["2026Q1"]) +
        " per quarter in 2026. As more automated traders compete for the same order flow, spreads tighten and each bot keeps less. Humans have lost money in every quarter since mid-2024."),
      h2("7.3 By Market Category"),
      img(FIG("fig_return_by_category.png"), 6.2, { title: "Return by category" }),
      caption("Figure 8 – Return per dollar by market category"),
      table([["Category", "Volume", "Bot share", "Bots per $", "Humans per $", "Casual per $"],
        ...cats.map((k) => [cap(k), money(S.volume_by_category[k]), pct(bc[k], 0), c(rc.bot[k]), c(rc.human[k]), c(rc.casual[k])])], [1600, 1700, 1500, 1600, 1660, 1660], { boldFirst: true }),
      caption("Table 13 – Volume, bot share and return per dollar by category"),
      p("The ordering bots > humans > casual holds in every category. Bots are most dominant in crypto (" + pct(bc.crypto, 0) + " of volume) and sports (" + pct(bc.sports, 0) +
        "): mostly 5- and 15-minute \"Up or Down\" markets and in-play match markets, where speed matters and a person reacting to a price feed or a game is always a few seconds behind. Politics and \"other\" markets, which move on slower news, have the lowest bot share and the smallest human losses. Casual bettors lose most in sports (" + c(rc.casual.sports) + " per dollar)."),
      h2("7.4 Who Pays Whom"),
      img(FIG("fig_flows.png"), 4.6, { title: "Money flows" }),
      caption("Figure 9 – Money won by the maker (row) from the taker (column) on resolved markets"),
      p("Every resolved fill is zero-sum between its two wallets, so the flow matrix shows exactly who paid whom. The largest cell by far is bot makers against human takers: " + money(f["bot->human"]) +
        ". Bots post prices, people trade into them, and the people turn out to be on the wrong side slightly more often than the price implied. When the roles are reversed, bots still win: human makers lost " +
        money(-f["human->bot"]) + " to bot takers, which is what you would expect if bots pick off resting human orders when news moves the price. Bots also compete with each other: bot takers won " +
        money(-f["bot->bot"]) + " from bot makers. Netting all cells, " + money(S.net_transfer_humans_casual_to_bots) + " moved from humans and casual traders to bots."),
      h2("7.5 Are Bot-Heavy Markets Better Forecasters?"),
      img(FIG("fig_accuracy.png"), 6.4, { title: "Accuracy by bot share" }),
      caption("Figure 10 – Brier score at the midpoint of each market's trading life, by bot-share quintile"),
      table([["Quintile", "Avg bot share", "Markets", "Brier at midpoint", "Brier at last trade"],
        ...qk.map((k) => [k, pct(q[k].bot, 0), num(q[k].n), q[k].brier.toFixed(3), q[k].brier_last.toFixed(4)])], [2400, 1800, 1700, 1900, 1920], { boldFirst: true }),
      caption("Table 14 – Accuracy by bot-share quintile (" + num(S.accuracy_markets) + " resolved markets with ≥ 100 trades)"),
      p("Taken at face value, markets with more bot trading are less accurate halfway through their life (Spearman " + S.corr_botshare_brier_spearman.toFixed(2) +
        "). But the right panel of Figure 10 shows this is a mix effect. The bot-heavy quintiles are full of crypto and sports markets, which are close to coin flips at their midpoint (a Brier score near 0.25) whoever trades them. Within each category the picture reverses or flattens: in politics the Brier score falls from " +
        acat.politics[0].toFixed(3) + " in the least bot-heavy fifth to " + acat.politics[4].toFixed(3) + " in the most bot-heavy, in economy from " + acat.economy[0].toFixed(3) + " to " + acat.economy[4].toFixed(3) +
        ", in weather from " + acat.weather[0].toFixed(3) + " to " + acat.weather[4].toFixed(3) + ". In crypto and sports it barely changes. At the last trade before resolution every quintile is near-perfect (Brier ≈ 0.001), so this is about how quickly prices become right, not whether they do."),
      p("This is a correlation, not proof that bots make prices better: bots may simply choose markets that are easier to price. But it rules out the worry that bot-dominated markets are noise."),
      h2("7.6 Wash Trading"),
      img(FIG("fig_wash.png"), 6.0, { title: "Wash share" }),
      caption("Figure 11 – Share of volume flagged as two-wallet round-trip trading"),
      p("The filter flagged " + num(S.wash_trades_total) + " trades, " + pct(S.wash_share_total, 1) + " of volume. It peaked at " + pct(S.wash_peak[1], 0) + " in " + S.wash_peak[0] +
        ", the month of the US presidential election, when activity numbers were being watched most closely, and since 2025 has mostly stayed between 1% and 5%, apart from 9% in October 2025. The Columbia study found far more (about a quarter of volume) with a method that also catches rings of wallets; ours is a lower bound, and the results above exclude what it found."),
      spacer());

    add(h1("8. What This Means"),
      h3("For people trading on Polymarket"),
      p("The average person loses about a cent per dollar, and a casual bettor about " + c(r.casual).replace("−", "") + ". Most of that is paid to bots that post the prices people trade into. Humans lose about the same whether they post limit orders (" + c(rr.human.maker) + " per dollar) or take liquidity (" + c(rr.human.taker) + "): when they post, bots pick off their stale orders; when they take, they trade into bot prices. Losses are largest in fast crypto and sports markets, where bots react first, and smallest in politics and \"other\" markets."),
      h3("For Polymarket as a business"),
      p("Two thirds of volume now comes from about " + num(wb.bot) + " automated wallets, and a small fraction of those earn most of the profit. That liquidity is what keeps spreads tight, but the profit it takes comes from ordinary users. If human users keep losing a cent per dollar, the exchange depends on a steady supply of new people. The shrinking bot margin also means liquidity providers are getting less for the same work, which is the trade-off maker rewards are meant to manage."),
      h3("For people reading the prices as forecasts"),
      p("Bot-dominated markets are not less accurate than human-dominated ones of the same type, and in politics and economy markets they are more accurate. Reading a Polymarket price as a probability is reasonable; just remember the number is mostly set by software reacting to other information sources, not by a poll of people."),
      spacer());
  };

  const streamText = () => "In the test run the producer replayed 400,000 fills from 12 December 2026 at 240× speed. The streaming job produced 383 one-minute windows and 177 emerging-bot alerts. Bot share in those overnight (UTC) windows was around 98%, consistent with the batch result that almost all overnight trading is automated. Figure 14 shows the radar in the dashboard.";

  return { deck, keyFindings, results, modelText, sensitivityText, streamText };
};
