// Talking notes as a printable Word doc: one block per slide, with a rough time budget.
//   node reports/build_notes_doc.js   (run after build_deck.js)
const fs = require("fs");
const path = require("path");
const R = require("./report_lib");
const { C, p, h1, h2, run, table, spacer, d } = R;

const notes = JSON.parse(fs.readFileSync(path.join(__dirname, "talking_notes.json"), "utf8"));
const TITLES = require("./slide_titles.json");
const TIME = { title: 30, overview: 45, repo: 20, dataset: 40, growth: 30, bigdata: 50, ingest: 35, lake: 40, features: 55,
  labels: 45, classifier: 60, who_trades: 50, who_wins: 60, category: 45, flows: 55, accuracy: 50, robust: 40,
  live: 60, challenges: 40, summary: 20, conclusion: 45, thanks: 10 };

const total = notes.reduce((a, [k]) => a + (TIME[k] || 30), 0);
const kids = [
  new d.Paragraph({ spacing: { after: 80 }, children: [run("Bots vs. Humans on Polymarket", { size: 40, bold: true, color: C.navy })] }),
  new d.Paragraph({ spacing: { after: 240 }, children: [run("Talking notes · CS-GY 6513 final presentation · Asmit Datta (ard10037)", { size: 20, color: C.gray })] }),
  p("About " + Math.round(total / 60) + " minutes at the pace below. If time is short, skip slides 3 (repository), 17 (checks) and 19 (engineering problems); the story still holds. Say the numbers slowly; they are the point."),
  p("**Live demo (if asked):** `streamlit run dashboard/app.py`, open the Who trades tab, then Wallets & live radar. In two other terminals: `python stream/bot_radar.py`, then `python stream/producer.py --day 2026-12-12 --speed 120`. The radar chart starts filling within about 30 seconds."),
  spacer(120),
];
notes.forEach(([k, text], i) => {
  kids.push(new d.Paragraph({ keepNext: true, spacing: { before: 200, after: 60 },
    border: { bottom: { style: d.BorderStyle.SINGLE, size: 4, color: "E5E7EB", space: 2 } },
    children: [run(`${i + 1}. ${TITLES[k] || k}`, { size: 24, bold: true, color: C.head }),
      run(`    ~${TIME[k] || 30} s`, { size: 18, color: C.gray })] }));
  (text || "").split(/(?<=[.?!])\s+(?=[A-Z])/).reduce((acc, sent) => {
    // group sentences into short paragraphs of ~3 sentences
    if (!acc.length || acc[acc.length - 1].length >= 3) acc.push([]);
    acc[acc.length - 1].push(sent);
    return acc;
  }, []).forEach((grp) => kids.push(p(grp.join(" "), { after: 80 })));
});

const doc = new d.Document({
  creator: "Asmit Datta", title: "Talking notes",
  styles: { default: { document: { run: { font: "Arial", size: 21 } } } },
  sections: [{ properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1080, bottom: 1080, left: 1260, right: 1260 } } }, children: kids }],
});
d.Packer.toBuffer(doc).then((b) => {
  const f = path.join(__dirname, "Bots_vs_Humans_Talking_Notes.docx");
  fs.writeFileSync(f, b);
  console.log("wrote", f, "total", total, "s");
});
