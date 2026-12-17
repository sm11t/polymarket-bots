#!/usr/bin/env bash
# Boots everything for a live demo: MongoDB, Kafka, the streaming bot radar and the dashboard.
# Then run the producer yourself in a visible terminal:
#   .venv/bin/python stream/producer.py --day 2026-12-12 --speed 240 --limit 100000
set -uo pipefail
cd "$(dirname "$0")/.."
export JAVA_HOME=/opt/homebrew/opt/openjdk@17
mkdir -p logs

echo "1/4 MongoDB";  brew services start mongodb-community >/dev/null 2>&1
echo "2/4 Kafka";    brew services start kafka >/dev/null 2>&1
for i in $(seq 1 30); do /opt/homebrew/bin/kafka-topics --bootstrap-server localhost:9092 --list >/dev/null 2>&1 && break; sleep 2; done
/opt/homebrew/bin/kafka-topics --bootstrap-server localhost:9092 --create --if-not-exists \
  --topic polymarket.trades --partitions 4 --replication-factor 1 >/dev/null 2>&1

echo "3/4 bot radar (Spark Structured Streaming)"
pkill -f stream/bot_radar.py 2>/dev/null; sleep 1
rm -rf data/stream-checkpoints
mongosh polybots --quiet --eval 'db.live_radar.drop(); db.live_alerts.drop()' >/dev/null
nohup .venv/bin/python stream/bot_radar.py > logs/radar_demo.log 2>&1 &
for i in $(seq 1 60); do grep -q "bot radar running" logs/radar_demo.log && break; sleep 2; done
grep -q "bot radar running" logs/radar_demo.log && echo "    radar running" || echo "    radar NOT ready, check logs/radar_demo.log"

echo "4/4 dashboard"
pkill -f "streamlit run dashboard/app.py" 2>/dev/null; sleep 1
nohup .venv/bin/streamlit run dashboard/app.py --server.headless true > logs/streamlit_demo.log 2>&1 &
for i in $(seq 1 30); do curl -s http://localhost:8501/_stcore/health 2>/dev/null | grep -q ok && break; sleep 1; done
open http://localhost:8501
echo "ready. now start the producer:"
echo "  .venv/bin/python stream/producer.py --day 2026-12-12 --speed 240 --limit 100000"
