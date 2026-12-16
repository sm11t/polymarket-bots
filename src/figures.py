"""Stage 6: charts for the report + one JSON file of headline numbers.

Usage:
    python src/figures.py

Reads only the small result tables (pandas is fine here: the biggest is the
per-market table, a few million rows at most) and writes
reports/figures/*.png and reports/summary.json.
"""
import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import RESULTS, ROOT, WALLET_SCORES  # noqa: E402

FIG = ROOT / "reports" / "figures"
COL = {"bot": "#E0901B", "human": "#1A9E8F", "uncertain": "#9AA3B2", "casual": "#4C7BD9"}
ORDER = ["bot", "uncertain", "human", "casual"]
LABEL = {"bot": "Bots", "human": "Humans", "uncertain": "Uncertain", "casual": "Casual (<20 fills)"}

plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.size": 10, "axes.spines.top": False, "axes.spines.right": False,
    "axes.edgecolor": "#555", "axes.labelcolor": "#222", "xtick.color": "#333", "ytick.color": "#333",
    "axes.grid": True, "grid.color": "#e6e6e6", "grid.linewidth": 0.6, "axes.axisbelow": True,
    "figure.dpi": 150, "savefig.bbox": "tight", "axes.titleweight": "bold", "axes.titlesize": 11,
})


def pct(ax, axis="y", dec=0):
    fmt = matplotlib.ticker.PercentFormatter(1.0, decimals=dec)
    (ax.yaxis if axis == "y" else ax.xaxis).set_major_formatter(fmt)


def growth():
    man = json.loads((ROOT / "data" / "raw" / "manifest.json").read_text())
    m = pd.Series(man["tables"]["trades"]["monthly_rows"])
    fig, ax = plt.subplots(figsize=(8, 2.9))
    ax.bar(range(len(m)), m.values / 1e6, color="#2F4B7C", width=0.8)
    ticks = list(range(0, len(m), 4))
    ax.set_xticks(ticks, [m.index[i] for i in ticks], rotation=45, ha="right")
    ax.set_ylabel("fills (millions)")
    ax.set_title("Polymarket fills per month, Nov 2022 - Dec 2026")
    fig.savefig(FIG / "fig_growth.png")
    plt.close(fig)
    return {"peak_month": m.idxmax(), "peak_fills": int(m.max()),
            "share_2026": float(m[m.index >= "2026-01"].sum() / m.sum()),
            "fills_2022_2024": int(m[m.index < "2025-01"].sum())}


