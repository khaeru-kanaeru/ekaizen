export interface QuantitativeItem {
  id: string;
  label: string;
  value: string;
}

export interface QualitativeItem {
  id: string;
  text: string;
}

export interface ApprovalEntry {
  signText: string;
  signImage: string | null;
  initial: string;
}

export interface RatingIdeaSelection {
  toStandarized: string[]; // 'A' | '1' | '2' | 'a' | 'b'
  toImprove: string[]; // 'B' | '1' | '2' | 'a' | 'b'
  toCreate: string[]; // 'C' | '1' | '2' | 'a' | 'b'
  initialParaf: string;
}

export interface IdeaClassification {
  quality: boolean;
  cost: boolean;
  delivery: boolean;
  safety: boolean;
}

export interface SheetThemeConfig {
  fontFamily: 'Calibri' | 'Arial' | 'Tahoma' | 'Times New Roman';
  bannerBg: string;
  bannerText: string;
  bannerShadow: string;
  primaryBlue: string;
  titleBoxBg: string;
  beforeHeaderBg: string;
  beforeHeaderText: string;
  afterHeaderBg: string;
  afterHeaderText: string;
  benchmarkHeaderBg: string;
  benchmarkHeaderText: string;
  benefitHeaderBg: string;
  benefitHeaderText: string;
  subHeaderBg: string;
  subHeaderText: string;
  labelBg: string;
  labelText: string;
  borderColor: string;
  ratingLetterBg: string;
  ratingActiveBg: string;
  ratingActiveText: string;
  initialTextColor: string;
}

export interface FreeImageItem {
  id: string;
  src: string;
  x: number; // 0..100 (% from left of attachment box)
  y: number; // 0..100 (% from top of attachment box)
  w: number; // 10..100 (% width of attachment box)
  h: number; // 10..100 (% height of attachment box)
  z: number; // stacking order
}

export interface UploadedExcelTemplateMeta {
  fileName: string;
  uploadedAt: string;
  sheetName: string;
  base64: string;
  extractedBannerImage: string | null;
}

export interface KaizenSheetData {
  id: string;
  createdAt: string;
  updatedAt: string;

  // Top Banner (Rows 1-12)
  companyName: string;
  bannerTitle: string;
  documentCode: string;
  logoImage: string | null;
  useDefaultLogo: boolean;
  bannerImage: string | null;

  // Header & Timeline (Rows 14-19)
  registrationNo: string;
  title: string;
  startDate: string;
  finishDate: string;
  commentPlantManager: string;
  commentJudges: string;
  projectArea: string;

  // Identity (Row 20)
  name: string;
  nik: string;
  department: string;
  section: string;

  // Classification & Period (Row 22)
  classification: IdeaClassification;
  period: string;

  // Optional user brief for auto-generating Kaizen descriptions, benchmark & benefit
  problemSummary?: string;
  improvementSummary?: string;

  // Before & After (Rows 25-52) — free-positionable & resizable images inside attachment box
  beforeImageItems: FreeImageItem[];
  afterImageItems: FreeImageItem[];
  beforeImages: string[];
  beforeImageCaption: string;
  beforeDescription: string;
  afterImages: string[];
  afterImageCaption: string;
  afterDescription: string;

  // Legacy single-image compatibility
  beforeImage?: string | null;
  afterImage?: string | null;

  // Benchmark Data & Benefit (Rows 53-74) — rich multi-line text matching screenshot
  benchmarkQuantitativeText: string;
  benchmarkQualitativeText: string;
  benefitQuantitativeText: string;
  benefitQualitativeText: string;

  // Optional structured arrays for backwards compatibility
  benchmarkQuantitative?: QuantitativeItem[];
  benchmarkQualitative?: QualitativeItem[];
  benefitQuantitative?: QuantitativeItem[];
  benefitQualitative?: QualitativeItem[];

  // Approvals (Rows 75-80 Left)
  approvals: {
    ideasCreator: ApprovalEntry;
    directSuperior: ApprovalEntry;
    deptHead: ApprovalEntry;
    plantManager: ApprovalEntry;
  };

  // Rating Idea (Rows 75-80 Right)
  rating: RatingIdeaSelection;

  // Visual theme synchronized between Preview, PDF, Print, and Excel
  theme: SheetThemeConfig;
}

export type FormSectionId =
  | 'header'
  | 'beforeAfter'
  | 'benchmarkBenefit'
  | 'approvalRating'
  | 'templateStyle';

export type WorkspaceView = 'split' | 'form' | 'sheet' | 'archive';
