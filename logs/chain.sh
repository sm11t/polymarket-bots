#!/usr/bin/env bash
cd ~/work/polymarket-bots
while pgrep -f "src/lake.py|src/markets.py" >/dev/null; do sleep 20; done
run() { echo "== $1 $(date)"; /usr/bin/time -p .venv/bin/python "${@:2}" > "logs/$1.log" 2>&1 || { echo "FAILED $1"; exit 1; }; rm -rf data/spark-tmp/*; }
[ -f data/processed/wallet_features/_SUCCESS ] || run 3_features src/features.py
run 4_classify src/classify.py
run 5_performance src/performance.py
run 6_figures src/figures.py
run 7_serve src/serve.py
echo "== all done $(date)"