def main():
    FIG.mkdir(parents=True, exist_ok=True)
    S = {"growth": growth()}
    share = pd.read_parquet(RESULTS / "monthly_share")
    perf = pd.read_parquet(RESULTS / "perf_by_class")
    cat = pd.read_parquet(RESULTS / "perf_by_class_category")
    pmon = pd.read_parquet(RESULTS / "perf_by_class_month")
    flows = pd.read_parquet(RESULTS / "flows")
    wash = pd.read_parquet(RESULTS / "wash_summary").sort_values("month")
    acc = pd.read_parquet(RESULTS / "market_accuracy")
    wp = pd.read_parquet(RESULTS / "wallet_pnl")
    scores = pd.read_parquet(WALLET_SCORES, columns=["cls", "n_fills", "usd_total", "active_hours",
                                                     "longest_quiet_hours", "gap_median_s", "max_fills_per_block", "allday_share", "max_hours_per_day", "markets_per_day",
                                                     "maker_share", "two_sided_market_share", "p_bot", "seed"])
    metrics = json.loads((RESULTS / "classifier_metrics.json").read_text())

    # ---------- 1. who trades: share of volume over time ----------------------
    m = share.groupby(["month", "cls"]).usd.sum().unstack().reindex(columns=ORDER).fillna(0)
    m = m[m.index >= "2024-01"]
    sh = m.div(m.sum(axis=1), axis=0)
    fig, ax = plt.subplots(figsize=(8, 3.6))
    ax.stackplot(range(len(sh)), *[sh[c] for c in ORDER], labels=[LABEL[c] for c in ORDER],
                 colors=[COL[c] for c in ORDER], alpha=0.95)
    ticks = list(range(0, len(sh), 3))
    ax.set_xticks(ticks, [sh.index[i] for i in ticks], rotation=45, ha="right")
    ax.set_xlim(0, len(sh) - 1)
    ax.set_ylim(0, 1)
    pct(ax)
    ax.set_title("Share of trading volume by wallet class, per month")
    ax.legend(loc="upper left", bbox_to_anchor=(1.0, 1.0), frameon=False)
    fig.savefig(FIG / "fig_share_over_time.png")
    plt.close(fig)

    tot = share.groupby("cls").usd.sum()
    wal = scores.groupby("cls").size()
    S["wallets_total"] = int(len(scores))
    S["wallets_by_class"] = {k: int(v) for k, v in wal.items()}
    S["fills_by_class"] = {k: int(v) for k, v in scores.groupby("cls").n_fills.sum().items()}
    S["volume_share_by_class"] = {k: float(v / tot.sum()) for k, v in tot.items()}
    S["volume_usd_total"] = float(tot.sum() / 2)
    yr = share.assign(y=share.month.str[:4]).groupby(["y", "cls"]).usd.sum().unstack().fillna(0)
    S["bot_share_by_year"] = {y: float(r.get("bot", 0) / r.sum()) for y, r in yr.iterrows()}
    S["bot_share_last_month"] = float(sh["bot"].iloc[-1])
    S["bot_share_peak_month"] = [sh["bot"].idxmax(), float(sh["bot"].max())]
    S["monthly_volume_last12"] = {k: float(v / 2) for k, v in m.sum(axis=1).tail(12).items()}
    fs = share.groupby(["month", "cls"]).fills.sum().unstack().fillna(0)
    fs = fs[fs.index >= "2024-01"]
    S["bot_fill_share_last_month"] = float(fs["bot"].iloc[-1] / fs.iloc[-1].sum())
    S["bot_fill_share_total"] = float(share[share.cls == "bot"].fills.sum() / share.fills.sum())
    S["share_series"] = {c: [round(float(x), 4) for x in sh[c]] for c in ORDER}
    S["share_months"] = list(sh.index)

    # ---------- 2. who wins ----------------------------------------------------
    p = perf.groupby("cls")[["usd", "pnl", "fills"]].sum()
    p["ret"] = p.pnl / p.usd
    pr = perf.assign(ret=perf.pnl / perf.usd).pivot(index="cls", columns="role", values="ret").reindex(ORDER)
    S["return_per_usd"] = {k: float(v) for k, v in p.ret.items()}
    S["pnl_usd"] = {k: float(v) for k, v in p.pnl.items()}
    S["resolved_usd"] = {k: float(v) for k, v in p.usd.items()}
    S["return_by_role"] = {c: {r: float(pr.loc[c, r]) for r in pr.columns} for c in pr.index if c in pr.index}
    fig, ax = plt.subplots(figsize=(7, 3.4))
    x = np.arange(len(ORDER))
    for i, role in enumerate(["maker", "taker"]):
        vals = [pr.loc[c, role] if c in pr.index else 0 for c in ORDER]
        bars = ax.bar(x + (i - 0.5) * 0.38, vals, 0.36, label=f"as {role}",
                      color=["#2F4B7C", "#9FB7D9"][i])
        for b, v in zip(bars, vals):
            ax.annotate(f"{v * 100:+.1f}¢", (b.get_x() + b.get_width() / 2, v), ha="center",
                        va="bottom" if v >= 0 else "top", fontsize=8, xytext=(0, 2 if v >= 0 else -2),
                        textcoords="offset points")
    ax.axhline(0, color="#444", lw=0.8)
    ax.set_xticks(x, [LABEL[c] for c in ORDER])
    pct(ax, dec=1)
    ax.set_ylabel("P&L per $1 traded")
    ax.set_title("Return per dollar traded on resolved markets")
    ax.legend(frameon=False)
    fig.savefig(FIG / "fig_return_by_class.png")
    plt.close(fig)

    c = cat[cat.cls.isin(["bot", "human", "casual"])].copy()
    c["ret"] = c.pnl / c.usd
    cats = (c.groupby("category").usd.sum().sort_values(ascending=False).index.tolist())
    cats = [k for k in cats if k != "unlisted"]
    fig, ax = plt.subplots(figsize=(8, 3.4))
    x = np.arange(len(cats))
    for i, cl in enumerate(["bot", "human", "casual"]):
        vals = [c[(c.cls == cl) & (c.category == k)].ret.sum() for k in cats]
        ax.bar(x + (i - 1) * 0.27, vals, 0.25, label=LABEL[cl], color=COL[cl])
    ax.axhline(0, color="#444", lw=0.8)
    ax.set_xticks(x, [k.title() for k in cats])
    pct(ax, dec=0)
    ax.set_ylabel("P&L per $1 traded")
    ax.set_title("Return per dollar by market category")
    ax.legend(frameon=False, ncol=3)
    fig.savefig(FIG / "fig_return_by_category.png")
    plt.close(fig)
    S["return_by_category"] = {cl: {k: float(c[(c.cls == cl) & (c.category == k)].ret.sum()) for k in cats}
                               for cl in ["bot", "human", "casual"]}
    S["volume_by_category"] = {k: float(cat[cat.category == k].usd.sum() / 2) for k in cats}
    bc = cat.groupby(["category", "cls"]).usd.sum().unstack().fillna(0)
    S["bot_share_by_category"] = {k: float(bc.loc[k].get("bot", 0) / bc.loc[k].sum()) for k in cats}

    # return over time (quarterly) for bots vs humans
    pm = pmon[pmon.month >= "2024-01"].copy()
    pm["q"] = pd.PeriodIndex(pm.month, freq="M").asfreq("Q").astype(str)
    q = pm.groupby(["q", "cls"])[["pnl", "usd"]].sum()
    q = (q.pnl / q.usd).unstack()
    fig, ax = plt.subplots(figsize=(7.5, 3.2))
    for cl in ["bot", "human", "casual"]:
        if cl in q:
            ax.plot(q.index, q[cl], marker="o", ms=3.5, lw=1.8, color=COL[cl], label=LABEL[cl])
    ax.axhline(0, color="#444", lw=0.8)
    pct(ax, dec=1)
    ax.set_title("Return per dollar by quarter")
    plt.setp(ax.get_xticklabels(), rotation=45, ha="right")
    ax.legend(frameon=False, ncol=3)
    fig.savefig(FIG / "fig_return_by_quarter.png")
    plt.close(fig)
    S["return_by_quarter"] = {cl: {k: float(v) for k, v in q[cl].dropna().items()} for cl in q.columns}

    # wallet-level: share of wallets that made money
    wp = wp[wp.usd >= 100]
    prof = wp.assign(win=wp.pnl > 0).groupby("cls").win.mean()
    S["share_wallets_profitable"] = {k: float(v) for k, v in prof.items()}
    S["wallets_with_100usd_resolved"] = {k: int(v) for k, v in wp.groupby("cls").size().items()}
    top = wp.sort_values("pnl", ascending=False)
    S["top100_pnl_share_bot"] = float((top.head(100).cls == "bot").mean())
    conc = {}
    for cl in ["bot", "human"]:
        w = wp[wp.cls == cl].pnl.sort_values(ascending=False)
        pos = w[w > 0]
        conc[cl] = float(pos.head(max(1, int(len(w) * 0.01))).sum() / pos.sum()) if len(pos) else None
    S["top1pct_share_of_profits"] = conc

    # ---------- 3. money flow -------------------------------------------------
    f = flows.groupby(["maker_cls", "taker_cls"])[["usd", "maker_pnl"]].sum()
    piv = f.maker_pnl.unstack().reindex(index=ORDER, columns=ORDER)
    fig, ax = plt.subplots(figsize=(5.6, 4.2))
    v = np.nanmax(np.abs(piv.values / 1e6))
    im = ax.imshow(piv.values / 1e6, cmap="RdBu", vmin=-v, vmax=v)
    for i in range(len(ORDER)):
        for j in range(len(ORDER)):
            val = piv.values[i, j] / 1e6
            ax.text(j, i, f"{val:+,.0f}M", ha="center", va="center", fontsize=9,
                    color="white" if abs(val) > v * 0.6 else "#111")
    ax.set_xticks(range(len(ORDER)), [LABEL[c] for c in ORDER], rotation=20)
    ax.set_yticks(range(len(ORDER)), [LABEL[c] for c in ORDER])
    ax.set_xlabel("Taker (crosses the spread)")
    ax.set_ylabel("Maker (posted the order)")
    ax.grid(False)
    ax.set_title("$ won by the maker from the taker")
    fig.colorbar(im, ax=ax, shrink=0.8, label="$ millions")
    fig.savefig(FIG / "fig_flows.png")
    plt.close(fig)
    S["flows_maker_pnl"] = {f"{a}->{b}": float(x) for (a, b), x in f.maker_pnl.items()}
    S["flows_usd"] = {f"{a}->{b}": float(x) for (a, b), x in f.usd.items()}
    # net transfer between bots and everyone who is not a bot
    nb = ["human", "casual"]
    net = 0.0
    for a_, b_ in f.index:
        x = f.loc[(a_, b_), "maker_pnl"]
        if a_ == "bot" and b_ in nb:
            net += x
        elif b_ == "bot" and a_ in nb:
            net -= x
    S["net_transfer_humans_casual_to_bots"] = float(net)

    # ---------- 4. market accuracy -------------------------------------------
    a = acc[(acc.m_trades >= 100) & acc.bot_share.notna() & acc.brier_mid.notna()].copy()
    a["q"] = pd.qcut(a.bot_share, 5, labels=["Q1\nfewest bots", "Q2", "Q3", "Q4", "Q5\nmost bots"])
    g = a.groupby("q", observed=True).agg(brier=("brier_mid", "mean"), brier_last=("brier_last", "mean"),
                                          bot=("bot_share", "mean"), n=("market_id", "size"))
    S["accuracy_quintiles"] = {str(k).replace("\n", " "): {kk: float(vv) for kk, vv in r.items()}
                               for k, r in g.iterrows()}
    S["accuracy_markets"] = int(len(a))
    gc = a.groupby(["category", "q"], observed=True).brier_mid.mean().unstack()
    S["accuracy_by_category"] = {k: [float(x) for x in r.values] for k, r in gc.iterrows()}
    S["corr_botshare_brier_spearman"] = float(a[["bot_share", "brier_mid"]].corr(method="spearman").iloc[0, 1])
    fig, axs = plt.subplots(1, 2, figsize=(9, 3.3), gridspec_kw={"width_ratios": [1, 1.3]})
    axs[0].bar(range(5), g.brier, color=[plt.cm.YlOrBr(0.3 + 0.13 * i) for i in range(5)])
    axs[0].set_xticks(range(5), g.index, fontsize=8)
    axs[0].set_ylabel("Brier score (lower = better)")
    axs[0].set_title("Accuracy at mid-life, by bot share")
    for k, r in gc.iterrows():
        if a[a.category == k].shape[0] > 500:
            axs[1].plot(range(5), r.values, marker="o", ms=3, label=k.title())
    axs[1].set_xticks(range(5), ["Q1", "Q2", "Q3", "Q4", "Q5"])
    axs[1].set_title("Same, within each category")
    axs[1].legend(frameon=False, fontsize=8, ncol=2)
    fig.savefig(FIG / "fig_accuracy.png")
    plt.close(fig)

    # ---------- 5. classifier --------------------------------------------------
    imp = metrics["B_behaviour_only"]["importances"][:10]
    fig, ax = plt.subplots(figsize=(6, 3.4))
    names = [n.replace("_", " ").replace("log ", "") for n, _ in imp][::-1]
    ax.barh(names, [v for _, v in imp][::-1], color="#2F4B7C")
    ax.set_title("What the classifier uses (model B, behaviour only)")
    ax.set_xlabel("GBT feature importance")
    fig.savefig(FIG / "fig_importance.png")
    plt.close(fig)
    S["classifier"] = {k: metrics[k] for k in ["seed_bot", "seed_human", "human_sample_fraction",
                                               "model_A_B_agreement", "cutoff_sensitivity"]}
    for k in ["A_all_features", "B_behaviour_only"]:
        S["classifier"][k] = {kk: metrics[k][kk] for kk in ["test_auc", "test_pr_auc", "test_accuracy",
                                                            "max_depth", "step_size", "n_features"]}
        S["classifier"][k]["top_features"] = metrics[k]["importances"][:6]

    sc = scores[scores.cls.isin(["bot", "human"])]
    fig, axs = plt.subplots(1, 3, figsize=(10, 2.9))
    for cl in ["human", "bot"]:
        d = sc[sc.cls == cl]
        axs[0].hist(d.max_hours_per_day, bins=np.arange(0.5, 25.5, 1), density=True, alpha=0.65, color=COL[cl],
                    label=LABEL[cl])
        axs[1].hist(np.log10(d.gap_median_s.clip(1, 1e6)), bins=40, density=True, alpha=0.65, color=COL[cl])
        axs[2].hist(d.maker_share, bins=20, density=True, alpha=0.65, color=COL[cl])
    axs[0].set_title("Most UTC hours active in one day")
    axs[1].set_title("Median gap between actions")
    axs[1].set_xticks([0, 1, 2, 3, 4, 5], ["1s", "10s", "100s", "17m", "3h", "28h"])
    axs[2].set_title("Share of fills as maker")
    axs[0].legend(frameon=False)
    for ax in axs:
        ax.set_yticks([])
    fig.savefig(FIG / "fig_behaviour.png")
    plt.close(fig)
    bots = scores[scores.cls == "bot"]
    sleepy = bots[bots.max_hours_per_day <= 14]
    S["bots_sleepy"] = {"wallets": int(len(sleepy)), "share_wallets": float(len(sleepy) / len(bots)),
                        "share_bot_usd": float(sleepy.usd_total.sum() / bots.usd_total.sum())}
    seeds = scores[scores.seed.notna()]
    S["seed_vs_class"] = {f"{int(k[0])}->{k[1]}": int(v) for k, v in seeds.groupby(["seed", "cls"]).size().items()}
    S["median_profile"] = {cl: {k: float(sc[sc.cls == cl][k].median()) for k in
                                ["n_fills", "usd_total", "active_hours", "longest_quiet_hours", "gap_median_s",
                                 "max_fills_per_block", "maker_share", "two_sided_market_share",
                                 "allday_share", "max_hours_per_day", "markets_per_day"]}
                           for cl in ["bot", "human"]}

    # ---------- 6. wash ----------------------------------------------------------
    w = wash[wash.month >= "2024-01"]
    fig, ax = plt.subplots(figsize=(7.5, 2.8))
    ax.bar(w.month, w.wash_usd / w.usd, color="#B5485D")
    pct(ax, dec=0)
    ax.set_title("Volume flagged as round-trip (wash) trading, per month")
    plt.setp(ax.get_xticklabels(), rotation=45, ha="right", fontsize=7)
    fig.savefig(FIG / "fig_wash.png")
    plt.close(fig)
    S["wash_share_total"] = float(wash.wash_usd.sum() / wash.usd.sum())
    S["wash_trades_total"] = int(wash.wash_trades.sum())
    S["wash_peak"] = [w.loc[(w.wash_usd / w.usd).idxmax(), "month"], float((w.wash_usd / w.usd).max())]
    S["trades_total"] = int(wash.trades.sum())

    def clean(o):
        if isinstance(o, float) and (np.isnan(o) or np.isinf(o)):
            return None
        if isinstance(o, dict):
            return {k: clean(v) for k, v in o.items()}
        if isinstance(o, (list, tuple)):
            return [clean(v) for v in o]
        return o
    (ROOT / "reports" / "summary.json").write_text(json.dumps(clean(S), indent=2, default=str))
    print(json.dumps({k: v for k, v in S.items() if k not in ("share_series", "share_months")},
                     indent=1, default=str)[:6000])


if __name__ == "__main__":
    main()
