import { KaizenSheetData } from '../types/kaizen';

export const A4_LANDSCAPE_RATIO = 297 / 210; // ~1.4142857
export const BASE_SHEET_W = 1123;
export const BASE_SHEET_H = 794;

export interface SmartSheetLayout {
  width: number;
  height: number;
  scaleFactor: number;
  printScale: number;
  beforeAfterHeight: number;
  benchmarkBenefitHeight: number;
  beforeDescWidthPct: number;
  afterDescWidthPct: number;
  isExpanded: boolean;
}

function estimateLines(text: string, charsPerLine: number): number {
  if (!text.trim()) return 0;
  const rawLines = text.split('\n');
  let total = 0;
  for (const line of rawLines) {
    const len = line.trim().length;
    if (len === 0) {
      total += 0.65;
    } else {
      total += Math.max(1, Math.ceil(len / Math.max(14, charsPerLine)));
    }
  }
  return total;
}

/**
 * Computes a smart A4-ratio-preserving logical sheet size.
 * When descriptions or benchmark/benefit paragraphs grow long, the logical canvas
 * expands proportionally (keeping exact 297:210 A4 Landscape ratio) so justified
 * paragraphs fit cleanly without clipping, then scales smoothly onto 1 A4 page
 * in preview, print, PDF, and Excel.
 */
export function computeSmartSheetLayout(data: KaizenSheetData): SmartSheetLayout {
  const beforeLen = data.beforeDescription.trim().length;
  const afterLen = data.afterDescription.trim().length;

  const beforeImgCount = data.beforeImageItems?.length ?? data.beforeImages.length;
  const afterImgCount = data.afterImageItems?.length ?? data.afterImages.length;

  // Smartly give Description slightly more width if text is dense and photos <= 1
  const beforeDescWidthPct =
    beforeLen > 380 && beforeImgCount <= 1
      ? 47
      : beforeLen > 240
      ? 43
      : 40;

  const afterDescWidthPct =
    afterLen > 420 && afterImgCount <= 1
      ? 50
      : afterLen > 280
      ? 46.5
      : 44.5;

  // Fixed chrome height at scale 1.0:
  // padding(20) + banner(58) + meta(104) + id(22) + cls(22) + footer(82) + gaps(25) + headers(22+24+22=68) = ~401px
  // Base usable body heights at 1123x794:
  // beforeAfter body = 272px (desc text area ~238px -> ~16 lines at 14.5px line-height)
  // benchmarkBenefit body = 160px (text area ~128px -> ~9-10 lines, or up to ~12 lines)
  const baseBeforeChars = Math.round((beforeDescWidthPct / 40) * 34);
  const baseAfterChars = Math.round((afterDescWidthPct / 44.5) * 38);

  let scaleFactor = 1;

  for (let step = 0; step < 10; step++) {
    const w = BASE_SHEET_W * scaleFactor;
    const h = w / A4_LANDSCAPE_RATIO;
    const descScaleChars = scaleFactor;

    const beforeLines = estimateLines(
      data.beforeDescription,
      baseBeforeChars * descScaleChars
    );
    const afterLines = estimateLines(
      data.afterDescription,
      baseAfterChars * descScaleChars
    );
    const maxDescLines = Math.max(beforeLines, afterLines);

    const bQuantLines = estimateLines(
      data.benchmarkQuantitativeText,
      46 * descScaleChars
    );
    const bQualLines = estimateLines(
      data.benchmarkQualitativeText,
      30 * descScaleChars
    );
    const bfQuantLines = estimateLines(
      data.benefitQuantitativeText,
      44 * descScaleChars
    );
    const bfQualLines = estimateLines(
      data.benefitQualitativeText,
      34 * descScaleChars
    );
    const maxBenchLines = Math.max(
      bQuantLines,
      bQualLines,
      bfQuantLines,
      bfQualLines
    );

    // Needed heights in px (line-height ~14.5px + padding 18px + subheader 22px)
    const neededBeforeAfter = Math.max(272, Math.ceil(maxDescLines * 14.8 + 42));
    const neededBenchBenefit = Math.max(166, Math.ceil(maxBenchLines * 14.6 + 44));

    // Available combined height for beforeAfter body + benchBenefit body inside h
    const fixedChrome = 356; // banner + meta + id + cls + footer + gutters + 2 blue bars
    const availableCombined = h - fixedChrome;

    if (neededBeforeAfter + neededBenchBenefit <= availableCombined) {
      // Distribute extra space nicely between the two main areas
      const extra = availableCombined - (neededBeforeAfter + neededBenchBenefit);
      const finalBeforeAfter = Math.round(neededBeforeAfter + extra * 0.56);
      const finalBenchBenefit = Math.max(
        166,
        Math.round(neededBenchBenefit + extra * 0.44)
      );

      const finalW = Math.round(w);
      const finalH = Math.round(finalW / A4_LANDSCAPE_RATIO);
      // Printable A4 Landscape inside 5mm margins = 287mm x 200mm (~1084px x 755px at 96dpi)
      const printScale = Number(
        Math.min(1080 / finalW, 752 / finalH).toFixed(4)
      );

      return {
        width: finalW,
        height: finalH,
        scaleFactor: Number(scaleFactor.toFixed(3)),
        printScale,
        beforeAfterHeight: finalBeforeAfter,
        benchmarkBenefitHeight: finalBenchBenefit,
        beforeDescWidthPct,
        afterDescWidthPct,
        isExpanded: scaleFactor > 1.01,
      };
    }

    scaleFactor += 0.085;
    if (scaleFactor >= 1.6) {
      scaleFactor = 1.6;
      break;
    }
  }

  const finalW = Math.round(BASE_SHEET_W * scaleFactor);
  const finalH = Math.round(finalW / A4_LANDSCAPE_RATIO);
  const availableCombined = finalH - 356;
  const printScale = Number(
    Math.min(1080 / finalW, 752 / finalH).toFixed(4)
  );

  return {
    width: finalW,
    height: finalH,
    scaleFactor: Number(scaleFactor.toFixed(3)),
    printScale,
    beforeAfterHeight: Math.round(availableCombined * 0.58),
    benchmarkBenefitHeight: Math.round(availableCombined * 0.42),
    beforeDescWidthPct,
    afterDescWidthPct,
    isExpanded: scaleFactor > 1.01,
  };
}
