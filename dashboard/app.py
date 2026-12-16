"""Bots vs Humans on Polymarket - Streamlit dashboard.

    streamlit run dashboard/app.py

Reads the small result tables from data/processed/results (Parquet) and the
wallet / market / live collections from MongoDB. Every panel degrades to a
message instead of crashing if a source is missing.
"""
import os
import sys
import time
from pathlib import Path

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / "data" / "processed" / "results"
MONGO_URI = os.environ.get("MONGO_URI", "mongodb://localhost:27017")

COLORS = {"bot": "#F5A524", "human": "#2DD4BF", "uncertain": "#8B93A7", "casual": "#5B8DEF"}
ORDER = ["bot", "uncertain", "human", "casual"]

st.set_page_config(page_title="Bots vs Humans on Polymarket", layout="wide")
st.markdown("""<style>
#MainMenu, footer, header {visibility: hidden;}
.block-container {padding-top: 1.2rem;}
div[data-testid="stMetricValue"] {font-size: 1.9rem;}
</style>""", unsafe_allow_html=True)


@st.cache_data
def load(name):
    p = RES / name
    return pd.read_parquet(p) if p.exists() else None


@st.cache_resource
def mongo():
    try:
        from pymongo import MongoClient
        c = MongoClient(MONGO_URI, serverSelectionTimeoutMS=1500)
        c.admin.command("ping")
        return c["polybots"]
    except Exception:
        return None


def fig_style(fig, h=380):
    fig.update_layout(template="plotly_dark", height=h, margin=dict(l=10, r=10, t=40, b=10),
                      paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)",
                      legend=dict(orientation="h", y=1.08, x=0))
    return fig


st.title("Bots vs. Humans on Polymarket")
st.caption("1.42B on-chain fills, Nov 2022 - Dec 2026 · wallets classified with Spark MLlib · "
           "P&L is markout to resolution")

share = load("monthly_share")
perf = load("perf_by_class")
cat = load("perf_by_class_category")
flows = load("flows")
acc = load("market_accuracy")
wash = load("wash_summary")
db = mongo()

with st.sidebar:
    st.header("Filters")
    start = st.text_input("From month", "2024-01")
    role = st.radio("Volume counted from", ["both sides", "maker", "taker"], index=0)
    min_trades = st.slider("Min trades per market (accuracy panel)", 20, 1000, 100, step=20)
    st.caption("MongoDB: " + ("connected" if db is not None else "not running"))

tab1, tab2, tab3, tab4, tab5 = st.tabs(["Who trades", "Who wins", "Money flow", "Market accuracy",
                                        "Wallets & live radar"])

with tab1:
    if share is None:
        st.info("Run src/performance.py first.")
    else:
        d = share[share.month >= start]
        if role != "both sides":
            d = d[d.role == role]
        m = d.groupby(["month", "cls"], as_index=False)[["usd", "fills"]].sum()
        m["share"] = m.usd / m.groupby("month").usd.transform("sum")
        c1, c2, c3, c4 = st.columns(4)
        tot = d.groupby("cls").usd.sum()
        c1.metric("Volume analysed", f"${tot.sum() / 2e9:,.1f}B")
        c2.metric("Bot share of volume", f"{tot.get('bot', 0) / tot.sum():.1%}")
        last = m[m.month == m.month.max()]
        c3.metric(f"Bot share, {m.month.max()}", f"{last[last.cls == 'bot'].share.sum():.1%}")
        if wash is not None:
            c4.metric("Wash volume removed", f"{wash.wash_usd.sum() / wash.usd.sum():.1%}")
        fig = px.area(m, x="month", y="share", color="cls", category_orders={"cls": ORDER},
                      color_discrete_map=COLORS, title="Share of volume by wallet class")
        fig.update_yaxes(tickformat=".0%")
        st.plotly_chart(fig_style(fig, 420), use_container_width=True, config={"displayModeBar": False})
        fig2 = px.bar(m, x="month", y="usd", color="cls", category_orders={"cls": ORDER},
                      color_discrete_map=COLORS, title="Monthly volume by class (USD, wallet-side)")
        fig2.update_yaxes(rangemode="tozero")
        st.plotly_chart(fig_style(fig2), use_container_width=True, config={"displayModeBar": False})

with tab2:
    if perf is None:
        st.info("Run src/performance.py first.")
    else:
        p = perf.groupby("cls", as_index=False)[["usd", "pnl"]].sum()
        p["ret"] = p.pnl / p.usd
        cols = st.columns(len(p))
        for col, (_, r) in zip(cols, p.set_index("cls").loc[[c for c in ORDER if c in set(p.cls)]].reset_index().iterrows()):
            col.metric(f"{r.cls} return per $", f"{r.ret * 100:+.2f}¢", f"{r.pnl / 1e6:+,.1f}M USD total")
        pr = perf.assign(ret=perf.pnl / perf.usd)
        fig = px.bar(pr, x="cls", y="ret", color="role", barmode="group", title="Return per $ traded, maker vs taker",
                     category_orders={"cls": ORDER}, color_discrete_sequence=["#F5A524", "#5B8DEF"])
        fig.update_yaxes(tickformat=".1%")
        st.plotly_chart(fig_style(fig), use_container_width=True, config={"displayModeBar": False})
        if cat is not None:
            c = cat[cat.cls.isin(["bot", "human", "casual"])].assign(ret=lambda x: x.pnl / x.usd)
            fig = px.bar(c, x="category", y="ret", color="cls", barmode="group", color_discrete_map=COLORS,
                         title="Return per $ by market category")
            fig.update_yaxes(tickformat=".1%")
            st.plotly_chart(fig_style(fig), use_container_width=True, config={"displayModeBar": False})

