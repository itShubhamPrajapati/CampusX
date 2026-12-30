/**
 * Zero-dependency, pure-Node PDF 1.4 builder for CampusX Download Center.
 * Uses built-in Type1 Helvetica / Helvetica-Bold / Courier fonts (WinAnsiEncoding)
 * so generated documents render crisply in every PDF viewer without external binaries
 * or arbitrary HTML template parsing.
 */

const PAGE_WIDTH = 595; // A4 width in pt
const PAGE_HEIGHT = 842; // A4 height in pt
const MARGIN_X = 44;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const TOP_START_Y = 796;
const BOTTOM_LIMIT_Y = 56;

export const TEST_MODE_WATERMARK =
  'ACADEMIC DEMONSTRATION — NOT A TAX INVOICE — NO REAL PAYMENT';

export function sanitizePdfText(input) {
  if (input === null || input === undefined) return '';
  return String(input)
    .replaceAll('\u20B9', 'Rs. ')
    .replaceAll('\u2014', '-')
    .replaceAll('\u2013', '-')
    .replaceAll('\u2022', '|')
    .replaceAll('\u2192', '->')
    .replaceAll('\u2018', "'")
    .replaceAll('\u2019', "'")
    .replaceAll('\u201C', '"')
    .replaceAll('\u201D', '"')
    .replace(/[\r\t]+/g, ' ')
    .replace(/[^\x20-\x7E\n]/g, '');
}

