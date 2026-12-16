// Builds reports/Bots_vs_Humans_Full_Report.docx from summary.json + timings.json.
//   node reports/build_report.js
const fs = require("fs");
const path = require("path");
const R = require("./report_lib");
const { C, CONTENT_W, p, h1, h2, h3, bullet, numbered, codeBlock, caption, img, table, spacer, run, pageBreak, d } = R;

const S = JSON.parse(fs.readFileSync(path.join(__dirname, "summary.json"), "utf8"));
const T = JSON.parse(fs.readFileSync(path.join(__dirname, "timings.json"), "utf8"));
const FIG = (n) => path.join(__dirname, "figures", n);
const REPO = "github.com/sm11t/polymarket-bots";
const TXT = require("./report_text");

const pct = (x, dd = 1) => (x * 100).toFixed(dd) + "%";
const num = (x) => Math.round(x).toLocaleString("en-US");
const money = (x, dd = 1) => {
  const a = Math.abs(x), s = x < 0 ? "−" : "";
  if (a >= 1e9) return s + "$" + (a / 1e9).toFixed(dd) + "B";
  if (a >= 1e6) return s + "$" + (a / 1e6).toFixed(dd) + "M";
  if (a >= 1e3) return s + "$" + (a / 1e3).toFixed(dd) + "K";
  return s + "$" + a.toFixed(0);
};
const cents = (x, dd = 2) => (x >= 0 ? "+" : "−") + Math.abs(x * 100).toFixed(dd) + "¢";
const mins = (s) => (s >= 3600 ? (s / 3600).toFixed(1) + " h" : Math.round(s / 60) + " min");
const H = { pct, num, money, cents, mins, S, T, FIG, REPO };

const children = [];
const add = (...xs) => xs.flat().forEach((x) => children.push(x));

// ------------------------------------------------------------------ title page
add(spacer(1600),
  new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 160 }, children: [run("Bots vs. Humans on Polymarket", { size: 56, bold: true, color: C.navy })] }),
  new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 120 }, children: [run("Who really trades on a prediction market, and who makes the money", { size: 26, italics: true, color: C.blue })] }),
  new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 400 }, children: [run("CS-GY 6513 Big Data  ·  NYU Tandon School of Engineering  ·  Fall 2026", { size: 18, color: C.gray })] }),
  new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 600 }, children: [R.code("Repository: " + REPO, { size: 18 })] }),
  new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 120 }, children: [run("Team Information", { size: 28, bold: true, color: C.navy })] }),
  new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 160 }, children: [run("Team size: 1 member", { size: 20 })] }),
  table([["#", "Full Name", "NetID"], ["1", "Asmit Datta", "ard10037"]], [1600, 4560, 3560]),
  spacer(500),
  table([["Fills analysed", "Wallets", "Volume (USD)", "Bot share of volume", "Resolved markets"],
    ["1.42B", (S.wallets_total / 1e6).toFixed(2) + "M", money(S.volume_usd_total), pct(S.volume_share_by_class.bot), "5.66M"]],
  [1944, 1944, 1944, 1944, 1944]),
  pageBreak());

TXT(add, R, H);

const out = R.doc(children, { author: "Asmit Datta", title: "Bots vs. Humans on Polymarket",
  headerLeft: "Bots vs. Humans on Polymarket – Technical Project Report", headerRight: "CS-GY 6513 Big Data · Fall 2026",
  footerLeft: REPO });
d.Packer.toBuffer(out).then((buf) => {
  const f = path.join(__dirname, "Bots_vs_Humans_Full_Report.docx");
  fs.writeFileSync(f, buf);
  console.log("wrote", f);
});