with tab3:
    if flows is None:
        st.info("Run src/performance.py first.")
    else:
        f = flows.groupby(["maker_cls", "taker_cls"], as_index=False)[["usd", "maker_pnl"]].sum()
        piv = f.pivot(index="maker_cls", columns="taker_cls", values="maker_pnl").reindex(index=ORDER[::-1], columns=ORDER)
        fig = go.Figure(go.Heatmap(z=piv.values / 1e6, x=[f"taker: {c}" for c in piv.columns],
                                   y=[f"maker: {c}" for c in piv.index], colorscale="RdBu", zmid=0,
                                   text=[[f"${v / 1e6:+,.1f}M" if pd.notna(v) else "" for v in row] for row in piv.values],
                                   texttemplate="%{text}", colorbar=dict(title="$M to maker")))
        fig.update_layout(title="Money that moved to the maker, by who traded with whom")
        st.plotly_chart(fig_style(fig, 460), use_container_width=True, config={"displayModeBar": False})
        st.caption("Positive = the maker side won that much from the taker side on resolved markets.")

with tab4:
    if acc is None:
        st.info("Run src/performance.py first.")
    else:
        a = acc[(acc.m_trades >= min_trades) & acc.bot_share.notna() & acc.brier_mid.notna()].copy()
        a["bot_share_bin"] = pd.qcut(a.bot_share, 5, labels=["lowest", "low", "middle", "high", "highest"])
        g = a.groupby(["bot_share_bin", "category"], observed=True).brier_mid.mean().reset_index()
        fig = px.line(g, x="bot_share_bin", y="brier_mid", color="category", markers=True,
                      title="Brier score at mid-life vs bot share of the market (lower = more accurate)")
        st.plotly_chart(fig_style(fig, 420), use_container_width=True, config={"displayModeBar": False})
        st.caption(f"{len(a):,} resolved markets with at least {min_trades} trades.")

with tab5:
    left, right = st.columns([1, 1])
    with left:
        st.subheader("Wallet lookup")
        addr = st.text_input("Wallet address (0x...)").strip().lower()
        if db is None:
            st.info("Start MongoDB and run src/serve.py to enable lookups.")
        elif addr:
            doc = db.wallets.find_one({"address": addr}, {"_id": 0})
            if not doc:
                st.warning("Not found (casual wallets with < 20 fills are not loaded).")
            else:
                st.metric("Class", doc["cls"], f"p(bot) = {doc.get('p_bot', 0):.2f}")
                st.json({k: doc[k] for k in ["n_fills", "usd_total", "n_markets", "maker_share", "active_hours",
                                             "longest_quiet_hours", "gap_median_s", "max_fills_per_block",
                                             "resolved_pnl", "return_per_usd"] if k in doc})
        if db is not None:
            top = pd.DataFrame(list(db.wallets.find({"cls": "bot"}, {"_id": 0, "address": 1, "usd_total": 1,
                                                                    "resolved_pnl": 1, "p_bot": 1})
                                    .sort("usd_total", -1).limit(15)))
            if len(top):
                st.caption("Largest bot wallets by volume")
                st.dataframe(top, hide_index=True, use_container_width=True)
    with right:
        st.subheader("Live bot radar (Kafka -> Spark Streaming)")
        if db is None:
            st.info("MongoDB not running.")
        else:
            live = pd.DataFrame(list(db.live_radar.find({}, {"_id": 0}).sort("window_start", -1).limit(120)))
            if live.empty:
                st.info("Start stream/bot_radar.py and stream/producer.py to see live windows.")
            else:
                live["t"] = pd.to_datetime(live.window_start, unit="s")
                fig = px.line(live.sort_values("t"), x="t", y="bot_share", title="Bot share of volume per minute")
                fig.update_traces(line_color=COLORS["bot"])
                fig.update_yaxes(tickformat=".0%", range=[0, 1])
                st.plotly_chart(fig_style(fig, 300), use_container_width=True, config={"displayModeBar": False})
                al = pd.DataFrame(list(db.live_alerts.find({}, {"_id": 0}).sort("window_start", -1).limit(10)))
                if len(al):
                    al["t"] = pd.to_datetime(al.window_start, unit="s")
                    st.caption("Emerging-bot alerts: unclassified wallets with 30+ fills in one minute")
                    st.dataframe(al[["t", "wallet_id", "cls", "fills", "usd"]], hide_index=True,
                                 use_container_width=True)
            if st.button("Refresh"):
                st.rerun()
