import { Asset } from 'expo-asset';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb } from 'pdf-lib/dist/pdf-lib.esm.js';
import type { PDFFont, PDFImage, PDFPage } from 'pdf-lib';

import type { WorkoutPdfBlock, WorkoutPdfDocument, WorkoutPdfItem } from '@/lib/workoutPdfContent';

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 42;
const MARGIN_BOTTOM = 46;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const PINK = rgb(0.761, 0.231, 0.4);
const CYAN = rgb(0, 0.722, 0.831);
const INK = rgb(0.12, 0.14, 0.18);
const MUTED = rgb(0.38, 0.42, 0.48);
const LINE = rgb(0.9, 0.91, 0.93);
const HEAD = rgb(0.95, 0.96, 0.97);
const WHITE = rgb(1, 1, 1);

interface PdfFonts {
  brand: PDFFont;
  display: PDFFont;
  regular: PDFFont;
  semibold: PDFFont;
  bold: PDFFont;
}

interface DrawState {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  fonts: PdfFonts;
  logo: PDFImage;
  pageNumber: number;
  document: WorkoutPdfDocument;
}

async function loadAssetBytes(moduleId: number) {
  const asset = Asset.fromModule(moduleId);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  const response = await fetch(uri);
  if (!response.ok) throw new Error('No se pudo cargar un recurso del PDF.');
  return new Uint8Array(await response.arrayBuffer());
}

function canDraw(font: PDFFont, text: string, size: number) {
  try {
    font.widthOfTextAtSize(text, size);
    return true;
  } catch {
    return false;
  }
}

