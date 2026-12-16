// Speaker notes for the results and closing slides.
module.exports = (H) => {
  const { S, pct, num, money, cents } = H;
  const y = S.bot_share_by_year, r = S.return_per_usd, rr = S.return_by_role, f = S.flows_maker_pnl;
  const q = S.accuracy_quintiles, qk = Object.keys(q), a = S.accuracy_by_category, bq = S.return_by_quarter.bot;
  const c = (x, d = 1) => (Math.abs(x * 100)).toFixed(d) + " cents";
  return {
    who_trades:
      "First question: who trades. Orange is bots. In 2022 and 2023 bots were about a third of volume. " +
      "Then it climbs: " + pct(y["2024"], 0) + " in 2024, " + pct(y["2025"], 0) + " in 2025, and " + pct(y["2026"], 0) + " this year. In the latest month it's " + pct(S.bot_share_last_month, 0) + ". " +
      "The dip at the end of 2024 is the US election, when a lot of new people showed up. " +
      "And look at the bottom number: bots are only " + pct(S.wallets_by_class.bot / S.wallets_total, 1) + " of wallets. A small number of machines does most of the trading.",
    who_wins:
      "Second question: who wins. I score every fill on a resolved market by what it was worth at the end. " +
      "Bots make about half a cent per dollar traded, and they make it both as makers and as takers. Humans lose about one cent per dollar, both ways. " +
      "Casual wallets, people with fewer than 20 fills, lose the most: five cents per dollar when they take liquidity. " +
      "Half a cent sounds tiny, but on this much volume it's " + money(S.pnl_usd.bot, 0) + " for bots and " + money(S.pnl_usd.human, 0) + " lost by humans. " +
      "One caveat on the right: most bots don't make money. Only about " + pct(S.share_wallets_profitable.bot, 0) + " do, and the top one percent take " + pct(S.top1pct_share_of_profits.bot, 0) + " of the profit.",
    category:
      "Is it just one kind of market? No. Bots are positive in all six categories and humans are negative in all six. " +
      "Bots are thickest in crypto and sports, the 15-minute Up-or-Down markets and live games, where being a few seconds faster matters. " +
      "Casual bettors in sports lose the most, over five cents per dollar.",
    flows:
      "Because every resolved trade is zero-sum between the two wallets, I can see exactly who paid whom. Rows are the maker, the side that posted the order; columns are the taker. " +
      "The big blue cell is the main story: bot makers won " + money(f["bot->human"], 0) + " from humans trading into their prices. " +
      "When humans post the orders, bots still win, about " + money(-f["human->bot"], 0) + ", by picking off stale orders. " +
      "And bots fight each other: fast bot takers beat bot makers by " + money(-f["bot->bot"], 0) + ". Net, about " + money(S.net_transfer_humans_casual_to_bots, 0) + " went from people to bots.",
    accuracy:
      "Third question: does this matter for the forecasts? I take each market's price halfway through its life and score it against the outcome with the Brier score; lower is better. " +
      "At first glance, more bots looks worse: " + q[qk[0]].brier.toFixed(2) + " versus " + q[qk[4]].brier.toFixed(2) + ". " +
      "But that's because bot-heavy markets are mostly 15-minute crypto and live sports, which are basically coin flips halfway through. " +
      "Within politics, economy and weather, the most bot-heavy markets are actually the most accurate. And by the last trade everything is near-perfect. So bot-driven prices are not noise.",
    robust:
      "How could these numbers be wrong? First, wash trading: two wallets trading back and forth. I remove it before computing anything. It's " + pct(S.wash_share_total, 1) + " overall, but " +
      pct(S.wash_peak[1], 0) + " in November 2024. That's a lower bound, since I only catch pairs. " +
      "Second, the cut-off: moving it changes the number of small bot wallets a lot but the volume share only a little, and never the ranking. " +
      "Third, about " + pct(S.bots_sleepy.share_wallets, 0) + " of the wallets I call bots do sleep. They're small though, about " + pct(S.bots_sleepy.share_bot_usd, 0) + " of bot volume. " +
      "And fees and maker rewards aren't in the data; rewards go mostly to bots, so if anything I understate bot profits.",
    live:
      "The serving side. Everything goes into MongoDB with indexes, so the dashboard can look up any of almost two million wallets instantly. " +
      "The live part: a Kafka producer replays a real day of trades, and a Spark Structured Streaming job joins each fill to the wallet classes and computes the bot share every minute. " +
      "It also flags wallets that aren't known bots but suddenly do 30 fills in a minute. That's what an exchange would want on a screen. " +
      "If there's time I can show it live.",
    challenges:
      "A few things that cost me real time. The download stalled at 47 GB, so I resumed it with parallel range requests and checked the hash. " +
      "Spark's time zone shifted every hour feature by five hours until I set it to UTC. " +
      "My first classifier just copied my labelling rules. And the window function for gaps got stuck for almost an hour on one wallet with 21 million fills, so I replaced it with a sort plus a streaming pass, which took 12 minutes.",
    summary:
      "All the numbers on one slide. 1.42 billion fills, 3.3 million wallets. Bots are about two thirds of volume. Bots plus half a cent per dollar, humans minus one cent.",
    conclusion:
      "To wrap up. Polymarket is mostly bots now. They make a small edge per trade, which adds up to hundreds of millions, mostly paid by people who trade into their prices. " +
      "That edge is shrinking as bots compete with each other. And the prices are still good forecasts. " +
      "Next steps would be running this on a cluster with the raw event table so I can include fees, rebuilding real positions instead of fills, and linking wallets that belong to the same operator.",
    thanks: "Thank you. Happy to take questions, or show the dashboard.",
  };
};
