#!/usr/bin/env bash
# Rebuilds report, deck and talking notes from summary.json / timings.json.
set -euo pipefail
cd "$(dirname "$0")"
../.venv/bin/python collect_timings.py >/dev/null || true
node build_deck.js
node build_report.js
node build_notes_doc.js
for f in Bots_vs_Humans_Presentation.pptx Bots_vs_Humans_Full_Report.docx Bots_vs_Humans_Talking_Notes.docx; do
  zip -dq "$f" '*/' 2>/dev/null || true   # folder entries break some cloud viewers
done
