import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { KaizenSheetData } from '../types/kaizen';
import { computeSmartSheetLayout } from './sheetLayout';

function sanitizeFilename(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

/**
 * Exports the Kaizen One Sheet DOM element to a crisp, print-ready 1-page A4 Landscape PDF,
 * automatically matching the smart adaptive sheet width/height while preserving exact A4 ratio.
 */
export async function exportKaizenToPdf(
  element: HTMLElement,
  data: KaizenSheetData
): Promise<void> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const layout = computeSmartSheetLayout(data);

  const pngDataUrl = await toPng(element, {
    pixelRatio: layout.scaleFactor > 1.25 ? 2 : 2.5,
    backgroundColor: '#ffffff',
    cacheBust: true,
    width: layout.width,
    height: layout.height,
    style: {
      transform: 'none',
      margin: '0',
    },
    filter: (node) => {
      if (node instanceof HTMLElement && node.classList.contains('no-print')) {
        return false;
      }
      return true;
    },
  });

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  // A4 Landscape = 297mm x 210mm, apply clean 4mm margin around sheet
  const pageWidth = 297;
  const pageHeight = 210;
  const margin = 4;
  const usableW = pageWidth - margin * 2;
  const usableH = pageHeight - margin * 2;

  const sheetRatio = layout.width / layout.height;
  let drawW = usableW;
  let drawH = drawW / sheetRatio;
  if (drawH > usableH) {
    drawH = usableH;
    drawW = drawH * sheetRatio;
  }

  const offsetX = (pageWidth - drawW) / 2;
  const offsetY = (pageHeight - drawH) / 2;

  pdf.addImage(pngDataUrl, 'PNG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');

  const slug = sanitizeFilename(
    data.registrationNo || data.title || 'Draft'
  );
  pdf.save(`Kaizen_One_Sheet_${slug}.pdf`);
}
