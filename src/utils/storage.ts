import {
  KaizenSheetData,
  SheetThemeConfig,
  UploadedExcelTemplateMeta,
} from '../types/kaizen';
import { normalizeFreeImageItems } from './imageLayout';

const CURRENT_DRAFT_KEY = 'kaizensheet_current_draft_v3';
const ARCHIVE_LIST_KEY = 'kaizensheet_archive_list_v1';
const EXCEL_TEMPLATE_KEY = 'kaizensheet_uploaded_xlsx_template_v1';

/**
 * Exact visual palette extracted from the user's Sugestion System Form screenshot:
 * - Royal Blue #0000CC bars (Project Timeline, Comments, Project Area, BEFORE, AFTER, BENCHMARK DATA, BENEFIT)
 * - Silver Gray #D9D9D9 labels & subheaders (Start/Finish Date, Name/NIK/Dept/Section, Idea Classification, Period, Description, QUANTITATIVE, QUALITATIVE)
 * - Soft Gray #F2F2F2 center title box
 * - Bright Yellow #FFFF00 rating category cells (A, B, C)
 * - Solid Black #000000 borders & checked classification squares
 * - Royal Blue #0000CC initial text & subtle lime-green #70AD47 title shadow
 */
export const DEFAULT_SHEET_THEME: SheetThemeConfig = {
  fontFamily: 'Arial',
  bannerBg: '#FFFFFF',
  bannerText: '#1A23C8',
  bannerShadow: '#70AD47',
  primaryBlue: '#0000CC',
  titleBoxBg: '#F2F2F2',
  beforeHeaderBg: '#0000CC',
  beforeHeaderText: '#FFFFFF',
  afterHeaderBg: '#0000CC',
  afterHeaderText: '#FFFFFF',
  benchmarkHeaderBg: '#0000CC',
  benchmarkHeaderText: '#FFFFFF',
  benefitHeaderBg: '#0000CC',
  benefitHeaderText: '#FFFFFF',
  subHeaderBg: '#CCCCCC',
  subHeaderText: '#000000',
  labelBg: '#D9D9D9',
  labelText: '#000000',
  borderColor: '#000000',
  ratingLetterBg: '#FFFF00',
  ratingActiveBg: '#0000CC',
  ratingActiveText: '#FFFFFF',
  initialTextColor: '#0000CC',
};

export const SHEET_THEME_PRESETS: Array<{
  id: string;
  name: string;
  theme: SheetThemeConfig;
}> = [
  {
    id: 'original-blue',
    name: 'Asli Excel (Biru #0000CC & Abu)',
    theme: DEFAULT_SHEET_THEME,
  },
  {
    id: 'before-red-after-green',
    name: 'Before Merah · After Hijau',
    theme: {
      ...DEFAULT_SHEET_THEME,
      beforeHeaderBg: '#C00000',
      afterHeaderBg: '#00B050',
      benchmarkHeaderBg: '#0000CC',
      benefitHeaderBg: '#0070C0',
    },
  },
  {
    id: 'navy-corporate',
    name: 'Navy Korporat',
    theme: {
      ...DEFAULT_SHEET_THEME,
      bannerText: '#1E3A5F',
      bannerShadow: '#CBD5E1',
      primaryBlue: '#1E3A5F',
      beforeHeaderBg: '#1E3A5F',
      afterHeaderBg: '#1E3A5F',
      benchmarkHeaderBg: '#1E3A5F',
      benefitHeaderBg: '#1E3A5F',
      subHeaderBg: '#D9E1F2',
      labelBg: '#E8EEF5',
      ratingActiveBg: '#1E3A5F',
      initialTextColor: '#1E3A5F',
    },
  },
  {
    id: 'monochrome-bw',
    name: 'Hitam Putih (Fotokopi)',
    theme: {
      ...DEFAULT_SHEET_THEME,
      bannerText: '#000000',
      bannerShadow: '#D9D9D9',
      primaryBlue: '#333333',
      beforeHeaderBg: '#333333',
      afterHeaderBg: '#333333',
      benchmarkHeaderBg: '#333333',
      benefitHeaderBg: '#333333',
      subHeaderBg: '#D9D9D9',
      labelBg: '#E6E6E6',
      ratingLetterBg: '#E6E6E6',
      ratingActiveBg: '#000000',
      initialTextColor: '#000000',
    },
  },
];