function fontFor(preferred: PDFFont, fallback: PDFFont, text: string, size: number) {
  return canDraw(preferred, text, size) ? preferred : fallback;
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0] ?? '';
    for (const word of words.slice(1)) {
      const next = `${current} ${word}`;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next;
      else {
        lines.push(current);
        current = word;
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawFooter(state: DrawState) {
  state.page.drawLine({
    start: { x: MARGIN_X, y: 32 },
    end: { x: PAGE_WIDTH - MARGIN_X, y: 32 },
    thickness: 1.2,
    color: PINK,
  });
  const label = `${state.pageNumber}`;
  const width = state.fonts.semibold.widthOfTextAtSize(label, 8);
  state.page.drawText(label, {
    x: PAGE_WIDTH - MARGIN_X - width,
    y: 18,
    size: 8,
    font: state.fonts.semibold,
    color: MUTED,
  });
}

function drawContinuationHeader(state: DrawState) {
  state.page.drawImage(state.logo, {
    x: MARGIN_X,
    y: PAGE_HEIGHT - 40,
    width: 22,
    height: 22,
  });
  const brand = `TRAINING PROGLINE / ${state.document.programName}`.toUpperCase();
  state.page.drawText(brand, {
    x: MARGIN_X + 28,
    y: PAGE_HEIGHT - 34,
    size: 9,
    font: fontFor(state.fonts.brand, state.fonts.bold, brand, 9),
    color: PINK,
  });
  state.y = PAGE_HEIGHT - 56;
}

function addPage(state: DrawState) {
  drawFooter(state);
  state.page = state.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  state.pageNumber += 1;
  drawContinuationHeader(state);
}

function ensureSpace(state: DrawState, height: number) {
  if (state.y - height >= MARGIN_BOTTOM) return;
  addPage(state);
}

function drawLines(
  state: DrawState,
  lines: string[],
  options: {
    font: PDFFont;
    size: number;
    color: ReturnType<typeof rgb>;
    x?: number;
    lineHeight: number;
    maxWidth?: number;
  },
) {
  const x = options.x ?? MARGIN_X;
  for (const line of lines) {
    ensureSpace(state, options.lineHeight);
    if (line) {
      const font = fontFor(options.font, state.fonts.regular, line, options.size);
      state.page.drawText(line, {
        x,
        y: state.y - options.size,
        size: options.size,
        font,
        color: options.color,
      });
    }
    state.y -= options.lineHeight;
  }
}

function drawHeader(state: DrawState) {
  state.page.drawImage(state.logo, {
    x: MARGIN_X,
    y: PAGE_HEIGHT - 62,
    width: 34,
    height: 34,
  });

  const brand = `TRAINING PROGLINE / ${state.document.programName}`.toUpperCase();
  state.page.drawText(brand, {
    x: MARGIN_X + 42,
    y: PAGE_HEIGHT - 50,
    size: 11,
    font: fontFor(state.fonts.brand, state.fonts.bold, brand, 11),
    color: PINK,
  });

  state.y = PAGE_HEIGHT - 86;
  const title = state.document.title.toUpperCase();
  const titleFont = fontFor(state.fonts.display, state.fonts.bold, title, 22);
  drawLines(state, wrapText(title, titleFont, 22, CONTENT_WIDTH), {
    font: state.fonts.display,
    size: 22,
    color: INK,
    lineHeight: 26,
  });

  const meta = [state.document.dateLabel, state.document.duration].filter(Boolean).join('  |  ');
  if (meta) {
    state.y -= 2;
    drawLines(state, [meta.toUpperCase()], {
      font: state.fonts.regular,
      size: 9,
      color: MUTED,
      lineHeight: 14,
    });
  }
  state.y -= 10;
}

function splitHeadingTiming(timing: string) {
  const short: string[] = [];
  const cues: string[] = [];
  for (const part of timing.split('·').map((item) => item.trim()).filter(Boolean)) {
    if (part.length > 28 || /[:.!?]/.test(part)) cues.push(part);
    else short.push(part);
  }
  return { timing: short.join(' · '), cues };
}

function blockHeading(index: number, block: WorkoutPdfBlock, sectionTitle: string) {
  const number = String(index).padStart(2, '0');
  const title = (block.title || block.label || sectionTitle).toUpperCase();
  const timing = splitHeadingTiming(block.timing).timing;
  return `${number} / ${title}${timing ? `  ·  ${timing}` : ''}`;
}

function tableColumns(items: WorkoutPdfItem[]) {
  const hasLoad = items.some((item) => item.load);
  const columns = [
    { key: 'name' as const, label: 'Ejercicio', width: hasLoad ? 0.46 : 0.62 },
    { key: 'work' as const, label: 'Trabajo', width: hasLoad ? 0.28 : 0.38 },
  ];
  if (hasLoad) columns.push({ key: 'load' as const, label: 'Carga', width: 0.26 });
  return columns;
}

function drawTable(state: DrawState, items: WorkoutPdfItem[]) {
  const columns = tableColumns(items);
  const rowPad = 6;
  const fontSize = 9;

  const drawHeaderRow = () => {
    ensureSpace(state, 24);
    const top = state.y;
    state.page.drawRectangle({
      x: MARGIN_X,
      y: top - 20,
      width: CONTENT_WIDTH,
      height: 20,
      color: HEAD,
    });
    let x = MARGIN_X + 8;
    for (const column of columns) {
      state.page.drawText(column.label, {
        x,
        y: top - 14,
        size: 8,
        font: state.fonts.semibold,
        color: MUTED,
      });
      x += CONTENT_WIDTH * column.width;
    }
    state.page.drawLine({
      start: { x: MARGIN_X, y: top - 20 },
      end: { x: MARGIN_X + CONTENT_WIDTH, y: top - 20 },
      thickness: 1.4,
      color: PINK,
    });
    state.y = top - 20;
  };

  drawHeaderRow();

  for (const item of items) {
    const cells = columns.map((column) => {
      const value = item[column.key] || '—';
      const width = CONTENT_WIDTH * column.width - 12;
      return wrapText(value, state.fonts.regular, fontSize, width);
    });
    const lines = Math.max(...cells.map((cell) => cell.length), 1);
    const rowHeight = lines * 12 + rowPad * 2;
    if (state.y - rowHeight < MARGIN_BOTTOM) {
      addPage(state);
      drawHeaderRow();
    }

    const top = state.y;
    let x = MARGIN_X + 8;
    cells.forEach((cellLines, columnIndex) => {
      cellLines.forEach((line, lineIndex) => {
        const font = columnIndex === 0 ? state.fonts.semibold : state.fonts.regular;
        state.page.drawText(line, {
          x,
          y: top - rowPad - 9 - lineIndex * 12,
          size: fontSize,
          font: fontFor(font, state.fonts.regular, line, fontSize),
          color: INK,
        });
      });
      x += CONTENT_WIDTH * columns[columnIndex].width;
    });
    state.y = top - rowHeight;
    state.page.drawLine({
      start: { x: MARGIN_X, y: state.y },
      end: { x: MARGIN_X + CONTENT_WIDTH, y: state.y },
      thickness: 0.4,
      color: LINE,
    });
  }
  state.y -= 8;
}

function drawBlock(state: DrawState, index: number, block: WorkoutPdfBlock, sectionTitle: string) {
  const heading = blockHeading(index, block, sectionTitle);
  const headingFont = fontFor(state.fonts.bold, state.fonts.semibold, heading, 11);
  ensureSpace(state, 28);
  drawLines(state, wrapText(heading, headingFont, 11, CONTENT_WIDTH), {
    font: state.fonts.bold,
    size: 11,
    color: PINK,
    lineHeight: 15,
  });
  state.y -= 2;

  if (block.label && block.title && block.label.toLowerCase() !== block.title.toLowerCase()) {
    drawLines(state, [block.label.toUpperCase()], {
      font: state.fonts.semibold,
      size: 8,
      color: CYAN,
      lineHeight: 12,
    });
  }

  for (const cue of [...splitHeadingTiming(block.timing).cues, ...block.cues]) {
    drawLines(state, wrapText(cue, state.fonts.regular, 9.5, CONTENT_WIDTH), {
      font: state.fonts.regular,
      size: 9.5,
      color: INK,
      lineHeight: 13,
    });
  }
  if (block.cues.length > 0) state.y -= 4;

  if (block.items.length > 0) drawTable(state, block.items);

  for (const note of block.notes) {
    const text = note.startsWith('•') || note.startsWith('*') ? note.replace(/^•\s*/, '* ') : `* ${note}`;
    drawLines(state, wrapText(text, state.fonts.regular, 9, CONTENT_WIDTH), {
      font: state.fonts.regular,
      size: 9,
      color: INK,
      lineHeight: 12,
    });
  }

  state.y -= 10;
}

/** Ficha del entreno con el formato de sesión y la marca Training ProgLine. */
export async function buildWorkoutPdf(document: WorkoutPdfDocument) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);

  const [brandBytes, displayBytes, regularBytes, semiboldBytes, boldBytes, logoBytes] = await Promise.all([
    loadAssetBytes(require('../assets/fonts/Orbitron_900Black.ttf')),
    loadAssetBytes(require('../assets/fonts/Rajdhani_700Bold.ttf')),
    loadAssetBytes(require('../assets/fonts/Inter_400Regular.ttf')),
    loadAssetBytes(require('../assets/fonts/Inter_600SemiBold.ttf')),
    loadAssetBytes(require('../assets/fonts/Inter_700Bold.ttf')),
    loadAssetBytes(require('../assets/icon.png')),
  ]);

  const fonts: PdfFonts = {
    brand: await pdf.embedFont(brandBytes, { subset: false }),
    display: await pdf.embedFont(displayBytes, { subset: false }),
    regular: await pdf.embedFont(regularBytes, { subset: false }),
    semibold: await pdf.embedFont(semiboldBytes, { subset: false }),
    bold: await pdf.embedFont(boldBytes, { subset: false }),
  };
  const logo = await pdf.embedPng(logoBytes);
  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  page.drawRectangle({ x: 0, y: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, color: WHITE });

  const state: DrawState = {
    doc: pdf,
    page,
    y: PAGE_HEIGHT,
    fonts,
    logo,
    pageNumber: 1,
    document,
  };

  drawHeader(state);

  const blocks = document.sections.flatMap((section) =>
    section.blocks.map((block) => ({ block, sectionTitle: section.title })),
  );

  if (blocks.length === 0) {
    drawLines(state, ['Esta sesión todavía no tiene bloques escritos.'], {
      font: fonts.regular,
      size: 10,
      color: MUTED,
      lineHeight: 14,
    });
  }

  blocks.forEach((entry, index) => {
    drawBlock(state, index + 1, entry.block, entry.sectionTitle);
  });

  drawFooter(state);
  pdf.setTitle(document.title);
  pdf.setAuthor('Training ProgLine');
  pdf.setSubject(document.programName);
  return pdf.save();
}
