"""Builds the four notebooks from cell lists (so they stay in sync with the
pipeline), then `jupyter nbconvert --execute` runs them in place."""
import nbformat as nbf
from pathlib import Path

HERE = Path(__file__).parent
SETUP = """import sys, json, duckdb, pandas as pd, numpy as np, matplotlib.pyplot as plt
from pathlib import Path
ROOT = Path.cwd().parent if Path.cwd().name == 'notebooks' else Path.cwd()
sys.path.insert(0, str(ROOT / 'src'))
RAW = ROOT / 'data/raw/2026-12-14'; P = ROOT / 'data/processed'; R = P / 'results'
pd.set_option('display.width', 160); pd.set_option('display.max_columns', 40)
con = duckdb.connect()"""

NB = {
"01_explore_raw.ipynb": [
("md", "# 01 · Exploring the raw trades table\nDuckDB reads the 51 GB Parquet file lazily, so these queries only touch the columns and row groups they need. This is for looking around; the pipeline itself runs in Spark."),
("code", SETUP),
("code", "import pyarrow.parquet as pq\nmeta = pq.ParquetFile(RAW/'trades.parquet').metadata\nprint(f'{meta.num_rows:,} rows, {meta.num_row_groups} row groups, {meta.num_columns} columns')\nprint(pq.ParquetFile(RAW/'trades.parquet').schema_arrow)"),
("code", "man = json.loads((ROOT/'data/raw/manifest.json').read_text())\nm = pd.Series(man['tables']['trades']['monthly_rows'])\nax = (m/1e6).plot.bar(figsize=(11,3), color='#2F4B7C', title='Fills per month (millions)')\nax.set_xticks(range(0,len(m),3)); ax.set_xticklabels(m.index[::3], rotation=45); plt.show()\nprint('busiest month:', m.idxmax(), f'{m.max():,}')"),
("code", "con.sql(f\"select * from read_parquet('{RAW}/trades.parquet') limit 5\").df().T"),
("code", "# one day in full: how concentrated is activity among wallets?\nday = con.sql(f\"\"\"\nwith t as (select * from read_parquet('{RAW}/trades.parquet') where timestamp >= epoch(TIMESTAMP '2026-12-01') and timestamp < epoch(TIMESTAMP '2026-12-02')),\ns as (select maker w, usd_amount u from t union all select taker, usd_amount from t)\nselect w, count(*) fills, sum(u) usd from s group by w\"\"\").df()\nday = day.sort_values('fills', ascending=False)\nday['cum_fills'] = day.fills.cumsum()/day.fills.sum()\nprint(f'{len(day):,} wallets traded on 2026-12-01')\nfor k in [10, 100, 1000]: print(f'top {k:>5} wallets = {day.cum_fills.iloc[k-1]:.1%} of fills')"),
("code", "mk = con.sql(f\"select question, volume, closed, outcome_prices from read_parquet('{RAW}/markets.parquet') order by volume desc limit 10\").df(); mk"),
],
"02_features_and_labels.ipynb": [
("md", "# 02 · Wallet features and seed labels\nOutput of `src/features.py` (one row per wallet) and the rule-based seeds used to train the classifier."),
("code", SETUP),
("code", "f = pd.read_parquet(P/'wallet_features')\nprint(f'{len(f):,} wallets, {f.shape[1]} columns')\nf.describe(percentiles=[.5,.9,.99]).T"),
("code", "act = f[f.n_fills >= 20]\nfig, ax = plt.subplots(1, 3, figsize=(13, 3))\nact.max_hours_per_day.plot.hist(bins=24, ax=ax[0], title='most UTC hours active in one day (20+ fills)')\nnp.log10(act.gap_median_s.clip(1)).plot.hist(bins=50, ax=ax[1], title='log10 median gap (s)')\nnp.log10(act.max_fills_per_block).plot.hist(bins=30, ax=ax[2], title='log10 max fills in one block'); plt.show()"),
("code", "# same rules as the pipeline, applied with pandas for a quick look\nbot = (f.n_fills>=1000)&(f.busy_days>=3)&(f.allday_share.fillna(0)>=0.5)&(f.gap_median_s<=60)\nhum = (f.n_fills>=20)&(f.span_days>=3)&(f.max_hours_per_day<=14)&(f.gap_median_s>=300)\nprint(f'bot seeds {bot.sum():,}   human seeds {hum.sum():,}   unlabeled active {((f.n_fills>=20)&~bot&~hum).sum():,}')\nprint('volume share of bot seeds:', f[bot].usd_total.sum()/f.usd_total.sum())"),
("code", "cols = ['usd_median','maker_share','two_sided_market_share','both_tokens_market_share','extreme_price_share','markets_per_day','usd_cv','weekend_share']\npd.DataFrame({'bot seeds': f[bot][cols].median(), 'human seeds': f[hum][cols].median()})"),
],
"03_classifier.ipynb": [
("md", "# 03 · Bot classifier (Spark MLlib GBT)\nMetrics written by `src/classify.py`, and the scored wallets."),
("code", SETUP),
("code", "m = json.loads((R/'classifier_metrics.json').read_text())\npd.DataFrame({k: {kk: m[k][kk] for kk in ['test_auc','test_pr_auc','test_accuracy','max_depth','step_size','n_features']} for k in ['A_all_features','B_behaviour_only']})"),
("code", "imp = pd.DataFrame(m['B_behaviour_only']['importances'], columns=['feature','importance']).set_index('feature')\nimp.importance.sort_values().plot.barh(figsize=(6,4), title='Model B feature importance'); plt.show()"),
("code", "s = pd.read_parquet(P/'wallet_scores')\nprint(s.cls.value_counts())\ns[s.p_bot.notna()].p_bot.plot.hist(bins=50, figsize=(7,3), title='p(bot), wallets with 20+ fills'); plt.show()"),
("code", "pd.DataFrame(m['cutoff_sensitivity']).assign(bot_usd_bn=lambda d: d.bot_usd/1e9)"),
("code", "# seeds vs model: how often does model B disagree with the rule that labelled a wallet?\nseeds = s[s.seed.notna()]\npd.crosstab(seeds.seed.map({1.0:'bot seed',0.0:'human seed'}), seeds.cls)"),
],
"04_results.ipynb": [
("md", "# 04 · Results: who trades, who wins\nAll tables come from `src/performance.py`."),
("code", SETUP),
("code", "sh = pd.read_parquet(R/'monthly_share')\nm = sh.groupby(['month','cls']).usd.sum().unstack().fillna(0)\n(m.div(m.sum(1), axis=0).loc['2024-01':]).plot.area(figsize=(11,3.5), title='share of volume by class'); plt.show()"),
("code", "p = pd.read_parquet(R/'perf_by_class'); p.assign(ret=p.pnl/p.usd).sort_values(['cls','role'])"),
("code", "c = pd.read_parquet(R/'perf_by_class_category'); c.assign(ret=c.pnl/c.usd).pivot(index='category', columns='cls', values='ret').round(4)"),
("code", "fl = pd.read_parquet(R/'flows'); (fl.groupby(['maker_cls','taker_cls']).maker_pnl.sum().unstack()/1e6).round(1)"),
("code", "a = pd.read_parquet(R/'market_accuracy'); a = a[(a.m_trades>=100)&a.bot_share.notna()]\na['q'] = pd.qcut(a.bot_share, 5, labels=['Q1','Q2','Q3','Q4','Q5'])\na.groupby('q', observed=True)[['bot_share','brier_mid','brier_last']].mean()"),
("code", "w = pd.read_parquet(R/'wash_summary').sort_values('month'); w.assign(share=w.wash_usd/w.usd).tail(12)"),
],
}

for name, cells in NB.items():
    nb = nbf.v4.new_notebook()
    nb.cells = [nbf.v4.new_markdown_cell(src) if t == "md" else nbf.v4.new_code_cell(src) for t, src in cells]
    nb.metadata["kernelspec"] = {"name": "python3", "display_name": "Python 3", "language": "python"}
    nbf.write(nb, HERE / name)
    print("wrote", name)
