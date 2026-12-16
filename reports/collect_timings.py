"""Collects stage timings and sizes from logs/ into reports/timings.json."""
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOGS = ROOT / "logs"


def grab(name, pat, default=None, cast=float):
    f = LOGS / name
    if not f.exists():
        return default
    m = re.findall(pat, f.read_text(errors="ignore"))
    return cast(m[-1]) if m else default


def du_gb(p):
    out = subprocess.run(["du", "-sk", str(p)], capture_output=True, text=True).stdout.split()
    return int(out[0]) / 1024 / 1024 if out else 0.0


T = {}
T["lake_trades_s"] = grab("2_lake.log", r"trades lake written in (\d+)s")
T["lake_wallets_s"] = grab("2_lake.log", r"no collisions\) in (\d+)s") or grab("2_lake.log", r"\) in (\d+)s")
T["lake_s"] = grab("2_lake.log", r"real\s+([\d.]+)") or (T["lake_trades_s"] or 0) + (T["lake_wallets_s"] or 0)
T["lake_gb"] = du_gb(ROOT / "data" / "lake" / "trades")
T["lake_months"] = len(list((ROOT / "data" / "lake" / "trades").glob("month=*")))
T["lake_tasks"] = "191"
T["features_s"] = grab("3_features.log", r"done in (\d+)s")
T["feature_parts"] = {k: float(v) for k, v in re.findall(r"^\s+(activity|blocks|clock|gaps|two_sided)\s+(\d+)s",
                                                             (LOGS / "3_features.log").read_text(errors="ignore") if (LOGS / "3_features.log").exists() else "", re.M)}
T["classify_s"] = grab("4_classify.log", r"real\s+([\d.]+)")
T["performance_s"] = grab("5_performance.log", r"done in (\d+)s")
T["performance_parts"] = {k.strip(): float(v) for k, v in re.findall(r"^\s{2}([a-z ]+?)\s+(\d+)s$",
                                                                     (LOGS / "5_performance.log").read_text(errors="ignore") if (LOGS / "5_performance.log").exists() else "", re.M)}
T["serve_s"] = grab("7_serve.log", r"real\s+([\d.]+)")
T["mongo"] = {k: int(v.replace(",", "")) for k, v in re.findall(r"^\s+(\w+)\s+([\d,]+) docs",
                                                                (LOGS / "7_serve.log").read_text(errors="ignore") if (LOGS / "7_serve.log").exists() else "", re.M)}
# pandas memory for the 12 lake columns as numpy dtypes (wallets already as int64 ids):
# ts, block, market_id, maker_id, taker_id, price, usd, tokens = 8 bytes; log_index 4; maker_buy, tok, month(category) 1
rows = 1_422_998_687
T["pandas_bytes_per_row"] = 8 * 8 + 4 + 3
T["pandas_gb_estimate"] = rows * T["pandas_bytes_per_row"] / 1e9
(ROOT / "reports" / "timings.json").write_text(json.dumps(T, indent=2))
print(json.dumps(T, indent=2))