function escapePdfString(str) {
  return sanitizePdfText(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function approxCharWidth(fontSize, bold = false) {
  return fontSize * (bold ? 0.56 : 0.51);
}

function wrapText(text, maxWidthPt, fontSize = 9.5, bold = false) {
  const cleaned = sanitizePdfText(text);
  if (!cleaned) return [];
  const maxChars = Math.max(8, Math.floor(maxWidthPt / approxCharWidth(fontSize, bold)));
  const out = [];

  for (const rawLine of cleaned.split('\n')) {
    const words = rawLine.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      if (word.length > maxChars) {
        if (current) {
          out.push(current);
          current = '';
        }
        let chunk = word;
        while (chunk.length > maxChars) {
          out.push(chunk.slice(0, maxChars));
          chunk = chunk.slice(maxChars);
        }
        current = chunk;
        continue;
      }
      const next = current ? `${current} ${word}` : word;
      if (next.length > maxChars) {
        out.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

export function formatPdfPaise(paise) {
  const safe = Number.isInteger(paise) ? paise : 0;
  const rupees = (safe / 100).toFixed(2);
  const [intPart, fracPart] = rupees.split('.');
  const formattedInt = Number(intPart).toLocaleString('en-IN');
  return fracPart === '00' ? `Rs. ${formattedInt}` : `Rs. ${formattedInt}.${fracPart}`;
}

export function formatPdfIST(value) {
  if (!value) return 'N/A';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return 'N/A';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(dt);
}

export function sanitizeDownloadFilename(name, fallback = 'campusx-document.pdf') {
  const base = String(name || '')
    .replace(/[\\/]+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);
  if (!base) return fallback;
  return base;
}

export function sendPdfResponse(res, filename, pdfBuffer) {
  const safeName = sanitizeDownloadFilename(filename, 'campusx-document.pdf');
  const finalName = safeName.toLowerCase().endsWith('.pdf') ? safeName : `${safeName}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${finalName}"`);
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(200).send(pdfBuffer);
}

export function escapeCsvCell(value) {
  const raw = sanitizePdfText(value).replace(/\n/g, ' ');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function sendCsvResponse(res, filename, headers, rows) {
  const safeName = sanitizeDownloadFilename(filename, 'campusx-export.csv');
  const finalName = safeName.toLowerCase().endsWith('.csv') ? safeName : `${safeName}.csv`;
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${finalName}"`);
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(200).send(`${lines.join('\r\n')}\r\n`);
}

class PageComposer {
  constructor(watermark) {
    this.pages = [];
    this.watermark = watermark || '';
    this.ops = [];
    this.y = TOP_START_Y;
    this.newPage();
  }

  newPage() {
    if (this.ops.length > 0) {
      this.pages.push(this.ops.join('\n'));
    }
    this.ops = [];
    this.y = TOP_START_Y;
    if (this.watermark) {
      this.drawWatermarkBanner(this.watermark);
      // Diagonal subtle background watermark text in light neutral gray
      this.ops.push('q');
      this.ops.push('0.90 0.90 0.90 rg');
      this.ops.push('0.80 0.60 -0.60 0.80 78 290 cm');
      this.ops.push(`BT /F2 20 Tf (${escapePdfString('ACADEMIC DEMO - NOT A TAX INVOICE')}) Tj ET`);
      this.ops.push('Q');
    }
  }

  ensureSpace(heightPt) {
    if (this.y - heightPt < BOTTOM_LIMIT_Y) {
      this.newPage();
    }
  }

  drawRect(x, y, w, h, fillGray = null, strokeGray = null, lineWidth = 0.6) {
    this.ops.push('q');
    this.ops.push(`${lineWidth} w`);
    if (fillGray !== null) this.ops.push(`${fillGray} g`);
    if (strokeGray !== null) this.ops.push(`${strokeGray} G`);
    this.ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`);
    if (fillGray !== null && strokeGray !== null) this.ops.push('B');
    else if (fillGray !== null) this.ops.push('f');
    else this.ops.push('S');
    this.ops.push('Q');
  }

  drawLine(x1, y1, x2, y2, gray = 0.8, width = 0.6) {
    this.ops.push('q');
    this.ops.push(`${width} w ${gray} G ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
    this.ops.push('Q');
  }

  drawText(x, y, text, { font = 'F1', size = 9.5, gray = 0.08 } = {}) {
    this.ops.push('q');
    this.ops.push(`${gray} g BT /${font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfString(text)}) Tj ET`);
    this.ops.push('Q');
  }

  drawWatermarkBanner(text) {
    const barH = 18;
    const barY = this.y - barH;
    this.drawRect(MARGIN_X, barY, CONTENT_WIDTH, barH, 0.94, 0.2, 0.6);
    this.drawText(MARGIN_X + 10, barY + 5.5, text, { font: 'F2', size: 7.4, gray: 0.1 });
    this.y = barY - 12;
  }

  drawHeader(title, subtitle, referenceId) {
    const headerH = 54;
    this.ensureSpace(headerH + 14);
    const boxY = this.y - headerH;
    this.drawRect(MARGIN_X, boxY, CONTENT_WIDTH, headerH, 0.05, null);
    this.drawText(MARGIN_X + 16, boxY + 32, 'CAMPUSX', { font: 'F2', size: 9, gray: 0.78 });
    this.drawText(MARGIN_X + 16, boxY + 14, title, { font: 'F2', size: 15.5, gray: 1.0 });
    if (referenceId) {
      const refText = String(referenceId);
      const refW = refText.length * approxCharWidth(8.5, false);
      this.drawText(MARGIN_X + CONTENT_WIDTH - 16 - refW, boxY + 32, refText, {
        font: 'F3',
        size: 8.5,
        gray: 0.9,
      });
    }
    if (subtitle) {
      this.drawText(MARGIN_X, boxY - 14, subtitle, { font: 'F1', size: 8.5, gray: 0.35 });
      this.y = boxY - 28;
    } else {
      this.y = boxY - 16;
    }
  }

  drawKeyValueGrid(rows = []) {
    const valid = rows.filter((r) => r && r.label && r.value !== undefined && r.value !== null && String(r.value).trim() !== '');
    if (valid.length === 0) return;

    const colW = (CONTENT_WIDTH - 12) / 2;
    for (let i = 0; i < valid.length; i += 2) {
      const pair = valid.slice(i, i + 2);
      const maxLines = Math.max(
        ...pair.map((item) => Math.max(1, wrapText(item.value, colW - 16, 9, true).length))
      );
      const cellH = 18 + maxLines * 11;
      this.ensureSpace(cellH + 6);
      const yBottom = this.y - cellH;

      pair.forEach((item, colIdx) => {
        const x = MARGIN_X + colIdx * (colW + 12);
        this.drawRect(x, yBottom, colW, cellH, 0.97, 0.85, 0.5);
        this.drawText(x + 8, this.y - 12, String(item.label).toUpperCase(), {
          font: 'F2',
          size: 6.8,
          gray: 0.42,
        });
        const lines = wrapText(item.value, colW - 16, 9, true);
        lines.forEach((line, lineIdx) => {
          this.drawText(x + 8, this.y - 24 - lineIdx * 11, line, {
            font: 'F2',
            size: 9,
            gray: 0.08,
          });
        });
      });

      this.y = yBottom - 7;
    }
  }

  drawSection(heading, paragraphs = []) {
    const nonEmpty = paragraphs.filter((p) => p !== null && p !== undefined && String(p).trim() !== '');
    if (nonEmpty.length === 0) return;
    this.ensureSpace(34);
    this.y -= 6;
    this.drawText(MARGIN_X, this.y - 10, heading, { font: 'F2', size: 10.5, gray: 0.05 });
    this.drawLine(MARGIN_X, this.y - 14, MARGIN_X + CONTENT_WIDTH, this.y - 14, 0.2, 0.7);
    this.y -= 24;

    for (const para of nonEmpty) {
      const lines = wrapText(para, CONTENT_WIDTH, 8.8, false);
      for (const line of lines) {
        this.ensureSpace(14);
        this.drawText(MARGIN_X, this.y - 8, line, { font: 'F1', size: 8.8, gray: 0.16 });
        this.y -= 12.5;
      }
      this.y -= 4;
    }
  }

  drawTable({ heading, columns, rows }) {
    if (!columns || columns.length === 0) return;
    this.ensureSpace(44);
    this.y -= 6;
    if (heading) {
      this.drawText(MARGIN_X, this.y - 10, heading, { font: 'F2', size: 10.5, gray: 0.05 });
      this.drawLine(MARGIN_X, this.y - 14, MARGIN_X + CONTENT_WIDTH, this.y - 14, 0.2, 0.7);
      this.y -= 22;
    }

    const totalRatio = columns.reduce((sum, col) => sum + (col.width || 1), 0);
    const widths = columns.map((col) => (CONTENT_WIDTH * (col.width || 1)) / totalRatio);

    const drawHeaderRow = () => {
      const rowH = 20;
      const yBottom = this.y - rowH;
      this.drawRect(MARGIN_X, yBottom, CONTENT_WIDTH, rowH, 0.12, 0.12, 0.5);
      let cursorX = MARGIN_X;
      columns.forEach((col, i) => {
        this.drawText(cursorX + 6, yBottom + 6.5, col.label, { font: 'F2', size: 7.4, gray: 1.0 });
        cursorX += widths[i];
      });
      this.y = yBottom;
    };

    drawHeaderRow();

    if (!rows || rows.length === 0) {
      const yBottom = this.y - 22;
      this.drawRect(MARGIN_X, yBottom, CONTENT_WIDTH, 22, 0.98, 0.85, 0.4);
      this.drawText(MARGIN_X + 8, yBottom + 7.5, 'No matching records for the selected filters.', {
        font: 'F1',
        size: 8.2,
        gray: 0.4,
      });
      this.y = yBottom - 8;
      return;
    }

    rows.forEach((row, rowIdx) => {
      const wrappedCols = columns.map((_col, ci) =>
        wrapText(row[ci] ?? '', Math.max(24, widths[ci] - 12), 7.8, false)
      );
      const maxLines = Math.max(1, ...wrappedCols.map((lines) => lines.length));
      const rowH = Math.max(19, 8 + maxLines * 10);
      if (this.y - rowH < BOTTOM_LIMIT_Y) {
        this.newPage();
        drawHeaderRow();
      }
      const yBottom = this.y - rowH;
      this.drawRect(MARGIN_X, yBottom, CONTENT_WIDTH, rowH, rowIdx % 2 === 0 ? 1.0 : 0.96, 0.88, 0.4);

      let cursorX = MARGIN_X;
      wrappedCols.forEach((lines, ci) => {
        lines.forEach((line, li) => {
          this.drawText(cursorX + 6, this.y - 11 - li * 10, line, {
            font: 'F1',
            size: 7.8,
            gray: 0.12,
          });
        });
        cursorX += widths[ci];
      });
      this.y = yBottom;
    });

    this.y -= 8;
  }

  finish(footerNote) {
    if (this.ops.length > 0) {
      this.pages.push(this.ops.join('\n'));
    }
    const generatedAt = formatPdfIST(new Date());
    const total = this.pages.length;
    return this.pages.map((content, idx) => {
      const footerOps = [];
      footerOps.push('q 0.5 w 0.78 G ' + `${MARGIN_X} 40 m ${MARGIN_X + CONTENT_WIDTH} 40 l S Q`);
      const left = sanitizePdfText(footerNote || `CampusX — Generated ${generatedAt} IST`);
      footerOps.push(`q 0.42 g BT /F1 7.2 Tf ${MARGIN_X} 28 Td (${escapePdfString(left)}) Tj ET Q`);
      const right = `Page ${idx + 1} of ${total}  |  ${generatedAt} IST`;
      const rightW = right.length * approxCharWidth(7.2, false);
      footerOps.push(
        `q 0.42 g BT /F1 7.2 Tf ${(MARGIN_X + CONTENT_WIDTH - rightW).toFixed(2)} 28 Td (${escapePdfString(right)}) Tj ET Q`
      );
      return `${content}\n${footerOps.join('\n')}`;
    });
  }
}

export function buildCampusXPdf({
  title = 'CampusX Document',
  subtitle = '',
  referenceId = '',
  watermark = '',
  metaRows = [],
  sections = [],
  tables = [],
  footerNote = '',
}) {
  const composer = new PageComposer(watermark);
  composer.drawHeader(title, subtitle, referenceId);
  if (metaRows.length > 0) {
    composer.drawKeyValueGrid(metaRows);
  }
  for (const section of sections) {
    composer.drawSection(section.heading, section.paragraphs || []);
  }
  for (const table of tables) {
    composer.drawTable(table);
  }
  const pageStreams = composer.finish(footerNote);

  // Assemble valid PDF 1.4 object table
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  // 1: Catalog, 2: Pages (placeholders updated after page creation)
  const catalogId = addObj('');
  const pagesId = addObj('');
  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const fontMonoId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');

  const pageIds = [];
  for (const stream of pageStreams) {
    const streamBuf = Buffer.from(stream, 'latin1');
    const contentId = addObj(`<< /Length ${streamBuf.length} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
        `/Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R /F3 ${fontMonoId} 0 R >> >> ` +
        `/Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  const parts = ['%PDF-1.4\n'];
  let offset = Buffer.byteLength(parts[0], 'latin1');
  const offsets = [0];

  for (let i = 0; i < objects.length; i++) {
    offsets.push(offset);
    const chunk = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    parts.push(chunk);
    offset += Buffer.byteLength(chunk, 'latin1');
  }

  const xrefOffset = offset;
  parts.push(`xref\n0 ${objects.length + 1}\n`);
  parts.push('0000000000 65535 f \n');
  for (let i = 1; i <= objects.length; i++) {
    parts.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  parts.push(
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  return Buffer.from(parts.join(''), 'latin1');
}