export function generateId(prefix = 'kz'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createEmptyKaizenSheet(
  theme: SheetThemeConfig = DEFAULT_SHEET_THEME
): KaizenSheetData {
  const now = new Date().toISOString();
  return {
    id: generateId('sheet'),
    createdAt: now,
    updatedAt: now,
    companyName: '',
    bannerTitle: 'Sugestion System Form',
    documentCode: '',
    logoImage: null,
    useDefaultLogo: true,
    bannerImage: null,

    registrationNo: '',
    title: '',
    startDate: '',
    finishDate: '',
    commentPlantManager: '',
    commentJudges: '',
    projectArea: '',

    name: '',
    nik: '',
    department: '',
    section: '',

    classification: {
      quality: false,
      cost: false,
      delivery: false,
      safety: false,
    },
    period: String(new Date().getFullYear()),

    problemSummary: '',
    improvementSummary: '',

    beforeImageItems: [],
    afterImageItems: [],
    beforeImages: [],
    beforeImageCaption: '',
    beforeDescription: '',
    afterImages: [],
    afterImageCaption: '',
    afterDescription: '',

    benchmarkQuantitativeText: '',
    benchmarkQualitativeText: '',
    benefitQuantitativeText: '',
    benefitQualitativeText: '',

    approvals: {
      ideasCreator: { signText: '', signImage: null, initial: '' },
      directSuperior: { signText: '', signImage: null, initial: '' },
      deptHead: { signText: '', signImage: null, initial: '' },
      plantManager: { signText: '', signImage: null, initial: '' },
    },

    rating: {
      toStandarized: [],
      toImprove: [],
      toCreate: [],
      initialParaf: '',
    },

    theme: { ...theme },
  };
}

export function createSampleKaizenSheet(
  theme: SheetThemeConfig = DEFAULT_SHEET_THEME
): KaizenSheetData {
  const now = new Date().toISOString();
  return {
    id: generateId('sheet'),
    createdAt: now,
    updatedAt: now,
    companyName: '',
    bannerTitle: 'Sugestion System Form',
    documentCode: '',
    logoImage: null,
    useDefaultLogo: true,
    bannerImage: null,

    registrationNo: '',
    title: 'Reduce Moving Proses Pasang Tube\n(Pembuatan Dispenser Tube)',
    startDate: 'Oktober',
    finishDate: 'Oktober',
    commentPlantManager: '',
    commentJudges: '',
    projectArea: 'MVVS',

    name: 'Slamet Arifin',
    nik: '20070006200285',
    department: 'Production',
    section: 'Export',

    classification: {
      quality: false,
      cost: true,
      delivery: true,
      safety: false,
    },
    period: '2026',

    problemSummary: '',
    improvementSummary: '',

    beforeImageItems: [],
    afterImageItems: [],
    beforeImages: [],
    beforeImageCaption: '',
    beforeDescription:
      '- Penyimpanan Tube menggunakan Box Plastik ukuran 8,5 * 13 * 10 cm dengan kapasitas Tube ~200 Pcs\n- Kebutuhan Tube perhari ~3000 pcs\n- Manpower Pasang Tube melakukan Cutting Tube mandiri selama 2,5 menit dengan retensi ~10 kali perhari',
    afterImages: [],
    afterImageCaption: '',
    afterDescription:
      "- Penyimpanan Tube menggunakan Dispenser Tube dengan ukuran 15 * 20 * 40 cm dengan kapasitas Tube ~2000 Pcs\n- Plotting Manpower khusus Supply Tube yang akan melakukan jobdesk Cutting Tube dan memastikan Dispenser dalam kondisi full dan siap pakai\n- Manpower Pasang Tube tidak lagi melakukan Cutting Tube Mandiri\n\nRequest Material : PVC\nNote: Ada platform diagonal 45' di bagian bawah untuk mempermudah Tube keluar lewat pintu dispenser.",

    benchmarkQuantitativeText:
      '- Rata-rata waktu yang di butuhkan untuk Cutting Tube\n= 150 detik dengan retensi 10x perhari\n= 1500 detik ( 25 Menit ) untuk 1 Manpower\n\n- Pcs yang hilang dari downtime Cutting Tube\n= 1500 detik / 3 detik (per Pcs)\n= 500 Pcs untuk 1 Manpower\n\n= 1000 Pcs perday\n= 5000Pcs perweek\n= 20000pcs permonth',
    benchmarkQualitativeText:
      '- Fatigue : Movement Manpower dari meja proses ke meja Cutting Tube\n- Persiapan proses Pasang Tube terganggu',
    benefitQuantitativeText:
      '- Rata-rata waktu yang di butuhkan untuk Cutting Tube\n= 0 detik (Karena digantikan dengan Manpower Supply)\n\n- Pcs yang hilang dari downtime Cutting Tube\n= 0 Pcs (Karena Manpower tidak berpindah meja)',
    benefitQualitativeText:
      '- Persiapan proses pasang Tube lebih cepat\n- Manpower tidak melakukan movement untuk melakukan Cutting Tube.',

    approvals: {
      ideasCreator: { signText: '', signImage: null, initial: 'S.Arifin' },
      directSuperior: { signText: '', signImage: null, initial: '' },
      deptHead: { signText: '', signImage: null, initial: '' },
      plantManager: { signText: '', signImage: null, initial: '' },
    },

    rating: {
      toStandarized: [],
      toImprove: [],
      toCreate: [],
      initialParaf: '',
    },

    theme: { ...theme },
  };
}

export function normalizeSheetData(
  parsed: Partial<KaizenSheetData>
): KaizenSheetData {
  const base = createEmptyKaizenSheet();

  // Migrate legacy single image or string[] -> FreeImageItem[]
  const legacyBefore = Array.isArray(parsed.beforeImages)
    ? parsed.beforeImages
    : parsed.beforeImage
    ? [parsed.beforeImage]
    : [];
  const legacyAfter = Array.isArray(parsed.afterImages)
    ? parsed.afterImages
    : parsed.afterImage
    ? [parsed.afterImage]
    : [];

  const beforeImageItems = normalizeFreeImageItems(
    parsed.beforeImageItems,
    legacyBefore
  );
  const afterImageItems = normalizeFreeImageItems(
    parsed.afterImageItems,
    legacyAfter
  );
  const beforeImages = beforeImageItems.map((it) => it.src);
  const afterImages = afterImageItems.map((it) => it.src);

  // Migrate legacy structured quantitative/qualitative arrays -> multiline text if needed
  const benchQuantText =
    typeof parsed.benchmarkQuantitativeText === 'string'
      ? parsed.benchmarkQuantitativeText
      : Array.isArray(parsed.benchmarkQuantitative)
      ? parsed.benchmarkQuantitative
          .filter((i) => i.label || i.value)
          .map((i) => `- ${i.label}: ${i.value}`)
          .join('\n')
      : '';

  const benchQualText =
    typeof parsed.benchmarkQualitativeText === 'string'
      ? parsed.benchmarkQualitativeText
      : Array.isArray(parsed.benchmarkQualitative)
      ? parsed.benchmarkQualitative
          .filter((i) => i.text)
          .map((i) => `- ${i.text}`)
          .join('\n')
      : '';

  const benQuantText =
    typeof parsed.benefitQuantitativeText === 'string'
      ? parsed.benefitQuantitativeText
      : Array.isArray(parsed.benefitQuantitative)
      ? parsed.benefitQuantitative
          .filter((i) => i.label || i.value)
          .map((i) => `- ${i.label}: ${i.value}`)
          .join('\n')
      : '';

  const benQualText =
    typeof parsed.benefitQualitativeText === 'string'
      ? parsed.benefitQualitativeText
      : Array.isArray(parsed.benefitQualitative)
      ? parsed.benefitQualitative
          .filter((i) => i.text)
          .map((i) => `- ${i.text}`)
          .join('\n')
      : '';

  return {
    ...base,
    ...parsed,
    useDefaultLogo:
      typeof parsed.useDefaultLogo === 'boolean' ? parsed.useDefaultLogo : true,
    beforeImageItems,
    afterImageItems,
    beforeImages,
    afterImages,
    benchmarkQuantitativeText: benchQuantText,
    benchmarkQualitativeText: benchQualText,
    benefitQuantitativeText: benQuantText,
    benefitQualitativeText: benQualText,
    classification: {
      ...base.classification,
      ...(parsed.classification || {}),
    },
    approvals: {
      ...base.approvals,
      ...(parsed.approvals || {}),
    },
    rating: {
      ...base.rating,
      ...(parsed.rating || {}),
    },
    theme: {
      ...DEFAULT_SHEET_THEME,
      ...(parsed.theme || {}),
    },
  };
}

export function loadCurrentDraft(): KaizenSheetData {
  try {
    const raw = localStorage.getItem(CURRENT_DRAFT_KEY);
    if (!raw) {
      return createSampleKaizenSheet();
    }
    return normalizeSheetData(JSON.parse(raw) as Partial<KaizenSheetData>);
  } catch {
    return createSampleKaizenSheet();
  }
}

export function saveCurrentDraft(data: KaizenSheetData): boolean {
  try {
    localStorage.setItem(CURRENT_DRAFT_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadArchiveList(): KaizenSheetData[] {
  try {
    const raw = localStorage.getItem(ARCHIVE_LIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => normalizeSheetData(item));
  } catch {
    return [];
  }
}

export function saveArchiveList(list: KaizenSheetData[]): boolean {
  try {
    localStorage.setItem(ARCHIVE_LIST_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function loadUploadedExcelTemplate(): UploadedExcelTemplateMeta | null {
  try {
    const raw = localStorage.getItem(EXCEL_TEMPLATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UploadedExcelTemplateMeta;
  } catch {
    return null;
  }
}

export function saveUploadedExcelTemplate(
  meta: UploadedExcelTemplateMeta | null
): boolean {
  try {
    if (!meta) {
      localStorage.removeItem(EXCEL_TEMPLATE_KEY);
      return true;
    }
    localStorage.setItem(EXCEL_TEMPLATE_KEY, JSON.stringify(meta));
    return true;
  } catch {
    return false;
  }
}

export function readAndCompressImageFile(
  file: File,
  maxDimension = 1280,
  preservePng = false
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('File harus berupa gambar (PNG, JPG, WEBP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const src = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }

        const isPngOrLogo = preservePng || file.type === 'image/png';
        if (!isPngOrLogo) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);

        const mime = isPngOrLogo ? 'image/png' : 'image/jpeg';
        const quality = isPngOrLogo ? undefined : 0.86;
        resolve(canvas.toDataURL(mime, quality));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function formatDisplayDate(raw: string): string {
  if (!raw) return '';
  // Support free text like "Oktober" directly! Only reformat ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    const [y, m, d] = raw.trim().split('-');
    const months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
    ];
    const idx = parseInt(m, 10) - 1;
    if (idx >= 0 && idx <= 11) {
      return `${d} ${months[idx]} ${y}`;
    }
  }
  return raw;
}
