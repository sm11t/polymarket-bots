"""Stage 2b: clean the markets table (outcome + category) for the joins later.

Usage:
    python src/markets.py

* winner: 1 if token1 (usually "Yes") paid out, 2 if token2 did, null if the
  market is still open or settled 50/50. Only markets with closed = 1 and an
  exact ["1","0"] / ["0","1"] payout count as resolved.
* category: rule-based on the event slug + question text. Crypto is checked
  first because "Bitcoin Up or Down" markets also contain words like "win".
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import MARKETS, MARKETS_RAW, spark  # noqa: E402
from pyspark.sql import functions as F  # noqa: E402

CATEGORY_RULES = [
    ("crypto", r"\b(btc|bitcoin|eth|ethereum|sol|solana|xrp|doge|dogecoin|crypto|microstrategy|bnb|hype|"
               r"memecoin|pump\.fun|fdv|airdrop|launch a coin|up or down|megaeth|usdt|tether|coinbase|binance)\b"),
    ("sports", r"\b(nba|wnba|mlb|nfl|nhl|epl|ucl|uel|lal|cfb|cbb|fifwc|atp|wta|ufc|sea|bun|fl1|f1|mls|kbo|ipl|"
               r"uefa|champions league|premier league|super bowl|superbowl|world cup|stanley cup|grand slam|"
               r"la liga|serie a|bundesliga|ligue 1|poker|tennis|golf|pga|boxing|fight|cricket|nascar|olympic|ncaa|lol|cs2|dota2|val|esports|"
               r"vs\.?|fc|o/u|spread|win on)\b"),
    ("economy", r"\b(fed|fomc|interest rates?|bps|cpi|inflation|gdp|recession|unemployment|jobs report|s&p|"
                r"nasdaq|dow|stock|earnings|ipo|treasury|tariffs?|oil|gold|nvidia|tesla|apple)\b"),
    ("politics", r"\b(election|elections|presidential|president|democratic|republican|senate|congress|house|"
                 r"governor|mayor|prime minister|parliament|chancellor|nominee|primary|trump|biden|harris|"
                 r"vance|putin|zelensky|zelenskyy|netanyahu|iran|israel|ukraine|russia|china|ceasefire|war|"
                 r"regime|venezuela|maduro|xi jinping|military|nuclear|cartel|senator|leader of|cabinet|impeach|supreme court|minister|vote|referendum|government shutdown)\b"),
    ("weather", r"\b(temperature|highest temp|hurricane|weather|rain|snow|degrees)\b"),
]


def category_expr(text):
    expr = F.lit("other")
    for name, pattern in reversed(CATEGORY_RULES):
        expr = F.when(text.rlike(pattern), F.lit(name)).otherwise(expr)
    return expr


def build():
    s = spark("markets")
    m = s.read.parquet(str(MARKETS_RAW))
    text = F.lower(F.concat_ws(" ", F.regexp_replace(F.coalesce("event_slug", F.lit("")), "-", " "),
                               F.coalesce("event_title", F.lit("")), F.coalesce("question", F.lit(""))))
    op = F.regexp_replace("outcome_prices", r"[\[\]' ]", "")
    resolved = F.col("closed").cast("int") == 1
    winner = (F.when(resolved & (op == "1,0"), F.lit(1))
              .when(resolved & (op == "0,1"), F.lit(2)))
    out = m.select(
        F.col("id").cast("long").alias("market_id"),
        "question", "slug", "event_id", "event_slug", "event_title",
        F.col("neg_risk").cast("int").alias("neg_risk"),
        F.col("volume").alias("listed_volume"),
        F.col("created_at"), F.col("end_date"),
        winner.cast("tinyint").alias("winner"),
        category_expr(text).alias("category"),
    )
    out.write.mode("overwrite").parquet(str(MARKETS))
    res = s.read.parquet(str(MARKETS))
    print(res.groupBy("category").agg(F.count("*").alias("markets"),
                                      F.round(F.sum("listed_volume") / 1e9, 2).alias("volume_bn"),
                                      F.round(F.avg(F.col("winner").isNotNull().cast("int")), 3).alias("resolved"))
          .orderBy(F.desc("volume_bn")).toPandas().to_string(index=False))


if __name__ == "__main__":
    build()
