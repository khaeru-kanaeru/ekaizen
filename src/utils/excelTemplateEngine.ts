import ExcelJS from 'exceljs';
import {
  KaizenSheetData,
  SheetThemeConfig,
  UploadedExcelTemplateMeta,
} from '../types/kaizen';
import { formatDisplayDate } from './storage';

// Standard Office theme palette fallback when Excel stores theme index instead of direct ARGB
const OFFICE_THEME_HEX: Record<number, string> = {
  0: '#FFFFFF',
  1: '#000000',
  2: '#E7E6E6',
  3: '#44546A',
  4: '#4472C4',
  5: '#ED7D31',
  6: '#A5A5A5',
  7: '#FFC000',
  8: '#5B9BD5',
  9: '#70AD47',
};

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function excelColorToHex(
  color?: Partial<ExcelJS.Color>
): string | null {
  if (!color) return null;
  if (color.argb && color.argb.length >= 6) {
    const hex6 = color.argb.length === 8 ? color.argb.slice(2) : color.argb;
    return `#${hex6.toUpperCase()}`;
  }
  if (typeof color.theme === 'number' && OFFICE_THEME_HEX[color.theme]) {
    return OFFICE_THEME_HEX[color.theme];
  }
  return null;
}

function getCellText(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val == null) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number') return String(val);
  if (typeof val === 'object' && 'richText' in val && Array.isArray(val.richText)) {
    return val.richText.map((r) => r.text).join('').trim();
  }
  if (typeof val === 'object' && 'result' in val && val.result != null) {
    return String(val.result).trim();
  }
  return '';
}

function findCellByText(
  ws: ExcelJS.Worksheet,
  matcher: (text: string) => boolean,
  rowMin = 1,
  rowMax = 90,
  colMin = 1,
  colMax = 107
): { row: number; col: number; cell: ExcelJS.Cell } | null {
  for (let r = rowMin; r <= rowMax; r++) {
    const row = ws.getRow(r);
    for (let c = colMin; c <= colMax; c++) {
      const cell = row.getCell(c);
      // Only check master cells to avoid duplicates in merged ranges
      if (cell.isMerged && cell.master.address !== cell.address) continue;
      const text = getCellText(cell);
      if (text && matcher(text)) {
        return { row: r, col: c, cell };
      }
    }
  }
  return null;
}

function getMergeBounds(
  ws: ExcelJS.Worksheet,
  row: number,
  col: number
): { r1: number; c1: number; r2: number; c2: number } {
  const cell = ws.getCell(row, col);
  const masterAddr = cell.isMerged ? cell.master.address : cell.address;
  const merges = (ws.model as { merges?: string[] }).merges || [];
  for (const range of merges) {
    const [start, end] = range.split(':');
    if (start === masterAddr && end) {
      const sCell = ws.getCell(start);
      const eCell = ws.getCell(end);
      return {
        r1: Number(sCell.row),
        c1: Number(sCell.col),
        r2: Number(eCell.row),
        c2: Number(eCell.col),
      };
    }
  }
  return { r1: row, c1: col, r2: row, c2: col };
}

function getFillHex(cell: ExcelJS.Cell): string | null {
  const fill = cell.fill;
  if (fill && fill.type === 'pattern' && fill.pattern !== 'none') {
    return excelColorToHex(fill.fgColor);
  }
  return null;
}

