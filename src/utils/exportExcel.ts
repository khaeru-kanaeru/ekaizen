import ExcelJS from 'exceljs';
import { getDefaultLogoPngDataUrl } from '../components/DefaultCompanyLogo';
import {
  FreeImageItem,
  KaizenSheetData,
  UploadedExcelTemplateMeta,
} from '../types/kaizen';
import { exportUsingUploadedTemplate } from './excelTemplateEngine';
import { computeSmartSheetLayout } from './sheetLayout';
import { formatDisplayDate } from './storage';

function hexToArgb(hex: string): string {
  const clean = hex.replace('#', '').trim().toUpperCase();
  return clean.length === 6 ? `FF${clean}` : 'FF000000';
}

function getImageExtension(dataUrl: string): 'png' | 'jpeg' {
  return dataUrl.startsWith('data:image/png') ? 'png' : 'jpeg';
}

function fitImageToBox(
  dataUrl: string,
  maxWidth: number,
  maxHeight: number
): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
      let width = maxWidth;
      let height = width / ratio;
      if (height > maxHeight) {
        height = maxHeight;
        width = height * ratio;
      }
      resolve({ width: Math.round(width), height: Math.round(height) });
    };
    img.onerror = () => resolve({ width: maxWidth, height: maxHeight });
    img.src = dataUrl;
  });
}

function sanitizeFilename(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function applyBoxBorder(
  ws: ExcelJS.Worksheet,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  borderColorArgb: string,
  style: ExcelJS.BorderStyle = 'thin'
) {
  const edge: Partial<ExcelJS.Border> = {
    style,
    color: { argb: borderColorArgb },
  };
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      const cell = ws.getCell(r, c);
      const current = cell.border || {};
      cell.border = {
        top: r === r1 ? edge : current.top,
        bottom: r === r2 ? edge : current.bottom,
        left: c === c1 ? edge : current.left,
        right: c === c2 ? edge : current.right,
      };
    }
  }
}

function buildDescriptionRichText(
  text: string,
  serifFont: string
): ExcelJS.CellRichTextValue {
  const lines = text.split('\n');
  let inRedNote = false;
  const richText: ExcelJS.RichText[] = [];

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (/^note\s*:/i.test(trimmed)) {
      inRedNote = true;
    } else if (trimmed === '') {
      inRedNote = false;
    }
    const suffix = idx < lines.length - 1 ? '\n' : '';
    richText.push({
      text: `${line}${suffix}`,
      font: {
        name: serifFont,
        size: 10,
        bold: inRedNote,
        color: { argb: inRedNote ? 'FFCC0000' : 'FF000000' },
      },
    });
  });

  return { richText };
}

async function addFreeImagesToExcel(
  wb: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  items: FreeImageItem[],
  startCol: number,
  startRow: number,
  areaWidthPx: number,
  areaHeightPx: number,
  spanCols: number,
  spanRows: number
) {
  if (items.length === 0) return;

  const sorted = [...items].sort((a, b) => (a.z || 1) - (b.z || 1));

  for (const item of sorted) {
    const imgId = wb.addImage({
      base64: item.src,
      extension: getImageExtension(item.src),
    });

    const boxW = Math.max(16, Math.round((item.w / 100) * areaWidthPx));
    const boxH = Math.max(16, Math.round((item.h / 100) * areaHeightPx));
    const ext = await fitImageToBox(item.src, boxW, boxH);

    // Center the object-contain fitted image inside the user's placed (x, y, w, h) box
    const padLeftFrac = (boxW - ext.width) / 2 / Math.max(1, areaWidthPx);
    const padTopFrac = (boxH - ext.height) / 2 / Math.max(1, areaHeightPx);

    const tlCol = startCol + (item.x / 100 + padLeftFrac) * spanCols;
    const tlRow = startRow + (item.y / 100 + padTopFrac) * spanRows;

    ws.addImage(imgId, {
      tl: { col: tlCol, row: tlRow },
      ext,
    });
  }
}

