#!/usr/bin/env bash
# Stops the demo processes. MongoDB and Kafka are stopped too, pass --keep-db to leave MongoDB running.
pkill -f stream/producer.py 2>/dev/null
pkill -f stream/bot_radar.py 2>/dev/null
pkill -f "streamlit run dashboard/app.py" 2>/dev/null
brew services stop kafka >/dev/null 2>&1
[ "${1:-}" = "--keep-db" ] || brew services stop mongodb-community >/dev/null 2>&1
echo stopped
