// Speaker notes, one entry per slide key. Plain spoken English, roughly what to say.
// Result-dependent notes are filled in by notes_results.js.
module.exports = (H) => {
  const { S, T, pct, num, money, cents, mins } = H;
  const base = {
    title:
      "Hi, I'm Asmit. My project is called Bots vs. Humans. Polymarket is a prediction market, and its prices get quoted as forecasts. " +
      "I wanted to know how much of that trading is actually done by software, and whether the software makes or loses money against people. " +
      "I used the full on-chain history: 1.42 billion fills, 51 GB of Parquet. " +
      "Short version up front: about " + pct(S.volume_share_by_class.bot, 0) + " of all volume is bots.",
    overview:
      "Here's the plan. Three questions: who trades, who wins, and does it matter for how accurate the prices are. " +
      "The pipeline runs left to right. I download the data, Spark turns it into a data lake partitioned by month, then builds a behaviour profile for every wallet. " +
      "A Spark MLlib classifier labels wallets bot or human. A performance stage works out profit and money flows. " +
      "Then everything goes into MongoDB, there's a Streamlit dashboard on top, and a small Kafka plus Spark Streaming part that scores trades live.",
    repo:
      "This is the repo. Every stage is one Python file under src, and run_pipeline.sh runs them in order. " +
      "The heavy ones are lake, features, classify and performance; those are all Spark. " +
      "stream has the Kafka producer and the streaming job, and dashboard is the Streamlit app. The data folder isn't in git.",
    dataset:
      "The data is a public Hugging Face dataset of every Polymarket fill on Polygon. One row is one matched fill: a maker wallet, a taker wallet, a price, a size, which outcome token. " +
      "I only needed two of the five tables, trades and markets, about 52 GB. " +
      "Markets gives me the outcome, so I know which side won each trade. There are about " + (S.wallets_total / 1e6).toFixed(1) + " million distinct wallets.",
    growth:
      "This is why the data is big now. Polymarket barely traded in 2023. In March 2026 it did over 200 million fills in one month. " +
      "Most of 2026 is short crypto Up-or-Down markets and live sports, which settle in minutes. That's exactly where you'd expect bots.",
    bigdata:
      "Why Spark and not pandas. Each fill has two wallets, so the wallet-level view is 2.85 billion rows. " +
      "Just holding the columns I need in pandas would be around " + Math.round(T.pandas_gb_estimate) + " GB, and I have 16. " +
      "And the work is group-bys and sorts per wallet, which is what Spark is built for: it shuffles by wallet and spills to disk instead of crashing. " +
      "I also did two things to make it fit: month partitions, and replacing the 42-character wallet addresses with 64-bit hashes, which makes every shuffle about four times smaller. " +
      "The same code runs on a cluster by changing one setting.",
    ingest:
      "Stage one, getting the data. The Hugging Face downloader did about 10 MB a second, then stalled at 47 and a half GB out of 51. " +
      "Instead of starting over I kept what I had, cut off the last 64 MB in case it was half written, and fetched the rest as eight parallel range requests. " +
      "Then I checked it: row count against the manifest, and the SHA-256 of the whole 51 GB against the hash Hugging Face publishes. It matched. " +
      "That resume logic is now part of ingest.py.",
    lake:
      "Stage two, the lake. Spark reads the raw file once. It casts the unsigned 64-bit columns, which Spark reads as decimals, to longs. " +
      "It hashes the wallets with xxhash64, and checks there are no collisions. And it writes zstd Parquet partitioned by month. " +
      "On the laptop that took " + mins(T.lake_s) + ". The settings that mattered are on the left: UTC time zone, otherwise all the hour-of-day features shift, and enough shuffle partitions to spill cleanly.",
    features:
      "Stage three, features. Every fill becomes two rows, one per wallet, each with its own buy or sell. Then four passes over the data. " +
      "Activity is the basics. Block bursts: how many fills a wallet gets into one two-second block. A person can't do ten. " +
      "Clock profile: which hours of the day a wallet trades. People sleep, bots don't. " +
      "Gaps is the time between a wallet's actions. That needs every wallet's fills in time order, so Spark sorts all 2.85 billion rows by wallet and time and a small Python function walks through them once. My first version used a window function and it got stuck for almost an hour on the biggest wallet, which has 21 million fills. " +
      "And two-sided: does it buy and sell in the same market, which is what market makers do. " +
      "That gives one row per wallet, 40 columns. The whole stage took " + mins(T.features_s) + ".",
    labels:
      "Nobody publishes a list of bots, so I can't do normal supervised learning. Instead I label only the extremes. " +
      "A bot seed has at least a thousand fills, and on most of its busy days it trades in 20 or more of the 24 hours, with about a minute between actions. " +
      "A human seed is never active in more than 14 hours of any day, so it sleeps, and waits at least five minutes between trades. " +
      "My first version counted hours over a wallet's whole life and used fills per block, and it called three quarters of all volume bots. That was wrong: anyone who trades for a year eventually covers all 24 hours, and one big market order can hit ten resting orders in a single block. So the rules work per day now. " +
      "That gives " + num(S.classifier.seed_bot) + " bot seeds and " + num(S.classifier.seed_human) + " human seeds. Everyone in between gets a score from the model.",
    classifier:
      "My first model scored perfectly, and that was the problem: it just learned my rules back. So I trained two GBT models with cross-validation. " +
      "Model A sees everything and mostly copies the rules. Model B is not allowed to see anything about hours, days or gaps. It only sees things like trade size, maker share, prices, fills per block, and quoting both sides. " +
      "It still gets an AUC of " + S.classifier.B_behaviour_only.test_auc.toFixed(3) + ". So bots really are different in ways I never wrote a rule for. That's the model I use to score everyone. " +
      "At the bottom: if I move the cut-off from 0.5 to 0.95, the count of bots changes, which is why I report the uncertain group separately.",
  };
  return Object.assign(base, require("./notes_results")(H));
};