/**
 * Generates an Excel (.xlsx) Sugestion System Form matching the user's screenshot
 * identically (colors #0000CC / #D9D9D9 / #F2F2F2 / #FFFF00, white gutters,
 * solid black checked classification squares, red Note: text, blue Initial,
 * multi-image Before/After collages, and 1-page A4 Landscape print setup).
 */
export async function exportKaizenToExcel(
  data: KaizenSheetData,
  uploadedTemplate?: UploadedExcelTemplateMeta | null
): Promise<void> {
  if (uploadedTemplate) {
    await exportUsingUploadedTemplate(uploadedTemplate, data);
    return;
  }

  const theme = data.theme;
  const uiFont = theme.fontFamily;
  const serifFont = 'Times New Roman';
  const borderArgb = hexToArgb(theme.borderColor);
  const blueArgb = hexToArgb(theme.primaryBlue);
  const grayArgb = hexToArgb(theme.labelBg);
  const subGrayArgb = hexToArgb(theme.subHeaderBg);
  const titleBgArgb = hexToArgb(theme.titleBoxBg);
  const yellowArgb = hexToArgb(theme.ratingLetterBg);
  const blackArgb = 'FF000000';
  const whiteArgb = 'FFFFFFFF';

  const wb = new ExcelJS.Workbook();
  wb.creator = 'KaizenSheet';
  wb.created = new Date();

  const ws = wb.addWorksheet('Sugestion System Form', {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      printArea: 'B1:BZ76',
      horizontalCentered: true,
      verticalCentered: true,
      margins: {
        left: 0.18,
        right: 0.18,
        top: 0.18,
        bottom: 0.18,
        header: 0.08,
        footer: 0.08,
      },
    },
  });

  const layout = computeSmartSheetLayout(data);
  const colScale = layout.scaleFactor;

  // 78 columns (Col 1 = margin A, Cols 2..78 = 77 exact grid columns B..BZ)
  // Scale proportionally when content expands so exact A4 Landscape ratio is preserved!
  ws.getColumn(1).width = 1.2;
  for (let c = 2; c <= 78; c++) {
    ws.getColumn(c).width = Number((2.18 * colScale).toFixed(2));
  }

  // Row heights carefully calibrated for exact white gutters & adaptive A4 proportions
  const beforeAfterRowH = Number(
    Math.max(10.6, (layout.beforeAfterHeight * 0.88) / 25).toFixed(2)
  );
  const benchBenefitRowH = Number(
    Math.max(9.5, (layout.benchmarkBenefitHeight * 0.92) / 18).toFixed(2)
  );

  for (let r = 1; r <= 12; r++) ws.getRow(r).height = 5.2; // Banner box ~62pt
  ws.getRow(13).height = 5; // White gutter
  ws.getRow(14).height = 17;
  ws.getRow(15).height = 10;
  ws.getRow(16).height = 18;
  ws.getRow(17).height = 22;
  ws.getRow(18).height = 22;
  ws.getRow(19).height = 5; // White gutter
  ws.getRow(20).height = 19; // Name | NIK | Department | Section
  ws.getRow(21).height = 5; // White gutter
  ws.getRow(22).height = 19; // Idea Classification | Q C D S | Period
  ws.getRow(23).height = 6; // White gutter
  ws.getRow(24).height = 19; // BEFORE | AFTER
  ws.getRow(25).height = 17; // Description headers
  for (let r = 26; r <= 50; r++) ws.getRow(r).height = beforeAfterRowH; // BEFORE/AFTER body
  ws.getRow(51).height = 20; // BENCHMARK DATA | BENEFIT
  ws.getRow(52).height = 18; // QUANTITATIVE | QUALITATIVE
  for (let r = 53; r <= 70; r++) ws.getRow(r).height = benchBenefitRowH; // BENCHMARK/BENEFIT body
  ws.getRow(71).height = 6; // White gutter
  ws.getRow(72).height = 16; // Footer row 1 (Ideas Creator... / Rating Idea :)
  ws.getRow(73).height = 15; // Footer row 2 (Sign / To Standarized...)
  ws.getRow(74).height = 10; // Footer row 3
  ws.getRow(75).height = 16; // Footer row 4 (Initial / A 1 2 a b...)
  ws.getRow(76).height = 10; // Footer bottom pad

  // ================= 1. TOP BANNER BOX (B1:BZ12) =================
  if (data.bannerImage) {
    ws.mergeCells(1, 2, 12, 78);
    ws.getCell(1, 2).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: hexToArgb(theme.bannerBg) },
    };
    const imgId = wb.addImage({
      base64: data.bannerImage,
      extension: getImageExtension(data.bannerImage),
    });
    const ext = await fitImageToBox(data.bannerImage, 1080, 76);
    ws.addImage(imgId, { tl: { col: 1.2, row: 0.2 }, ext });
    applyBoxBorder(ws, 1, 2, 12, 78, borderArgb, 'thin');
  } else {
    ws.mergeCells(1, 2, 12, 12); // Logo
    ws.mergeCells(1, 13, 12, 66); // Sugestion System Form
    ws.mergeCells(1, 67, 12, 78); // Optional Doc Code

    const titleBanner = ws.getCell(1, 13);
    titleBanner.value = data.bannerTitle || 'Sugestion System Form';
    titleBanner.font = {
      name: uiFont,
      size: 24,
      bold: true,
      color: { argb: hexToArgb(theme.bannerText) },
    };
    titleBanner.alignment = { horizontal: 'center', vertical: 'middle' };

    ws.getCell(1, 67).value = data.documentCode || '';
    ws.getCell(1, 67).font = { name: uiFont, size: 9, bold: true, color: { argb: 'FF334155' } };
    ws.getCell(1, 67).alignment = { horizontal: 'right', vertical: 'middle' };

    const logoDataUrl =
      data.logoImage || (data.useDefaultLogo ? await getDefaultLogoPngDataUrl() : '');
    if (logoDataUrl) {
      const logoId = wb.addImage({
        base64: logoDataUrl,
        extension: getImageExtension(logoDataUrl),
      });
      const ext = await fitImageToBox(logoDataUrl, 72, 64);
      ws.addImage(logoId, { tl: { col: 1.35, row: 0.45 }, ext });
    }

    applyBoxBorder(ws, 1, 2, 12, 78, borderArgb, 'thin');
  }

  // ================= 2. UPPER META BLOCK (3 SEPARATE BOXES, ROWS 14-18) =================
  // Box 1: Left (Cols 2..19)
  ws.mergeCells(14, 2, 15, 10);
  ws.mergeCells(14, 11, 15, 19);
  ws.getCell(14, 2).value = 'Registration No :';
  ws.getCell(14, 2).font = { name: uiFont, size: 10, bold: true, color: { argb: blackArgb } };
  ws.getCell(14, 2).alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getCell(14, 11).value = data.registrationNo;
  ws.getCell(14, 11).font = { name: uiFont, size: 10, bold: true, color: { argb: blackArgb } };
  ws.getCell(14, 11).alignment = { horizontal: 'left', vertical: 'middle' };
  applyBoxBorder(ws, 14, 2, 15, 19, borderArgb, 'thin');

  ws.mergeCells(16, 2, 16, 19);
  const tlCell = ws.getCell(16, 2);
  tlCell.value = 'Project Timeline';
  tlCell.font = { name: uiFont, size: 10, bold: true, color: { argb: whiteArgb } };
  tlCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: blueArgb } };
  tlCell.alignment = { horizontal: 'left', vertical: 'middle' };
  applyBoxBorder(ws, 16, 2, 16, 19, borderArgb, 'thin');

  ws.mergeCells(17, 2, 17, 10);
  ws.mergeCells(17, 11, 17, 19);
  ws.getCell(17, 2).value = 'Start Date';
  ws.getCell(17, 2).font = { name: uiFont, size: 9.5, bold: true, color: { argb: blackArgb } };
  ws.getCell(17, 2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: grayArgb } };
  ws.getCell(17, 2).alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getCell(17, 11).value = formatDisplayDate(data.startDate);
  ws.getCell(17, 11).font = { name: uiFont, size: 9.5, color: { argb: blackArgb } };
  ws.getCell(17, 11).alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 17, 2, 17, 10, borderArgb, 'thin');
  applyBoxBorder(ws, 17, 11, 17, 19, borderArgb, 'thin');

  ws.mergeCells(18, 2, 18, 10);
  ws.mergeCells(18, 11, 18, 19);
  ws.getCell(18, 2).value = 'Finish Date';
  ws.getCell(18, 2).font = { name: uiFont, size: 9.5, bold: true, color: { argb: blackArgb } };
  ws.getCell(18, 2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: grayArgb } };
  ws.getCell(18, 2).alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getCell(18, 11).value = formatDisplayDate(data.finishDate);
  ws.getCell(18, 11).font = { name: uiFont, size: 9.5, color: { argb: blackArgb } };
  ws.getCell(18, 11).alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 18, 2, 18, 10, borderArgb, 'thin');
  applyBoxBorder(ws, 18, 11, 18, 19, borderArgb, 'thin');

  // Col 20 = White vertical gutter!

  // Box 2: Center Title Box (Cols 21..59, light gray #F2F2F2)
  ws.mergeCells(14, 21, 18, 59);
  const titleCell = ws.getCell(14, 21);
  titleCell.value = data.title || '(title)';
  titleCell.font = { name: uiFont, size: 15, bold: true, color: { argb: blackArgb } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: titleBgArgb } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  applyBoxBorder(ws, 14, 21, 18, 59, borderArgb, 'thin');

  // Col 60 = White vertical gutter!

  // Box 3: Right Comments & Project Area (Cols 61..78)
  ws.mergeCells(14, 61, 16, 67);
  ws.mergeCells(14, 68, 16, 78);
  const pmLbl = ws.getCell(14, 61);
  pmLbl.value = 'Comment\nPlant\nManager/ COO';
  pmLbl.font = { name: uiFont, size: 8.5, bold: true, color: { argb: whiteArgb } };
  pmLbl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: blueArgb } };
  pmLbl.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  ws.getCell(14, 68).value = data.commentPlantManager || '';
  ws.getCell(14, 68).font = { name: uiFont, size: 8.5, color: { argb: blackArgb } };
  ws.getCell(14, 68).alignment = { horizontal: 'left', vertical: 'top', wrapText: true };
  applyBoxBorder(ws, 14, 61, 16, 67, borderArgb, 'thin');
  applyBoxBorder(ws, 14, 68, 16, 78, borderArgb, 'thin');

  ws.mergeCells(17, 61, 17, 67);
  ws.mergeCells(17, 68, 17, 78);
  const jLbl = ws.getCell(17, 61);
  jLbl.value = 'Comment\nJudges';
  jLbl.font = { name: uiFont, size: 8.5, bold: true, color: { argb: whiteArgb } };
  jLbl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: blueArgb } };
  jLbl.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  ws.getCell(17, 68).value = data.commentJudges || '';
  ws.getCell(17, 68).font = { name: uiFont, size: 8.5, color: { argb: blackArgb } };
  ws.getCell(17, 68).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  applyBoxBorder(ws, 17, 61, 17, 67, borderArgb, 'thin');
  applyBoxBorder(ws, 17, 68, 17, 78, borderArgb, 'thin');

  ws.mergeCells(18, 61, 18, 67);
  ws.mergeCells(18, 68, 18, 78);
  const aLbl = ws.getCell(18, 61);
  aLbl.value = 'Project Area';
  aLbl.font = { name: uiFont, size: 9, bold: true, color: { argb: whiteArgb } };
  aLbl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: blueArgb } };
  aLbl.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getCell(18, 68).value = data.projectArea || '';
  ws.getCell(18, 68).font = { name: uiFont, size: 9.5, color: { argb: blackArgb } };
  ws.getCell(18, 68).alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 18, 61, 18, 67, borderArgb, 'thin');
  applyBoxBorder(ws, 18, 68, 18, 78, borderArgb, 'thin');

  // ================= 3. IDENTITY ROW (ROW 20 — 4 SEPARATE BOXES) =================
  const idBlocks: Array<[number, number, number, number, string, string]> = [
    [2, 10, 11, 24, 'Name', data.name],
    [26, 32, 33, 42, 'NIK', data.nik],
    [44, 50, 51, 59, 'Department', data.department],
    [61, 67, 68, 78, 'Section', data.section],
  ];
  idBlocks.forEach(([lc1, lc2, vc1, vc2, lbl, val]) => {
    ws.mergeCells(20, lc1, 20, lc2);
    ws.mergeCells(20, vc1, 20, vc2);
    const lCell = ws.getCell(20, lc1);
    lCell.value = lbl;
    lCell.font = { name: uiFont, size: 9.5, bold: true, color: { argb: blackArgb } };
    lCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: grayArgb } };
    lCell.alignment = { horizontal: 'left', vertical: 'middle' };

    const vCell = ws.getCell(20, vc1);
    vCell.value = val || '';
    vCell.font = { name: uiFont, size: 9.5, color: { argb: blackArgb } };
    vCell.alignment = { horizontal: 'center', vertical: 'middle' };

    applyBoxBorder(ws, 20, lc1, 20, lc2, borderArgb, 'thin');
    applyBoxBorder(ws, 20, vc1, 20, vc2, borderArgb, 'thin');
  });

  // ================= 4. IDEA CLASSIFICATION ROW (ROW 22 — SOLID BLACK SQUARES + PERIOD) =================
  ws.mergeCells(22, 2, 22, 10);
  const icCell = ws.getCell(22, 2);
  icCell.value = 'Idea Classification';
  icCell.font = { name: uiFont, size: 9.5, bold: true, color: { argb: blackArgb } };
  icCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: grayArgb } };
  icCell.alignment = { horizontal: 'left', vertical: 'middle' };
  applyBoxBorder(ws, 22, 2, 22, 10, borderArgb, 'thin');

  const clsBoxes: Array<[number, number, number, number, string, boolean]> = [
    [12, 13, 15, 23, 'Quality', data.classification.quality],
    [25, 26, 28, 38, 'Cost', data.classification.cost],
    [40, 41, 43, 50, 'Delivery', data.classification.delivery],
    [52, 53, 55, 59, 'Safety', data.classification.safety],
  ];
  clsBoxes.forEach(([bc1, bc2, lc1, lc2, lbl, checked]) => {
    ws.mergeCells(22, bc1, 22, bc2);
    const box = ws.getCell(22, bc1);
    if (checked) {
      box.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: blackArgb } };
    }
    applyBoxBorder(ws, 22, bc1, 22, bc2, borderArgb, 'thin');

    ws.mergeCells(22, lc1, 22, lc2);
    const lCell = ws.getCell(22, lc1);
    lCell.value = lbl;
    lCell.font = { name: uiFont, size: 9.5, color: { argb: blackArgb } };
    lCell.alignment = { horizontal: 'center', vertical: 'middle' };
    applyBoxBorder(ws, 22, lc1, 22, lc2, borderArgb, 'thin');
  });

  // Period
  ws.mergeCells(22, 61, 22, 67);
  ws.mergeCells(22, 68, 22, 78);
  const pLbl = ws.getCell(22, 61);
  pLbl.value = 'Period';
  pLbl.font = { name: uiFont, size: 9.5, bold: true, color: { argb: blackArgb } };
  pLbl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: grayArgb } };
  pLbl.alignment = { horizontal: 'left', vertical: 'middle' };
  const pVal = ws.getCell(22, 68);
  pVal.value = data.period || '';
  pVal.font = { name: uiFont, size: 9.5, color: { argb: blackArgb } };
  pVal.alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 22, 61, 22, 67, borderArgb, 'thin');
  applyBoxBorder(ws, 22, 68, 22, 78, borderArgb, 'thin');

  // ================= 5. BEFORE & AFTER (ROWS 24-50) =================
  // Split at Col 39/40 (~49.2% / 50.8%)
  ws.mergeCells(24, 2, 24, 39);
  const beforeHdr = ws.getCell(24, 2);
  beforeHdr.value = 'BEFORE';
  beforeHdr.font = {
    name: uiFont,
    size: 11.5,
    bold: true,
    color: { argb: hexToArgb(theme.beforeHeaderText) },
  };
  beforeHdr.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: hexToArgb(theme.beforeHeaderBg) },
  };
  beforeHdr.alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 24, 2, 24, 39, borderArgb, 'thin');

  ws.mergeCells(24, 40, 24, 78);
  const afterHdr = ws.getCell(24, 40);
  afterHdr.value = 'AFTER';
  afterHdr.font = {
    name: uiFont,
    size: 11.5,
    bold: true,
    color: { argb: hexToArgb(theme.afterHeaderText) },
  };
  afterHdr.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: hexToArgb(theme.afterHeaderBg) },
  };
  afterHdr.alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 24, 40, 24, 78, borderArgb, 'thin');

  // BEFORE Photo (B25:X50) & Description (Y25:AM50)
  ws.mergeCells(25, 2, 50, 24);
  applyBoxBorder(ws, 25, 2, 50, 24, borderArgb, 'thin');

  ws.mergeCells(25, 25, 25, 39);
  const bDescH = ws.getCell(25, 25);
  bDescH.value = 'Description';
  bDescH.font = { name: serifFont, size: 10, bold: true, color: { argb: blackArgb } };
  bDescH.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: subGrayArgb } };
  bDescH.alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 25, 25, 25, 39, borderArgb, 'thin');

  ws.mergeCells(26, 25, 50, 39);
  const bDescB = ws.getCell(26, 25);
  bDescB.value = buildDescriptionRichText(data.beforeDescription || '', serifFont);
  bDescB.alignment = { horizontal: 'justify', vertical: 'top', wrapText: true };
  applyBoxBorder(ws, 26, 25, 50, 39, borderArgb, 'thin');

  // AFTER Photo (AN25:BI50) & Description (BJ25:BZ50)
  ws.mergeCells(25, 40, 50, 61);
  applyBoxBorder(ws, 25, 40, 50, 61, borderArgb, 'thin');

  ws.mergeCells(25, 62, 25, 78);
  const aDescH = ws.getCell(25, 62);
  aDescH.value = 'Description';
  aDescH.font = { name: serifFont, size: 10, bold: true, color: { argb: blackArgb } };
  aDescH.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: subGrayArgb } };
  aDescH.alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 25, 62, 25, 78, borderArgb, 'thin');

  ws.mergeCells(26, 62, 50, 78);
  const aDescB = ws.getCell(26, 62);
  aDescB.value = buildDescriptionRichText(data.afterDescription || '', serifFont);
  aDescB.alignment = { horizontal: 'justify', vertical: 'top', wrapText: true };
  applyBoxBorder(ws, 26, 62, 50, 78, borderArgb, 'thin');

  // Embed free-positioned & resized BEFORE & AFTER images matching user's exact layout
  const collageHeightPx = Math.round((beforeAfterRowH * 25) * 1.18);
  await addFreeImagesToExcel(
    wb,
    ws,
    data.beforeImageItems,
    1,
    24,
    Math.round(350 * colScale),
    collageHeightPx,
    23,
    26
  );
  await addFreeImagesToExcel(
    wb,
    ws,
    data.afterImageItems,
    39,
    24,
    Math.round(340 * colScale),
    collageHeightPx,
    22,
    26
  );

  // ================= 6. BENCHMARK DATA & BENEFIT (ROWS 51-70) =================
  ws.mergeCells(51, 2, 51, 39);
  const bmHdr = ws.getCell(51, 2);
  bmHdr.value = 'BENCHMARK DATA';
  bmHdr.font = {
    name: serifFont,
    size: 11,
    bold: true,
    color: { argb: hexToArgb(theme.benchmarkHeaderText) },
  };
  bmHdr.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: hexToArgb(theme.benchmarkHeaderBg) },
  };
  bmHdr.alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 51, 2, 51, 39, borderArgb, 'thin');

  ws.mergeCells(51, 40, 51, 78);
  const bfHdr = ws.getCell(51, 40);
  bfHdr.value = 'BENEFIT';
  bfHdr.font = {
    name: serifFont,
    size: 11,
    bold: true,
    color: { argb: hexToArgb(theme.benefitHeaderText) },
  };
  bfHdr.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: hexToArgb(theme.benefitHeaderBg) },
  };
  bfHdr.alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 51, 40, 51, 78, borderArgb, 'thin');

  const quadBlocks: Array<[number, number, string, string]> = [
    [2, 24, 'QUANTITATIVE', data.benchmarkQuantitativeText],
    [25, 39, 'QUALITATIVE', data.benchmarkQualitativeText],
    [40, 61, 'QUANTITATIVE', data.benefitQuantitativeText],
    [62, 78, 'QUALITATIVE', data.benefitQualitativeText],
  ];
  quadBlocks.forEach(([c1, c2, lbl, body]) => {
    ws.mergeCells(52, c1, 52, c2);
    const h = ws.getCell(52, c1);
    h.value = lbl;
    h.font = { name: uiFont, size: 9.5, bold: true, color: { argb: blackArgb } };
    h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: grayArgb } };
    h.alignment = { horizontal: 'center', vertical: 'middle' };
    applyBoxBorder(ws, 52, c1, 52, c2, borderArgb, 'thin');

    ws.mergeCells(53, c1, 70, c2);
    const b = ws.getCell(53, c1);
    const bodyText = body || '';
    const hasFormulaLines = bodyText
      .split('\n')
      .some((l) => /^=/.test(l.trim()));
    b.value = bodyText;
    b.font = { name: serifFont, size: 10, color: { argb: blackArgb } };
    b.alignment = {
      horizontal: lbl === 'QUALITATIVE' || !hasFormulaLines ? 'justify' : 'left',
      vertical: 'top',
      wrapText: true,
    };
    applyBoxBorder(ws, 53, c1, 70, c2, borderArgb, 'thin');
  });

  // ================= 7. FOOTER BOX: APPROVALS & RATING IDEA (ROWS 72-76) =================
  applyBoxBorder(ws, 72, 2, 76, 78, borderArgb, 'thin');

  const approvalBoxes: Array<{
    lblCol: number;
    boxC1: number;
    boxC2: number;
    label: string;
    key: keyof KaizenSheetData['approvals'];
  }> = [
    { lblCol: 2, boxC1: 5, boxC2: 9, label: 'Ideas Creator', key: 'ideasCreator' },
    { lblCol: 11, boxC1: 14, boxC2: 18, label: 'Direct Superior', key: 'directSuperior' },
    { lblCol: 20, boxC1: 23, boxC2: 27, label: 'Dept. Head', key: 'deptHead' },
    { lblCol: 29, boxC1: 32, boxC2: 38, label: 'Plant Manager', key: 'plantManager' },
  ];

  for (const role of approvalBoxes) {
    const entry = data.approvals[role.key];

    ws.mergeCells(72, role.lblCol, 72, role.boxC2);
    ws.getCell(72, role.lblCol).value = role.label;
    ws.getCell(72, role.lblCol).font = { name: uiFont, size: 9.5, color: { argb: blackArgb } };
    ws.getCell(72, role.lblCol).alignment = { horizontal: 'left', vertical: 'middle' };

    ws.mergeCells(73, role.lblCol, 73, role.boxC1 - 1);
    ws.getCell(73, role.lblCol).value = 'Sign :';
    ws.getCell(73, role.lblCol).font = { name: uiFont, size: 9, color: { argb: blackArgb } };
    ws.getCell(73, role.lblCol).alignment = { horizontal: 'left', vertical: 'middle' };

    ws.mergeCells(73, role.boxC1, 74, role.boxC2);
    ws.getCell(73, role.boxC1).value = entry.signImage ? '' : entry.signText || '';
    ws.getCell(73, role.boxC1).font = { name: uiFont, size: 9, italic: true, color: { argb: blackArgb } };
    ws.getCell(73, role.boxC1).alignment = { horizontal: 'center', vertical: 'middle' };
    applyBoxBorder(ws, 73, role.boxC1, 74, role.boxC2, borderArgb, 'thin');

    if (entry.signImage) {
      const signImgId = wb.addImage({
        base64: entry.signImage,
        extension: getImageExtension(entry.signImage),
      });
      const ext = await fitImageToBox(entry.signImage, 76, 26);
      ws.addImage(signImgId, { tl: { col: role.boxC1 - 0.8, row: 72.15 }, ext });
    }

    ws.mergeCells(75, role.lblCol, 75, role.boxC1 - 1);
    ws.getCell(75, role.lblCol).value = 'Initial :';
    ws.getCell(75, role.lblCol).font = { name: uiFont, size: 9, color: { argb: blackArgb } };
    ws.getCell(75, role.lblCol).alignment = { horizontal: 'left', vertical: 'middle' };

    ws.mergeCells(75, role.boxC1, 75, role.boxC2);
    const iCell = ws.getCell(75, role.boxC1);
    iCell.value = entry.initial || '';
    iCell.font = {
      name: uiFont,
      size: 9.5,
      bold: true,
      color: { argb: hexToArgb(theme.initialTextColor) },
    };
    iCell.alignment = { horizontal: 'center', vertical: 'middle' };
    applyBoxBorder(ws, 75, role.boxC1, 75, role.boxC2, borderArgb, 'thin');
  }

  // Right: Rating Idea : (Cols 40..78)
  ws.mergeCells(72, 40, 72, 78);
  const rTitle = ws.getCell(72, 40);
  rTitle.value = 'Rating Idea :';
  rTitle.font = { name: uiFont, size: 11, color: { argb: blackArgb } };
  rTitle.alignment = { horizontal: 'center', vertical: 'middle' };

  const ratingGroups: Array<{
    title: string;
    startCol: number;
    codes: string[];
    selected: string[];
  }> = [
    {
      title: 'To Standarized',
      startCol: 41,
      codes: ['A', '1', '2', 'a', 'b'],
      selected: data.rating.toStandarized,
    },
    {
      title: 'To Improve',
      startCol: 51,
      codes: ['B', '1', '2', 'a', 'b'],
      selected: data.rating.toImprove,
    },
    {
      title: 'To Create',
      startCol: 61,
      codes: ['C', '1', '2', 'a', 'b'],
      selected: data.rating.toCreate,
    },
  ];

  ratingGroups.forEach((grp) => {
    ws.mergeCells(73, grp.startCol, 73, grp.startCol + 8);
    const gHdr = ws.getCell(73, grp.startCol);
    gHdr.value = grp.title;
    gHdr.font = { name: uiFont, size: 9, color: { argb: blackArgb } };
    gHdr.alignment = { horizontal: 'center', vertical: 'middle' };

    grp.codes.forEach((code, idx) => {
      const c1 = grp.startCol + idx * 2;
      const c2 = idx === 4 ? c1 : c1 + 1;
      if (c2 > c1) ws.mergeCells(75, c1, 75, c2);
      const cell = ws.getCell(75, c1);
      const isLetter = idx === 0;
      const isSelected = grp.selected.includes(code);
      cell.value = code;
      cell.font = {
        name: uiFont,
        size: 9.5,
        bold: isLetter || isSelected,
        color: { argb: isSelected ? hexToArgb(theme.ratingActiveText) : blackArgb },
      };
      if (isSelected) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: hexToArgb(theme.ratingActiveBg) },
        };
      } else if (isLetter) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: yellowArgb },
        };
      }
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      applyBoxBorder(ws, 75, c1, 75, c2, borderArgb, 'thin');
    });
  });

  // Initial & Paraf
  ws.mergeCells(73, 71, 73, 77);
  ws.getCell(73, 71).value = 'Initial & Paraf';
  ws.getCell(73, 71).font = { name: uiFont, size: 9, color: { argb: blackArgb } };
  ws.getCell(73, 71).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(75, 71, 75, 77);
  ws.getCell(75, 71).value = data.rating.initialParaf || '';
  ws.getCell(75, 71).font = { name: uiFont, size: 9.5, bold: true, color: { argb: blackArgb } };
  ws.getCell(75, 71).alignment = { horizontal: 'center', vertical: 'middle' };
  applyBoxBorder(ws, 75, 71, 75, 77, borderArgb, 'thin');

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const slug = sanitizeFilename(data.registrationNo || data.title || 'Sugestion_System_Form');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Sugestion_System_Form_${slug}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
