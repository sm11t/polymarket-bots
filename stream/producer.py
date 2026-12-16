"""Replay a slice of real trades into Kafka as a live feed.

Usage:
    python stream/producer.py --day 2026-12-12 --speed 120

Reads one day of fills from the lake (already sorted by chain order), and
publishes each one as a JSON message to topic `polymarket.trades`, sleeping
so that one second of chain time takes 1/speed seconds. Polymarket does about
1M fills a day now, so even at 120x this is several hundred messages a second.
"""
import argparse
import json
import sys
import time
from pathlib import Path

import duckdb
from kafka import KafkaProducer

ROOT = Path(__file__).resolve().parents[1]
TOPIC = "polymarket.trades"


def main(day, speed, limit, bootstrap):
    con = duckdb.connect()
    month = day[:7]
    q = f"""
        SELECT ts, block, market_id, maker_id, taker_id, price, usd, tokens, maker_buy, tok
        FROM read_parquet('{ROOT}/data/lake/trades/month={month}/*.parquet')
        WHERE ts >= epoch(TIMESTAMP '{day} 00:00:00') AND ts < epoch(TIMESTAMP '{day} 00:00:00') + 86400
        ORDER BY block, log_index
        {f'LIMIT {limit}' if limit else ''}
    """
    rel = con.execute(q)
    prod = KafkaProducer(bootstrap_servers=bootstrap, linger_ms=20, batch_size=256 * 1024,
                         value_serializer=lambda v: json.dumps(v).encode())
    cols = [d[0] for d in rel.description]
    sent, start_wall, start_chain = 0, time.time(), None
    while True:
        rows = rel.fetchmany(5000)
        if not rows:
            break
        for r in rows:
            msg = dict(zip(cols, r))
            if start_chain is None:
                start_chain = msg["ts"]
            # pace: chain seconds elapsed / speed should equal wall seconds elapsed
            lag = (msg["ts"] - start_chain) / speed - (time.time() - start_wall)
            if lag > 0:
                time.sleep(lag)
            msg["event_time"] = msg["ts"]
            prod.send(TOPIC, msg)
            sent += 1
        if sent % 50000 < 5000:
            print(f"sent {sent:,} (chain time {time.strftime('%H:%M', time.gmtime(msg['ts']))} UTC)", flush=True)
    prod.flush()
    print(f"done, {sent:,} messages")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--day", default="2026-12-12")
    ap.add_argument("--speed", type=float, default=120)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--bootstrap", default="localhost:9092")
    a = ap.parse_args()
    sys.exit(main(a.day, a.speed, a.limit, a.bootstrap))
