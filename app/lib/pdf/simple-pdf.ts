/**
 * A small PDF of plain text, made on the server with no library: A4 pages,
 * the PDF's own Helvetica (nothing to embed), a coloured band, headings,
 * paragraphs wrapped to the page and small print. Enough for a one-page
 * document like a school's agreement (`~/lib/payments/agreement.ts`); a
 * picture or a table needs a real library.
 *
 * Text is WinAnsi (Latin-1 plus curly quotes and the like): a character
 * outside it prints as "?". Line breaks are measured with Helvetica's own
 * widths, so wrapping matches what a reader draws.
 */

export type PdfBlock =
  | { kind: "title"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "para"; text: string }
  | { kind: "bullet"; text: string }
  | { kind: "small"; text: string }
  | { kind: "rule" }
  | { kind: "space"; points: number };

export type PdfDocument = {
  /** The document's title (its properties, the tab a viewer shows). */
  title: string;
  /** The band's words, top left on each page. */
  band: string;
  /** The band's colour, `#rrggbb`. */
  bandColor: string;
  blocks: PdfBlock[];
  /** Small print at the foot of each page. */
  footer: string;
};

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 56;
const TEXT_W = PAGE_W - MARGIN * 2;
const BAND_H = 44;

// Helvetica and Helvetica-Bold advance widths (1/1000 em) for 32..126,
// from Adobe's AFM files.
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278,
  278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584,
  584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556,
  833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
  278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222,
  500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500,
  500, 334, 260, 334, 584,
];
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278,
  278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584,
  584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611,
  833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333,
  278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278,
  556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556,
  500, 389, 280, 389, 584,
];

/** Unicode to WinAnsi for the few characters outside Latin-1 we may meet. */
const WIN_ANSI: Record<string, number> = {
  "€": 0x80,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "•": 0x95,
  "–": 0x96,
  "—": 0x97,
  "…": 0x85,
};

/** One character as a WinAnsi byte ("?" when it has none). */
function ansi(ch: string): number {
  const mapped = WIN_ANSI[ch];
  if (mapped !== undefined) return mapped;
  const code = ch.codePointAt(0) ?? 63;
  if ((code >= 32 && code <= 126) || (code >= 0xa0 && code <= 0xff)) {
    return code;
  }
  return 63;
}

function widthOf(text: string, size: number, bold: boolean) {
  const table = bold ? BOLD : REGULAR;
  let units = 0;
  for (const ch of text) {
    const code = ansi(ch);
    units += code >= 32 && code <= 126 ? (table[code - 32] ?? 556) : 556;
  }
  return (units / 1000) * size;
}

/** Words to lines that fit `width` (a word longer than a line stands alone). */
export function wrap(
  text: string,
  width: number,
  size: number,
  bold = false,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && widthOf(next, size, bold) > width) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** A string literal in a content stream, as WinAnsi bytes. */
function literal(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ansi(ch);
    const c = String.fromCharCode(code);
    out += c === "(" || c === ")" || c === "\\" ? `\\${c}` : c;
  }
  return `(${out})`;
}

function rgb(hex: string): string {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  const part = (shift: number) => (((n >> shift) & 255) / 255).toFixed(3);
  return `${part(16)} ${part(8)} ${part(0)}`;
}

const STYLE = {
  title: {
    size: 20,
    lead: 26,
    bold: true,
    gap: 10,
    color: "0.043 0.051 0.071",
  },
  heading: {
    size: 13,
    lead: 18,
    bold: true,
    gap: 6,
    color: "0.043 0.051 0.071",
  },
  para: { size: 11, lead: 16, bold: false, gap: 8, color: "0.169 0.184 0.220" },
  bullet: {
    size: 11,
    lead: 16,
    bold: false,
    gap: 4,
    color: "0.169 0.184 0.220",
  },
  small: { size: 9, lead: 13, bold: false, gap: 6, color: "0.361 0.388 0.439" },
} as const;

/** Lays the blocks out on pages: each page's content stream. */
function layout(doc: PdfDocument): string[] {
  const pages: string[][] = [];
  let ops: string[] = [];
  let y = 0;
  const newPage = () => {
    ops = [];
    pages.push(ops);
    // The band across the top, its words in white.
    ops.push(
      `${rgb(doc.bandColor)} rg 0 ${PAGE_H - BAND_H} ${PAGE_W} ${BAND_H} re f`,
    );
    ops.push(
      `BT 1 1 1 rg /F2 12 Tf ${MARGIN} ${PAGE_H - BAND_H + 16} Td ${literal(doc.band)} Tj ET`,
    );
    // The footer.
    for (const [i, line] of wrap(doc.footer, TEXT_W, 8).entries()) {
      ops.push(
        `BT 0.361 0.388 0.439 rg /F1 8 Tf ${MARGIN} ${36 - i * 11} Td ${literal(line)} Tj ET`,
      );
    }
    y = PAGE_H - BAND_H - 40;
  };
  newPage();
  const bottom = 64;
  for (const block of doc.blocks) {
    if (block.kind === "space") {
      y -= block.points;
      continue;
    }
    if (block.kind === "rule") {
      if (y - 20 < bottom) newPage();
      y -= 6;
      ops.push(
        `0.894 0.902 0.922 RG 0.8 w ${MARGIN} ${y} m ${PAGE_W - MARGIN} ${y} l S`,
      );
      y -= 16;
      continue;
    }
    const style = STYLE[block.kind];
    const indent = block.kind === "bullet" ? 14 : 0;
    const lines = wrap(block.text, TEXT_W - indent, style.size, style.bold);
    for (const [i, line] of lines.entries()) {
      if (y - style.lead < bottom) newPage();
      y -= style.lead;
      const font = style.bold ? "/F2" : "/F1";
      if (block.kind === "bullet" && i === 0) {
        ops.push(
          `BT ${style.color} rg ${font} ${style.size} Tf ${MARGIN} ${y} Td ${literal("•")} Tj ET`,
        );
      }
      ops.push(
        `BT ${style.color} rg ${font} ${style.size} Tf ${MARGIN + indent} ${y} Td ${literal(line)} Tj ET`,
      );
    }
    y -= style.gap;
  }
  return pages.map((p) => p.join("\n"));
}

/** The document as PDF bytes. */
export function renderPdf(doc: PdfDocument): Uint8Array<ArrayBuffer> {
  const streams = layout(doc);
  // Objects: 1 catalog, 2 pages, 3 Helvetica, 4 Helvetica-Bold, 5 info,
  // then a page and its content stream for each page.
  const objects: string[] = [];
  const pageIds = streams.map((_, i) => 6 + i * 2);
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  objects[3] =
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] =
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  objects[5] = `<< /Title ${literal(doc.title)} /Producer (DriveRush) >>`;
  streams.forEach((stream, i) => {
    const pageId = 6 + i * 2;
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageId + 1} 0 R >>`;
    objects[pageId + 1] =
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  // Every character is one byte (WinAnsi), so string offsets are byte offsets.
  let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = out.length;
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    out += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}
