#!/usr/bin/env bash
# Runs the whole batch pipeline in order. Each stage can also be run alone.
# Needs Java 17 (JAVA_HOME) and, for the last stage, MongoDB on localhost.
set -euo pipefail
cd "$(dirname "$0")"
PY=${PY:-.venv/bin/python}
mkdir -p logs
run() { echo "== $1"; /usr/bin/time -p $PY "${@:2}" 2>&1 | tee "logs/$1.log" | grep -vE "WARN|log4j|setLogLevel"; }
run 1_ingest       src/ingest.py --verify
run 2_lake         src/lake.py
run 2b_markets     src/markets.py
run 3_features     src/features.py
run 4_classify     src/classify.py
run 5_performance  src/performance.py
run 6_figures      src/figures.py
run 7_serve        src/serve.py