function getFontHex(cell: ExcelJS.Cell): string | null {
  return excelColorToHex(cell.font?.color);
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

function getImageExtension(dataUrl: string): 'png' | 'jpeg' {
  return dataUrl.startsWith('data:image/png') ? 'png' : 'jpeg';
}

function hexToArgb(hex: string): string {
  const clean = hex.replace('#', '').trim().toUpperCase();
  return clean.length === 6 ? `FF${clean}` : 'FF1E3A5F';
}

function sanitizeFilename(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

/**
 * Loads an uploaded original .xlsx Kaizen One Sheet template, extracts its
 * exact colors, font family, and top banner graphic (Rows 1-13), and returns
 * a serializable template object for localStorage persistence.
 */
export async function parseUploadedExcelTemplate(file: File): Promise<{
  meta: UploadedExcelTemplateMeta;
  extractedTheme: Partial<SheetThemeConfig>;
}> {
  if (!file.name.toLowerCase().endsWith('.xlsx')) {
    throw new Error('Mohon unggah file Excel berformat .xlsx.');
  }

  const buffer = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);

  const ws = wb.worksheets[0];
  if (!ws) {
    throw new Error('File Excel tidak memiliki worksheet.');
  }

  const extractedTheme: Partial<SheetThemeConfig> = {};

  const beforeHit = findCellByText(ws, (t) => t.toUpperCase() === 'BEFORE', 18, 40);
  if (beforeHit) {
    const bg = getFillHex(beforeHit.cell);
    const fg = getFontHex(beforeHit.cell);
    if (bg) extractedTheme.beforeHeaderBg = bg;
    if (fg) extractedTheme.beforeHeaderText = fg;
    const fontName = beforeHit.cell.font?.name;
    if (fontName === 'Arial' || fontName === 'Calibri' || fontName === 'Tahoma') {
      extractedTheme.fontFamily = fontName;
    }
  }

  const afterHit = findCellByText(ws, (t) => t.toUpperCase() === 'AFTER', 18, 40);
  if (afterHit) {
    const bg = getFillHex(afterHit.cell);
    const fg = getFontHex(afterHit.cell);
    if (bg) extractedTheme.afterHeaderBg = bg;
    if (fg) extractedTheme.afterHeaderText = fg;
  }

  const benchHit = findCellByText(
    ws,
    (t) => t.toUpperCase().includes('BENCHMARK'),
    45,
    65
  );
  if (benchHit) {
    const bg = getFillHex(benchHit.cell);
    const fg = getFontHex(benchHit.cell);
    if (bg) extractedTheme.benchmarkHeaderBg = bg;
    if (fg) extractedTheme.benchmarkHeaderText = fg;
  }

  const benHit = findCellByText(ws, (t) => t.toUpperCase() === 'BENEFIT', 45, 65);
  if (benHit) {
    const bg = getFillHex(benHit.cell);
    const fg = getFontHex(benHit.cell);
    if (bg) extractedTheme.benefitHeaderBg = bg;
    if (fg) extractedTheme.benefitHeaderText = fg;
  }

  const subHit =
    findCellByText(ws, (t) => t.toUpperCase() === 'QUANTITATIVE', 50, 65) ||
    findCellByText(ws, (t) => t.toLowerCase() === 'description', 24, 35);
  if (subHit) {
    const bg = getFillHex(subHit.cell);
    const fg = getFontHex(subHit.cell);
    if (bg) extractedTheme.subHeaderBg = bg;
    if (fg) extractedTheme.subHeaderText = fg;
  }

  const timelineHit = findCellByText(
    ws,
    (t) => t.toLowerCase().includes('project timeline'),
    10,
    25
  );
  if (timelineHit) {
    const bg = getFillHex(timelineHit.cell);
    const fg = getFontHex(timelineHit.cell);
    if (bg) extractedTheme.labelBg = bg;
    if (fg) extractedTheme.labelText = fg;
  }

  // Extract top banner image in Rows 1-13 if present in the original Excel sheet
  let extractedBannerImage: string | null = null;
  try {
    const images = ws.getImages();
    const topImg = images.find((im) => im.range.tl.nativeRow < 13);
    if (topImg) {
      const media = wb.getImage(Number(topImg.imageId));
      if (media && media.buffer) {
        const u8 =
          media.buffer instanceof Uint8Array
            ? media.buffer
            : new Uint8Array(media.buffer as ArrayBuffer);
        let bin = '';
        for (let i = 0; i < u8.length; i++) {
          bin += String.fromCharCode(u8[i]);
        }
        const ext = media.extension === 'png' ? 'png' : 'jpeg';
        extractedBannerImage = `data:image/${ext};base64,${btoa(bin)}`;
      }
    }
  } catch {
    extractedBannerImage = null;
  }

  const meta: UploadedExcelTemplateMeta = {
    fileName: file.name,
    uploadedAt: new Date().toISOString(),
    sheetName: ws.name,
    base64: arrayBufferToBase64(buffer),
    extractedBannerImage,
  };

  return { meta, extractedTheme };
}

/**
 * Helper: Writes value cleanly next to a label cell (or inside it if merged across the whole slot),
 * strictly preserving the original cell's font, fill, border, and alignment.
 */
function writeValueForLabelCell(
  ws: ExcelJS.Worksheet,
  labelRow: number,
  labelCol: number,
  value: string,
  placement: 'right' | 'below' | 'replace' | 'append' = 'right'
) {
  if (!value.trim()) return;
  const bounds = getMergeBounds(ws, labelRow, labelCol);

  if (placement === 'replace') {
    ws.getCell(bounds.r1, bounds.c1).value = value;
    return;
  }

  if (placement === 'below') {
    const targetRow = bounds.r2 + 1;
    const targetCell = ws.getCell(targetRow, bounds.c1);
    const master = targetCell.isMerged ? targetCell.master : targetCell;
    master.value = value;
    return;
  }

  if (placement === 'right') {
    const nextCol = bounds.c2 + 1;
    const rightCell = ws.getCell(bounds.r1, nextCol);
    const rightMaster = rightCell.isMerged ? rightCell.master : rightCell;
    const rightText = getCellText(rightMaster);
    if (!rightText) {
      rightMaster.value = value;
      return;
    }
  }

  // Fallback: append inline inside the label cell itself so layout/merges stay untouched
  const master = ws.getCell(bounds.r1, bounds.c1);
  const existing = getCellText(master);
  master.value = existing.endsWith(':')
    ? `${existing} ${value}`
    : `${existing} : ${value}`;
}

/**
 * Exports KaizenSheetData by injecting values & images directly into the user's
 * EXACT original .xlsx workbook so every color, font, logo, border, column width,
 * and row height matches 100% identically.
 */
export async function exportUsingUploadedTemplate(
  template: UploadedExcelTemplateMeta,
  data: KaizenSheetData
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const rawBytes = base64ToUint8Array(template.base64);
  await wb.xlsx.load(rawBytes.buffer as ArrayBuffer);

  const ws = wb.worksheets[0];
  if (!ws) {
    throw new Error('Template Excel tidak memiliki worksheet.');
  }

  // 1. Title
  const titleHit = findCellByText(ws, (t) => t.toLowerCase() === '(title)', 10, 22);
  if (titleHit) {
    writeValueForLabelCell(ws, titleHit.row, titleHit.col, data.title, 'replace');
  } else if (data.title.trim()) {
    ws.getCell(14, 19).value = data.title;
  }

  // 2. Registration No, Dates, Comments, Project Area
  const regHit = findCellByText(
    ws,
    (t) => t.toLowerCase().includes('registration'),
    10,
    22
  );
  if (regHit) {
    writeValueForLabelCell(ws, regHit.row, regHit.col, data.registrationNo, 'right');
  }

  const startHit = findCellByText(ws, (t) => t.toLowerCase().includes('start date'), 12, 22);
  if (startHit) {
    writeValueForLabelCell(
      ws,
      startHit.row,
      startHit.col,
      formatDisplayDate(data.startDate),
      'right'
    );
  }

  const finishHit = findCellByText(ws, (t) => t.toLowerCase().includes('finish date'), 12, 22);
  if (finishHit) {
    writeValueForLabelCell(
      ws,
      finishHit.row,
      finishHit.col,
      formatDisplayDate(data.finishDate),
      'right'
    );
  }

  const pmCommentHit = findCellByText(
    ws,
    (t) => t.toLowerCase().includes('comment plant manager'),
    10,
    22
  );
  if (pmCommentHit && data.commentPlantManager.trim()) {
    writeValueForLabelCell(
      ws,
      pmCommentHit.row,
      pmCommentHit.col,
      data.commentPlantManager,
      'below'
    );
  }

  const judgeHit = findCellByText(
    ws,
    (t) => t.toLowerCase().includes('comment judges'),
    12,
    22
  );
  if (judgeHit && data.commentJudges.trim()) {
    writeValueForLabelCell(ws, judgeHit.row, judgeHit.col, data.commentJudges, 'right');
  }

  const areaHit = findCellByText(
    ws,
    (t) => t.toLowerCase().includes('project area'),
    14,
    22
  );
  if (areaHit && data.projectArea.trim()) {
    writeValueForLabelCell(ws, areaHit.row, areaHit.col, data.projectArea, 'right');
  }

  // 3. Name, NIK, Department, Section, Period
  const nameHit = findCellByText(ws, (t) => t.toLowerCase() === 'name', 18, 24);
  if (nameHit) writeValueForLabelCell(ws, nameHit.row, nameHit.col, data.name, 'right');

  const nikHit = findCellByText(ws, (t) => t.toLowerCase() === 'nik', 18, 24);
  if (nikHit) writeValueForLabelCell(ws, nikHit.row, nikHit.col, data.nik, 'right');

  const deptHit = findCellByText(ws, (t) => t.toLowerCase() === 'department', 18, 24);
  if (deptHit) writeValueForLabelCell(ws, deptHit.row, deptHit.col, data.department, 'right');

  const secHit = findCellByText(ws, (t) => t.toLowerCase() === 'section', 18, 24);
  if (secHit) writeValueForLabelCell(ws, secHit.row, secHit.col, data.section, 'right');

  const periodHit = findCellByText(ws, (t) => t.toLowerCase() === 'period', 20, 26);
  if (periodHit) writeValueForLabelCell(ws, periodHit.row, periodHit.col, data.period, 'right');

  // 4. Idea Classification checkboxes
  const clsDefs: Array<[string, boolean]> = [
    ['quality', data.classification.quality],
    ['cost', data.classification.cost],
    ['delivery', data.classification.delivery],
    ['safety', data.classification.safety],
  ];
  for (const [label, checked] of clsDefs) {
    const hit = findCellByText(ws, (t) => t.toLowerCase() === label, 20, 26);
    if (hit) {
      const displayLabel = label.charAt(0).toUpperCase() + label.slice(1);
      hit.cell.value = `${checked ? '☑' : '☐'} ${displayLabel}`;
    }
  }

  // 5. BEFORE & AFTER Descriptions + Photos
  const beforeDescHit = findCellByText(
    ws,
    (t) => t.toLowerCase() === 'description',
    25,
    32,
    1,
    35
  );
  if (beforeDescHit && data.beforeDescription.trim()) {
    writeValueForLabelCell(
      ws,
      beforeDescHit.row,
      beforeDescHit.col,
      data.beforeDescription,
      'below'
    );
  }

  const afterDescHit = findCellByText(
    ws,
    (t) => t.toLowerCase() === 'description',
    25,
    32,
    36,
    95
  );
  if (afterDescHit && data.afterDescription.trim()) {
    writeValueForLabelCell(
      ws,
      afterDescHit.row,
      afterDescHit.col,
      data.afterDescription,
      'below'
    );
  }

  const beforeSorted = [...data.beforeImageItems].sort((a, b) => (a.z || 1) - (b.z || 1));
  for (const item of beforeSorted) {
    const imgId = wb.addImage({
      base64: item.src,
      extension: getImageExtension(item.src),
    });
    const areaW = 350;
    const areaH = 260;
    const boxW = Math.max(16, Math.round((item.w / 100) * areaW));
    const boxH = Math.max(16, Math.round((item.h / 100) * areaH));
    const ext = await fitImageToBox(item.src, boxW, boxH);
    const padLeftFrac = (boxW - ext.width) / 2 / areaW;
    const padTopFrac = (boxH - ext.height) / 2 / areaH;
    ws.addImage(imgId, {
      tl: {
        col: 1.2 + (item.x / 100 + padLeftFrac) * 21,
        row: 26 + (item.y / 100 + padTopFrac) * 24,
      },
      ext,
    });
  }

  const afterSorted = [...data.afterImageItems].sort((a, b) => (a.z || 1) - (b.z || 1));
  for (const item of afterSorted) {
    const imgId = wb.addImage({
      base64: item.src,
      extension: getImageExtension(item.src),
    });
    const areaW = 340;
    const areaH = 260;
    const boxW = Math.max(16, Math.round((item.w / 100) * areaW));
    const boxH = Math.max(16, Math.round((item.h / 100) * areaH));
    const ext = await fitImageToBox(item.src, boxW, boxH);
    const padLeftFrac = (boxW - ext.width) / 2 / areaW;
    const padTopFrac = (boxH - ext.height) / 2 / areaH;
    ws.addImage(imgId, {
      tl: {
        col: 35.2 + (item.x / 100 + padLeftFrac) * 21,
        row: 26 + (item.y / 100 + padTopFrac) * 24,
      },
      ext,
    });
  }

  // 6. BENCHMARK DATA & BENEFIT (Quantitative & Qualitative)
  const benchQuantText = data.benchmarkQuantitativeText.trim();
  const benchQualText = data.benchmarkQualitativeText.trim();
  const benQuantText = data.benefitQuantitativeText.trim();
  const benQualText = data.benefitQualitativeText.trim();

  const bQuantHit = findCellByText(
    ws,
    (t) => t.toUpperCase() === 'QUANTITATIVE',
    52,
    60,
    1,
    35
  );
  if (bQuantHit && benchQuantText) {
    writeValueForLabelCell(ws, bQuantHit.row, bQuantHit.col, benchQuantText, 'below');
  }

  const bQualHit = findCellByText(
    ws,
    (t) => t.toUpperCase() === 'QUALITATIVE',
    52,
    60,
    1,
    35
  );
  if (bQualHit && benchQualText) {
    writeValueForLabelCell(ws, bQualHit.row, bQualHit.col, benchQualText, 'below');
  }

  const benQuantHit = findCellByText(
    ws,
    (t) => t.toUpperCase() === 'QUANTITATIVE',
    52,
    60,
    36,
    95
  );
  if (benQuantHit && benQuantText) {
    writeValueForLabelCell(ws, benQuantHit.row, benQuantHit.col, benQuantText, 'below');
  }

  const benQualHit = findCellByText(
    ws,
    (t) => t.toUpperCase() === 'QUALITATIVE',
    52,
    60,
    36,
    95
  );
  if (benQualHit && benQualText) {
    writeValueForLabelCell(ws, benQualHit.row, benQualHit.col, benQualText, 'below');
  }

  // 7. Approvals (Sign & Initial)
  const approvalCols: Array<{
    key: keyof KaizenSheetData['approvals'];
    colMin: number;
    colMax: number;
  }> = [
    { key: 'ideasCreator', colMin: 1, colMax: 9 },
    { key: 'directSuperior', colMin: 10, colMax: 18 },
    { key: 'deptHead', colMin: 19, colMax: 30 },
    { key: 'plantManager', colMin: 31, colMax: 37 },
  ];

  for (const role of approvalCols) {
    const entry = data.approvals[role.key];
    const signHit = findCellByText(
      ws,
      (t) => t.toLowerCase().startsWith('sign'),
      74,
      82,
      role.colMin,
      role.colMax
    );
    if (signHit) {
      if (entry.signImage) {
        const signId = wb.addImage({
          base64: entry.signImage,
          extension: getImageExtension(entry.signImage),
        });
        const ext = await fitImageToBox(entry.signImage, 90, 42);
        ws.addImage(signId, {
          tl: { col: signHit.col + 0.2, row: signHit.row - 0.8 },
          ext,
        });
      } else if (entry.signText.trim()) {
        writeValueForLabelCell(ws, signHit.row, signHit.col, entry.signText, 'right');
      }
    }

    const initHit = findCellByText(
      ws,
      (t) => t.toLowerCase().startsWith('initial'),
      76,
      84,
      role.colMin,
      role.colMax
    );
    if (initHit && entry.initial.trim()) {
      writeValueForLabelCell(ws, initHit.row, initHit.col, entry.initial, 'right');
    }
  }

  // 8. Rating Idea highlights & Initial & Paraf
  const ratingActiveFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: hexToArgb(data.theme.ratingActiveBg) },
  };
  const ratingRanges: Array<{
    codes: string[];
    colMin: number;
    colMax: number;
  }> = [
    { codes: data.rating.toStandarized, colMin: 37, colMax: 49 },
    { codes: data.rating.toImprove, colMin: 50, colMax: 60 },
    { codes: data.rating.toCreate, colMin: 61, colMax: 70 },
  ];

  for (const grp of ratingRanges) {
    for (const code of grp.codes) {
      const hit = findCellByText(
        ws,
        (t) => t === code,
        77,
        82,
        grp.colMin,
        grp.colMax
      );
      if (hit) {
        hit.cell.fill = ratingActiveFill;
        hit.cell.font = {
          ...(hit.cell.font || {}),
          bold: true,
          color: { argb: hexToArgb(data.theme.ratingActiveText) },
        };
      }
    }
  }

  const parafHit = findCellByText(
    ws,
    (t) => t.toLowerCase().includes('initial & paraf'),
    75,
    80,
    65,
    95
  );
  if (parafHit && data.rating.initialParaf.trim()) {
    writeValueForLabelCell(
      ws,
      parafHit.row,
      parafHit.col,
      data.rating.initialParaf,
      'below'
    );
  }

  const outBuffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([outBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const slug = sanitizeFilename(data.registrationNo || data.title || 'Draft');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Kaizen_One_Sheet_${slug}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
