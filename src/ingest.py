"""Stage 1: download the Polymarket trades + markets tables and check them.

Usage:
    python src/ingest.py                 # hf download (Xet), then verify
    python src/ingest.py --ranges 8      # parallel HTTP range download, resumes a partial file
    python src/ingest.py --verify        # only verify files already on disk

The dataset is SII-WANGZJ/Polymarket_data on Hugging Face (release 2026-12-14).
We need two of its five tables: trades.parquet (51.2 GB, 1.42B rows) and
markets.parquet (0.8 GB, 6.4M rows).

Checks, cheapest first:
  1. file size and Parquet footer row count against manifest.json
  2. SHA-256 of the whole file against the hash Hugging Face publishes for it
     (the X-Linked-Etag header). This takes ~90 s for 51 GB and is the only
     check that catches a corrupted byte in the middle of the file.

Why --ranges exists: in our run the Xet downloader stalled at 47.5 of 51.2 GB
(throughput fell from ~10 MB/s to ~0.5 MB/s). We kept the contiguous prefix,
cut 64 MB off the end in case the last chunk was half written, fetched the
rest as 8 parallel HTTP range requests (~19 MB/s total), concatenated, and
confirmed the SHA-256 matched.
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pyarrow.parquet as pq

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import DATA, MARKETS_RAW, RAW, TRADES_RAW  # noqa: E402

REPO = "SII-WANGZJ/Polymarket_data"
RELEASE = "2026-12-14"
URL = f"https://huggingface.co/datasets/{REPO}/resolve/main/{RELEASE}/"


def hf_download():
    from huggingface_hub import hf_hub_download

    for f in ["manifest.json", "markets.parquet", "trades.parquet"]:
        print(f"downloading {f} ...", flush=True)
        hf_hub_download(REPO, f"{RELEASE}/{f}", repo_type="dataset", local_dir=DATA / "raw")


def expected(name):
    """Size and sha256 that the Hub reports for a file."""
    from huggingface_hub import get_hf_file_metadata, hf_hub_url

    meta = get_hf_file_metadata(hf_hub_url(REPO, f"{RELEASE}/{name}", repo_type="dataset"))
    return meta.size, meta.etag.strip('"')


def range_download(name, n_parts=8, safety=64 << 20):
    """Resume `name` with parallel HTTP range requests."""
    dest = RAW / name
    dest.parent.mkdir(parents=True, exist_ok=True)
    size, _ = expected(name)
    have = dest.stat().st_size if dest.exists() else 0
    start = max(0, (have // (1 << 20)) * (1 << 20) - safety)
    if dest.exists():
        os.truncate(dest, start)
    remaining = size - start
    chunk = -(-remaining // n_parts)
    parts = []
    for i in range(n_parts):
        a = start + i * chunk
        b = min(a + chunk - 1, size - 1)
        if a <= b:
            parts.append((i, a, b, dest.with_suffix(f".part{i}")))
    print(f"{name}: have {have:,} bytes, fetching {remaining:,} bytes in {len(parts)} ranges")

    def fetch(p):
        i, a, b, out = p
        subprocess.run(["curl", "-sL", "--retry", "20", "--retry-delay", "2", "-r", f"{a}-{b}",
                        "-o", str(out), URL + name], check=True)
        assert out.stat().st_size == b - a + 1, f"range {i} is short"
        return i

    with ThreadPoolExecutor(n_parts) as ex:
        for i in ex.map(fetch, parts):
            print(f"  range {i} done", flush=True)
    with open(dest, "ab") as fh:
        for _, _, _, out in parts:
            with open(out, "rb") as src:
                while blk := src.read(64 << 20):
                    fh.write(blk)
            out.unlink()


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while blk := fh.read(64 << 20):
            h.update(blk)
    return h.hexdigest()


def verify(full_hash=False):
    manifest = json.loads((RAW / "manifest.json").read_text()) if (RAW / "manifest.json").exists() \
        else json.loads((DATA / "raw" / "manifest.json").read_text())
    ok = True
    tr = manifest["tables"]["trades"]
    meta = pq.ParquetFile(TRADES_RAW).metadata
    size = TRADES_RAW.stat().st_size
    print(f"trades.parquet  rows={meta.num_rows:,}  row_groups={meta.num_row_groups}  bytes={size:,}")
    if meta.num_rows != tr["rows"] or size != tr["bytes"]:
        print(f"  MISMATCH: manifest says rows={tr['rows']:,} bytes={tr['bytes']:,}")
        ok = False
    if full_hash:
        _, want = expected("trades.parquet")
        got = sha256(TRADES_RAW)
        print(f"  sha256 {got[:16]}... {'matches' if got == want else 'DOES NOT MATCH'} the Hub")
        ok &= got == want
    mk = pq.ParquetFile(MARKETS_RAW).metadata
    print(f"markets.parquet rows={mk.num_rows:,}")
    print("verify:", "OK" if ok else "FAILED")
    return ok


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--verify", action="store_true", help="only verify")
    ap.add_argument("--ranges", type=int, default=0, help="resume trades.parquet with N parallel ranges")
    ap.add_argument("--sha", action="store_true", help="also check the full-file SHA-256")
    a = ap.parse_args()
    if a.ranges:
        range_download("trades.parquet", a.ranges)
    elif not a.verify:
        hf_download()
    sys.exit(0 if verify(a.sha or bool(a.ranges)) else 1)
