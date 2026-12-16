"""Small correctness tests for the pipeline logic, on hand-made data.

    .venv/bin/python -m pytest -q tests/

Each test builds a few rows whose right answer can be worked out by hand.
"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))


@pytest.fixture(scope="session")
def spark():
    from config import spark as make
    s = make("tests", mem="2g", partitions=4)
    yield s


def test_clock_stats_quiet_stretch():
    from features import _clock_stats
    # wallet 1 trades only 09:00-17:00 -> 16 quiet hours (17..24 + 0..8, circular)
    # wallet 2 trades every hour -> 0 quiet hours, entropy log2(24)
    row1 = {"wallet_id": 1, **{f"h{h}": (5 if 9 <= h < 17 else None) for h in range(24)}}
    row2 = {"wallet_id": 2, **{f"h{h}": 3 for h in range(24)}}
    out = next(_clock_stats(iter([pd.DataFrame([row1, row2])])))
    assert list(out.longest_quiet_hours) == [16, 0]
    assert list(out.active_hours) == [8, 24]
    assert out.hour_entropy[1] == pytest.approx(4.585, abs=1e-3)


def test_quiet_stretch_wraps_midnight():
    from features import _clock_stats
    # active only 22:00 and 03:00 -> quiet 04..21 = 18 hours, wrapping is handled
    row = {"wallet_id": 1, **{f"h{h}": (1 if h in (22, 3) else None) for h in range(24)}}
    out = next(_clock_stats(iter([pd.DataFrame([row])])))
    assert out.longest_quiet_hours[0] == 18


def test_categories(spark):
    from markets import category_expr
    from pyspark.sql import functions as F
    df = spark.createDataFrame(pd.DataFrame({"t": [
        "bitcoin up or down - december 12, 3pm et",
        "lakers vs. celtics",
        "will the fed cut interest rates in march?",
        "will trump win the 2028 presidential election?",
        "highest temperature in nyc on dec 12?",
        "will taylor swift announce a new album?",
    ]}))
    got = [r.c for r in df.select(category_expr(F.col("t")).alias("c")).collect()]
    assert got == ["crypto", "sports", "economy", "politics", "weather", "other"]


def test_markout_pnl_is_zero_sum_and_correct(spark):
    """Maker buys 100 YES at 0.30; YES wins -> maker +70, taker -70.
    Maker sells 50 NO at 0.60; NO loses -> maker +30 (kept the premium)."""
    from pyspark.sql import functions as F
    trades = spark.createDataFrame([(1, True, 1, 0.30, 100.0), (1, False, 2, 0.60, 50.0)],
                                   "market_id long, maker_buy boolean, tok int, price double, tokens double")
    markets = spark.createDataFrame([(1, 1)], "market_id long, winner int")
    payout = F.when(F.col("winner") == F.col("tok"), 1.0).otherwise(0.0)
    pnl = (trades.join(markets, "market_id")
           .withColumn("maker_pnl", F.col("tokens") * (payout - F.col("price")) *
                       F.when(F.col("maker_buy"), 1.0).otherwise(-1.0)))
    vals = sorted(r.maker_pnl for r in pnl.collect())
    assert vals == pytest.approx([30.0, 70.0])


def test_wash_pairs_flags_round_trip_only(spark):
    from performance import wash_pairs
    rows = []
    # pair (1,2) in market 7: back and forth 4 times, net zero -> wash
    for i in range(4):
        rows.append((1, 2, 7, i % 2 == 0, 1, 50.0, 100.0))
    # pair (3,4) in market 7: 1 always buys from 3 -> one-directional, not wash
    for i in range(4):
        rows.append((3, 4, 7, True, 1, 50.0, 100.0))
    df = spark.createDataFrame(rows, "maker_id long, taker_id long, market_id long, maker_buy boolean, "
                                     "tok int, usd double, tokens double")
    flagged = {(r.a, r.b) for r in wash_pairs(df).collect()}
    assert flagged == {(1, 2)}


def test_wallet_sides_flip_direction(spark):
    from features import wallet_sides
    df = spark.createDataFrame([(10, 20, True, 100, 5, 1, 0.5, 2.0, 1, "2026-01")],
                               "maker_id long, taker_id long, maker_buy boolean, ts long, block long, "
                               "market_id long, price double, usd double, tok int, month string")
    got = {(r.wallet_id, r.is_maker, r.buy) for r in wallet_sides(df).collect()}
    assert got == {(10, 1, True), (20, 0, False)}


def test_timing_bursts_and_gaps(spark):
    """Fills in blocks 1,1,1,5,9 at t=2,2,2,10,18: 3 fills in one block,
    3 active blocks, gaps of 8 s between blocks."""
    from features import timing
    rows = [(7, 2, 1), (7, 2, 1), (7, 2, 1), (7, 10, 5), (7, 18, 9)]
    df = spark.createDataFrame(rows, "wallet_id long, ts long, block long")
    r = timing(df).collect()[0]
    assert r.max_fills_per_block == 3
    assert r.multi_fill_block_share == pytest.approx(0.6)
    assert r.fills_per_active_block == pytest.approx(5 / 3)
    assert r.gap_median_s == 8 and r.n_actions == 2


def test_timing_state_across_batches():
    """Same wallet split over three Arrow batches, with a block cut in half:
    results must match processing it in one piece."""
    from features import _timing_partition
    ts = np.array([2, 2, 2, 10, 18, 18, 30])
    blk = np.array([1, 1, 1, 5, 9, 9, 15])
    whole = pd.DataFrame({"wallet_id": 7, "ts": ts, "block": blk})
    one = pd.concat(list(_timing_partition(iter([whole]))))
    parts = [whole.iloc[:2], whole.iloc[2:5], whole.iloc[5:]]
    split = pd.concat(list(_timing_partition(iter(parts))))
    pd.testing.assert_frame_equal(one.reset_index(drop=True), split.reset_index(drop=True))
    r = one.iloc[0]
    assert r.max_fills_per_block == 3 and r.n_actions == 3      # gaps 8, 8, 12
    assert r.fills_per_active_block == pytest.approx(7 / 4)
    assert r.multi_fill_block_share == pytest.approx(5 / 7)


def test_daily_round_the_clock(spark):
    """Wallet 1 trades 10 times in each of 24 hours on day 0 (all-day), and 12
    times in one hour on day 1. Wallet 2 trades 3 times: no busy day."""
    from features import daily
    rows = [(1, h * 3600 + k) for h in range(24) for k in range(10)]
    rows += [(1, 86400 + 3600 * 9 + k) for k in range(12)]
    rows += [(2, 100), (2, 200), (2, 300)]
    df = spark.createDataFrame(rows, "wallet_id long, ts long")
    r = {x.wallet_id: x for x in daily(df).collect()}
    assert r[1].max_hours_per_day == 24 and r[1].busy_days == 2
    assert r[1].allday_share == pytest.approx(0.5)
    assert r[2].busy_days == 0 and r[2].allday_share is None
