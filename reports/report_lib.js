// Helpers that reproduce the GridPulse report look with docx-js.
const fs = require("fs");
const d = require("docx");
const { Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, AlignmentType, BorderStyle,
  ImageRun, HeadingLevel, LevelFormat, Header, Footer, PageNumber, TabStopType, PageBreak } = d;

const C = { navy: "1E3A5F", head: "1F497D", blue: "2563EB", teal: "0D9488", text: "111827", gray: "6B7280",
  band: "F3F4F6", green: "D1FAE5", amber: "FEF3C7", red: "FEE2E2", lblue: "DBEAFE", violet: "EDE9FE", line: "D1D5DB" };
const FONT = "Arial";
const PAGE_W = 12240, MARGIN = 1260, CONTENT_W = PAGE_W - 2 * MARGIN; // 9720 dxa

const run = (t, o = {}) => new TextRun(Object.assign({ text: t, font: FONT, size: 20, color: C.text }, o));
const code = (t, o = {}) => new TextRun(Object.assign({ text: t, font: "Courier New", size: 18, color: C.teal }, o));

// Paragraph from a string or array of runs/strings. **bold** and `code` are parsed in strings.
function rich(str, base = {}) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0, m;
  while ((m = re.exec(str))) {
    if (m.index > last) out.push(run(str.slice(last, m.index), base));
    const tok = m[0];
    if (tok.startsWith("**")) out.push(run(tok.slice(2, -2), Object.assign({}, base, { bold: true })));
    else out.push(code(tok.slice(1, -1)));
    last = m.index + tok.length;
  }
  if (last < str.length) out.push(run(str.slice(last), base));
  return out;
}

function p(content, o = {}) {
  const children = typeof content === "string" ? rich(content, o.run || {}) : content;
  return new Paragraph({ children, spacing: { after: o.after ?? 120, before: o.before ?? 0, line: 276 },
    alignment: o.align, keepNext: o.keepNext, indent: o.indent });
}
const h1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [run(t, { size: 30, bold: true, color: C.head })] });
const h2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [run(t, { size: 25, bold: true, color: C.head })] });
const h3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [run(t, { size: 22, bold: true, color: C.teal })] });
const bullet = (t, lvl = 0) => new Paragraph({ numbering: { reference: "bullets", level: lvl }, children: rich(t),
  spacing: { after: 60, line: 264 } });
const numbered = (t) => new Paragraph({ numbering: { reference: "numbers", level: 0 }, children: rich(t), spacing: { after: 60, line: 264 } });
const codeBlock = (lines) => lines.map((l, i) => new Paragraph({ children: [code(l || " ", { size: 17 })],
  shading: { type: ShadingType.CLEAR, fill: "F8FAFC", color: "auto" }, spacing: { after: 0, before: i === 0 ? 60 : 0 },
  indent: { left: 200 }, keepNext: i < lines.length - 1 }));
const caption = (t) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200, before: 60 },
  children: [run(t, { italics: true, size: 18, color: C.gray })] });
const pageBreak = () => new Paragraph({ children: [new PageBreak()] });

function img(path, widthIn, o = {}) {
  const buf = fs.readFileSync(path);
  // PNG size from header
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const width = Math.round(widthIn * 96), height = Math.round(width * h / w);
  return new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 0 },
    children: [new ImageRun({ type: "png", data: buf, transformation: { width, height },
      altText: { title: o.title || "figure", description: o.alt || o.title || "figure", name: o.title || "figure" } })] });
}

const border = { style: BorderStyle.SINGLE, size: 4, color: C.line };
const borders = { top: border, bottom: border, left: border, right: border };

// rows: first row = header. opts.widths in dxa summing to CONTENT_W (or opts.width)
function table(rows, widths, o = {}) {
  const total = widths.reduce((a, b) => a + b, 0);
  const fs = o.size || 18;
  return new Table({
    width: { size: total, type: WidthType.DXA }, columnWidths: widths,
    rows: rows.map((r, i) => new TableRow({ tableHeader: i === 0, cantSplit: true,
      children: r.map((c, j) => {
        const cell = typeof c === "object" && c && c.t !== undefined ? c : { t: String(c) };
        const header = i === 0 && !o.noHeader;
        const fill = header ? C.navy : (cell.fill || (o.firstColFill && j === 0 ? C.band : (i % 2 === 0 ? "F9FAFB" : "FFFFFF")));
        const runs = header ? [run(cell.t, { bold: true, color: "FFFFFF", size: fs })]
          : (o.mono && o.mono.includes(j) ? [code(cell.t, { size: fs - 1 })]
            : rich(cell.t, { size: fs, bold: cell.b || (o.boldFirst && j === 0), color: cell.color || C.text }));
        return new TableCell({ borders, width: { size: widths[j], type: WidthType.DXA },
          shading: { type: ShadingType.CLEAR, fill, color: "auto" },
          margins: { top: 70, bottom: 70, left: 110, right: 110 },
          children: [new Paragraph({ children: runs, alignment: header || cell.center ? AlignmentType.LEFT : undefined, spacing: { after: 0 } })] });
      }) })),
  });
}
const spacer = (after = 120) => new Paragraph({ children: [], spacing: { after } });

function doc(children, meta) {
  return new d.Document({
    creator: meta.author, title: meta.title, description: meta.title,
    styles: {
      default: { document: { run: { font: FONT, size: 20, color: C.text } } },
      paragraphStyles: [
        { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
          run: { font: FONT, size: 30, bold: true, color: C.head },
          paragraph: { spacing: { before: 360, after: 140 }, keepNext: true, outlineLevel: 0,
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "BFDBFE", space: 4 } } } },
        { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
          run: { font: FONT, size: 25, bold: true, color: C.head },
          paragraph: { spacing: { before: 260, after: 100 }, keepNext: true, outlineLevel: 1 } },
        { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
          run: { font: FONT, size: 22, bold: true, color: C.teal },
          paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 2 } },
      ],
    },
    numbering: { config: [
      { reference: "bullets", levels: [
        { level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } },
        { level: 1, format: LevelFormat.BULLET, text: "–", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 1000, hanging: 270 } } } }] },
      { reference: "numbers", levels: [
        { level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 300 } } } }] },
    ] },
    sections: [{
      properties: { page: { size: { width: PAGE_W, height: 15840 }, margin: { top: 1260, bottom: 1260, left: MARGIN, right: MARGIN, header: 560, footer: 560 } },
        titlePage: true },
      headers: {
        default: new Header({ children: [new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_W }],
          border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: "E5E7EB", space: 4 } },
          children: [run(meta.headerLeft, { size: 16, color: C.gray }), run("\t" + meta.headerRight, { size: 16, color: C.gray })] })] }),
        first: new Header({ children: [new Paragraph({ children: [] })] }),
      },
      footers: {
        default: new Footer({ children: [new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_W }],
          border: { top: { style: BorderStyle.SINGLE, size: 4, color: "E5E7EB", space: 4 } },
          children: [run(meta.footerLeft, { size: 16, color: C.blue }), run("\tPage ", { size: 16, color: C.gray }),
            new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: C.gray })] })] }),
        first: new Footer({ children: [new Paragraph({ children: [] })] }),
      },
      children,
    }],
  });
}

module.exports = { C, FONT, CONTENT_W, run, code, rich, p, h1, h2, h3, bullet, numbered, codeBlock, caption, img, table, spacer, doc, pageBreak, d };
