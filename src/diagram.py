"""Draws the pipeline diagram used in the report (reports/figures/fig_architecture.png)."""
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch  # noqa: E402

OUT = Path(__file__).resolve().parents[1] / "reports" / "figures" / "fig_architecture.png"

BOXES = [
    # x, y, w, h, title, lines, color
    (0.2, 2.3, 2.0, 1.25, "Hugging Face", ["trades.parquet 51 GB", "markets.parquet 0.8 GB", "1.42B fills"], "#4B5563"),
    (2.7, 2.3, 2.0, 1.25, "1 · Ingest", ["src/ingest.py", "hf download (Xet)", "manifest check"], "#0E7490"),
    (5.2, 2.3, 2.0, 1.25, "2 · Data lake", ["src/lake.py  (Spark)", "xxhash64 wallet ids", "partitioned by month"], "#0F766E"),
    (7.7, 2.3, 2.0, 1.25, "3 · Features", ["src/features.py (Spark)", "2.85B wallet-side rows", "5 aggregations + window"], "#047857"),
    (10.2, 2.3, 2.0, 1.25, "4 · Classifier", ["src/classify.py", "weak labels + MLlib GBT", "bot / human / uncertain"], "#B45309"),
    (10.2, 0.4, 2.0, 1.25, "5 · Performance", ["src/performance.py", "markout P&L, flows", "wash filter, accuracy"], "#B91C1C"),
    (7.7, 0.4, 2.0, 1.25, "6 · MongoDB", ["src/serve.py", "wallets, markets,", "result collections"], "#15803D"),
    (5.2, 0.4, 2.0, 1.25, "7 · Dashboard", ["dashboard/app.py", "Streamlit + Plotly", "wallet lookup"], "#6D28D9"),
    (2.7, 0.4, 2.0, 1.25, "Live: Kafka", ["stream/producer.py", "replays fills to topic", "polymarket.trades"], "#374151"),
    (0.2, 0.4, 2.0, 1.25, "Live: Spark stream", ["stream/bot_radar.py", "1-min bot share", "emerging-bot alerts"], "#374151"),
]
ARROWS = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6), (6, 7), (8, 9)]


def main():
    fig, ax = plt.subplots(figsize=(12.6, 4.1))
    ax.set_xlim(0, 12.4)
    ax.set_ylim(-0.55, 3.8)
    ax.axis("off")
    centers = []
    for x, y, w, h, title, lines, col in BOXES:
        ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.08",
                                    fc="white", ec=col, lw=1.8))
        ax.add_patch(FancyBboxPatch((x, y + h - 0.36), w, 0.36, boxstyle="round,pad=0.02,rounding_size=0.08",
                                    fc=col, ec=col, lw=1.8))
        ax.text(x + w / 2, y + h - 0.18, title, ha="center", va="center", color="white", fontsize=9.5,
                fontweight="bold")
        for i, ln in enumerate(lines):
            ax.text(x + w / 2, y + h - 0.55 - i * 0.22, ln, ha="center", va="center", fontsize=8, color="#1F2937")
        centers.append((x, y, w, h))
    for a, b in ARROWS:
        xa, ya, wa, ha = centers[a]
        xb, yb, wb, hb = centers[b]
        if abs(ya - yb) < 0.01:
            if xb > xa:
                p1, p2 = (xa + wa, ya + ha / 2), (xb, yb + hb / 2)
            else:
                p1, p2 = (xa, ya + ha / 2), (xb + wb, yb + hb / 2)
        else:
            p1, p2 = (xa + wa / 2, ya), (xb + wb / 2, yb + hb)
        ax.add_patch(FancyArrowPatch(p1, p2, arrowstyle="-|>", mutation_scale=14, lw=1.4, color="#374151"))
    # the stream reads wallet classes from the batch side and writes to MongoDB
    ax.annotate("", xy=(8.7, 0.4), xytext=(1.2, 0.4),
                arrowprops=dict(arrowstyle="-|>", color="#9CA3AF", lw=1.2, ls="--",
                                connectionstyle="arc3,rad=0.12"))
    ax.text(4.95, -0.42, "live windows + alerts written to MongoDB", ha="center", fontsize=7.5, color="#6B7280")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(OUT, dpi=170, bbox_inches="tight")
    print(OUT)


if __name__ == "__main__":
    main()
