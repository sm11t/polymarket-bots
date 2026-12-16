// Shared drawing helpers for the deck: GridPulse-style dark slides.
const P = {
  bg: "070F1C", bg2: "0B1929", card: "0C1E30", card2: "0F2540", line: "1E3A52",
  text: "D8EAF0", white: "F4F8FB", muted: "7A96AB", dim: "3E566A",
  teal: "00A99D", cyan: "00C4D4", amber: "F5A623", green: "27C97A", purple: "9B72CF", red: "FF5A5A",
};
// wallet classes
const K = { bot: P.amber, human: P.cyan, uncertain: P.muted, casual: P.purple };
const HEAD = "Trebuchet MS";
const BODY = "Calibri";
const MONO = "Courier New";
const W = 13.333, H = 7.5, MX = 0.55;

function setup(pres) {
  pres.layout = "LAYOUT_WIDE";
  pres.theme = { headFontFace: HEAD, bodyFontFace: BODY };
  pres.defineSlideMaster({
    title: "DARK_TITLE",
    background: { color: P.bg },
  });
  pres.defineSlideMaster({
    title: "CONTENT",
    background: { color: P.bg },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: MX, y: 0.62, w: W - 2 * MX, h: 0.62,
        fontFace: HEAD, fontSize: 26, bold: true, color: P.white, valign: "middle", align: "left", margin: 0 }, text: "" } },
      { text: { text: "Bots vs. Humans on Polymarket  ·  CS-GY 6513", options: { x: MX, y: H - 0.38, w: 6, h: 0.25,
        fontFace: BODY, fontSize: 9, color: P.dim, margin: 0 } } },
    ],
    slideNumber: { x: W - MX - 0.6, y: H - 0.38, w: 0.6, h: 0.25, fontFace: BODY, fontSize: 9, color: P.dim, align: "right" },
  });
}

function content(pres, eyebrow, title) {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: pres._section });
  s.addText(eyebrow.toUpperCase(), { x: MX, y: 0.32, w: 9, h: 0.28, fontFace: BODY, fontSize: 10, bold: true,
    color: P.teal, charSpacing: 2, margin: 0, isTextBox: true });
  s.addText(title, { placeholder: "title" });
  pres._lastTitle = title;
  return s;
}

function text(s, t, o = {}) {
  s.addText(t, Object.assign({ fontFace: BODY, fontSize: 13, color: P.text, margin: 0, valign: "top",
    isTextBox: true, paraSpaceAfter: 4 }, o));
}

// Card with a colored outline, small caps heading and body text (string or runs)
function card(s, x, y, w, h, color, heading, body, o = {}) {
  s.addShape("roundRect", { x, y, w, h, fill: { color: o.fill || P.card }, line: { color, width: 1.25 },
    rectRadius: 0.06, objectName: o.name || ("card " + heading) });
  let yy = y + 0.14;
  if (heading) {
    s.addText(heading, { x: x + 0.18, y: yy, w: w - 0.36, h: 0.3, fontFace: BODY, fontSize: o.hsize || 13,
      bold: true, color, margin: 0, isTextBox: true, valign: "top" });
    yy += (o.hgap || 0.38);
  }
  if (body) {
    s.addText(body, { x: x + 0.18, y: yy, w: w - 0.36, h: y + h - yy - 0.1, fontFace: BODY,
      fontSize: o.size || 11.5, color: o.bodyColor || P.text, margin: 0, isTextBox: true, valign: "top",
      paraSpaceAfter: o.psa ?? 3 });
  }
}

// Big number + label
function stat(s, x, y, w, value, label, color = P.teal, o = {}) {
  s.addShape("roundRect", { x, y, w, h: o.h || 1.25, fill: { color: P.card }, line: { color, width: 1 },
    rectRadius: 0.06, objectName: "stat " + label });
  s.addText(value, { x, y: y + 0.12, w, h: 0.62, fontFace: HEAD, fontSize: o.size || 30, bold: true, color,
    align: "center", valign: "middle", margin: 0, isTextBox: true });
  s.addText(label, { x: x + 0.1, y: y + 0.74, w: w - 0.2, h: (o.h || 1.25) - 0.8, fontFace: BODY, fontSize: 10.5,
    color: P.muted, align: "center", valign: "top", margin: 0, isTextBox: true });
}

// Small label above a block
function label(s, t, x, y, w = 5, color = P.muted) {
  s.addText(t.toUpperCase(), { x, y, w, h: 0.25, fontFace: BODY, fontSize: 9.5, bold: true, color,
    charSpacing: 1.5, margin: 0, isTextBox: true });
}

// Dark table: rows = [[...], ...], first row header
function table(s, rows, x, y, w, colW, o = {}) {
  const fs = o.size || 11;
  const data = rows.map((r, i) => r.map((c, j) => {
    const cell = typeof c === "object" && c !== null && c.text !== undefined ? c : { text: String(c) };
    const base = i === 0
      ? { bold: true, color: P.teal, fill: { color: P.card2 }, fontSize: fs - 0.5 }
      : { color: j === 0 ? P.cyan : P.text, fill: { color: i % 2 ? P.card : P.bg2 }, fontSize: fs };
    cell.options = Object.assign({ fontFace: j === 0 && o.monoFirst ? MONO : BODY, valign: "middle",
      margin: [3, 6, 3, 6], border: { type: "solid", color: P.line, pt: 0.5 } }, base, cell.options || {});
    return cell;
  }));
  s.addTable(data, { x, y, w, colW, rowH: o.rowH || 0.32, autoPage: false });
}

// Arrow between two points
function arrow(s, x1, y1, x2, y2, color = P.muted) {
  s.addShape("line", { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1) || 0.001,
    h: Math.abs(y2 - y1) || 0.001, line: { color, width: 1.5, endArrowType: "triangle" },
    flipH: x2 < x1, flipV: y2 < y1 });
}

function chartBase(o = {}) {
  return Object.assign({
    catAxisLabelColor: P.muted, valAxisLabelColor: P.muted, catAxisLabelFontFace: "+mn-lt",
    valAxisLabelFontFace: "+mn-lt", catAxisLabelFontSize: 10, valAxisLabelFontSize: 10,
    valGridLine: { color: "1E3A52", size: 0.5 }, catGridLine: { style: "none" },
    catAxisLineColor: "3E566A", valAxisLineShow: false, legendColor: P.text, legendFontSize: 10,
    legendFontFace: "+mn-lt", titleColor: P.text, titleFontFace: "+mn-lt", titleFontSize: 12,
    dataLabelColor: P.text, dataLabelFontSize: 9, dataLabelFontFace: "+mn-lt",
  }, o);
}

module.exports = { P, K, HEAD, BODY, MONO, W, H, MX, setup, content, text, card, stat, label, table, arrow, chartBase };
