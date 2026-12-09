import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import {
  FormSectionId,
  FreeImageItem,
  IdeaClassification,
  KaizenSheetData,
  SheetThemeConfig,
  UploadedExcelTemplateMeta,
} from '../types/kaizen';
import { parseUploadedExcelTemplate } from '../utils/excelTemplateEngine';
import { MAX_FREE_IMAGES } from '../utils/imageLayout';
import { SHEET_THEME_PRESETS } from '../utils/storage';
import { EnhanceTextButton } from './EnhanceTextButton';
import { ImageDropzone } from './ImageDropzone';
import { KaizenAutoGeneratorCard } from './KaizenAutoGeneratorCard';
import { MultiImageDropzone } from './MultiImageDropzone';

interface KaizenFormEditorProps {
  data: KaizenSheetData;
  activeSection: FormSectionId;
  uploadedTemplate: UploadedExcelTemplateMeta | null;
  onSectionChange: (section: FormSectionId) => void;
  onUpdateData: (updater: (prev: KaizenSheetData) => KaizenSheetData) => void;
  onSetUploadedTemplate: (
    meta: UploadedExcelTemplateMeta | null,
    extractedTheme?: Partial<SheetThemeConfig>
  ) => void;
  onNotify: (message: string, type?: 'info' | 'error') => void;
}

const SECTION_TABS: Array<{ id: FormSectionId; label: string; shortLabel: string }> = [
  { id: 'beforeAfter', label: '1. Before & After', shortLabel: 'Before & After' },
  { id: 'benchmarkBenefit', label: '2. Benchmark & Benefit', shortLabel: 'Benchmark & Benefit' },
  { id: 'header', label: '3. Identitas & Klasifikasi', shortLabel: 'Identitas & Klasifikasi' },
  { id: 'approvalRating', label: '4. Approval, Rating & Kop', shortLabel: 'Approval, Rating & Kop' },
  { id: 'templateStyle', label: '5. Template & Warna', shortLabel: 'Template & Warna' },
];

const STANDARIZED_CODES = ['A', '1', '2', 'a', 'b'] as const;
const IMPROVE_CODES = ['B', '1', '2', 'a', 'b'] as const;
const CREATE_CODES = ['C', '1', '2', 'a', 'b'] as const;

const inputBase =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0000CC] focus:outline-none focus:ring-2 focus:ring-[#0000CC]/15';

const labelBase = 'block text-xs font-semibold text-slate-700';

export const KaizenFormEditor: React.FC<KaizenFormEditorProps> = ({
  data,
  activeSection,
  uploadedTemplate,
  onSectionChange,
  onUpdateData,
  onSetUploadedTemplate,
  onNotify,
}) => {
  const [isDraggingXlsx, setIsDraggingXlsx] = useState(false);
  const [isParsingXlsx, setIsParsingXlsx] = useState(false);
  const xlsxInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const currentTabIndex = SECTION_TABS.findIndex((t) => t.id === activeSection);
  const prevTab = currentTabIndex > 0 ? SECTION_TABS[currentTabIndex - 1] : null;
  const nextTab =
    currentTabIndex >= 0 && currentTabIndex < SECTION_TABS.length - 1
      ? SECTION_TABS[currentTabIndex + 1]
      : null;

  const goToSection = (section: FormSectionId) => {
    onSectionChange(section);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const patchField = <K extends keyof KaizenSheetData>(
    key: K,
    value: KaizenSheetData[K]
  ) => {
    onUpdateData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      [key]: value,
    }));
  };

  const patchTheme = (patch: Partial<SheetThemeConfig>) => {
    onUpdateData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      theme: {
        ...prev.theme,
        ...patch,
      },
    }));
  };

  const handleXlsxFile = async (file: File) => {
    setIsParsingXlsx(true);
    try {
      const { meta, extractedTheme } = await parseUploadedExcelTemplate(file);
      onSetUploadedTemplate(meta, extractedTheme);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal membaca template Excel.',
        'error'
      );
    } finally {
      setIsParsingXlsx(false);
    }
  };

  const toggleClassification = (key: keyof IdeaClassification) => {
    onUpdateData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      classification: {
        ...prev.classification,
        [key]: !prev.classification[key],
      },
    }));
  };

  const updateSideImages = (
    side: 'before' | 'after',
    nextItems: FreeImageItem[]
  ) => {
    onUpdateData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      ...(side === 'before'
        ? {
            beforeImageItems: nextItems,
            beforeImages: nextItems.map((it) => it.src),
          }
        : {
            afterImageItems: nextItems,
            afterImages: nextItems.map((it) => it.src),
          }),
    }));
  };

  const swapBeforeAfterImages = () => {
    onUpdateData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      beforeImageItems: prev.afterImageItems,
      afterImageItems: prev.beforeImageItems,
      beforeImages: prev.afterImages,
      afterImages: prev.beforeImages,
      beforeImageCaption: prev.afterImageCaption,
      afterImageCaption: prev.beforeImageCaption,
    }));
    onNotify('Gambar BEFORE dan AFTER berhasil ditukar.');
  };

  const updateApproval = (
    role: keyof KaizenSheetData['approvals'],
    patch: Partial<KaizenSheetData['approvals']['ideasCreator']>
  ) => {
    onUpdateData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      approvals: {
        ...prev.approvals,
        [role]: {
          ...prev.approvals[role],
          ...patch,
        },
      },
    }));
  };

  const toggleRating = (
    group: 'toStandarized' | 'toImprove' | 'toCreate',
    code: string
  ) => {
    onUpdateData((prev) => {
      const current = prev.rating[group];
      const next = current.includes(code)
        ? current.filter((c) => c !== code)
        : [...current, code];
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        rating: {
          ...prev.rating,
          [group]: next,
        },
      };
    });
  };

  return (
    <div className="flex flex-col h-full bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Section Tabs (Improvement-First Order) */}
      <div className="border-b border-slate-200 bg-slate-50/70 px-3 pt-2.5 pb-2 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {SECTION_TABS.map((tab) => {
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => goToSection(tab.id)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0000CC] text-white'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Form Body */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5"
      >
        {/* ==================== STEP 1: BEFORE & AFTER (CORE IMPROVEMENT FIRST) ==================== */}
        {activeSection === 'beforeAfter' && (
          <div className="space-y-5">
            {/* Auto-fill from Problem & Improvement Brief */}
            <KaizenAutoGeneratorCard
              data={data}
              onUpdateData={onUpdateData}
              onNotify={onNotify}
            />

            {/* Judul Ide Kaizen */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className={labelBase} htmlFor="kz-title">
                  Judul Ide Kaizen (Title — boleh 2 baris)
                </label>
                <EnhanceTextButton
                  field="title"
                  value={data.title}
                  onApply={(val) => patchField('title', val)}
                  onNotify={onNotify}
                  compact
                />
              </div>
              <textarea
                id="kz-title"
                rows={2}
                value={data.title}
                onChange={(e) => patchField('title', e.target.value)}
                placeholder={'Reduce Moving Proses Pasang Tube\n(Pembuatan Dispenser Tube)'}
                className={`${inputBase} font-medium`}
              />
            </div>

            <hr className="border-slate-100" />

            {/* Side-by-Side BEFORE & AFTER Header */}
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Isi Kondisi BEFORE &amp; Perbaikan AFTER
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Layout gambar bebas geser, perbesar, dan perkecil di dalam kotak lampiran (baik di formulir maupun langsung di pratinjau sheet). Baris diawali{' '}
                  <span className="font-semibold text-red-700">Note:</span> otomatis merah tebal.
                </p>
              </div>
              <button
                type="button"
                onClick={swapBeforeAfterImages}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Tukar Foto</span>
              </button>
            </div>

            {/* Side-by-Side BEFORE | AFTER Columns */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              {/* LEFT: BEFORE */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="text-xs font-bold tracking-wider text-[#0000CC] uppercase">
                    BEFORE (Kondisi Awal)
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {data.beforeImageItems.length}/{MAX_FREE_IMAGES} foto
                  </span>
                </div>

                <MultiImageDropzone
                  label="Foto / Diagram BEFORE"
                  items={data.beforeImageItems}
                  onChange={(imgs) => updateSideImages('before', imgs)}
                  onError={(msg) => onNotify(msg, 'error')}
                />

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <label className={labelBase} htmlFor="kz-before-desc">
                      Description (BEFORE)
                    </label>
                    <EnhanceTextButton
                      field="beforeDescription"
                      value={data.beforeDescription}
                      contextTitle={data.title}
                      onApply={(val) => patchField('beforeDescription', val)}
                      onNotify={onNotify}
                    />
                  </div>
                  <textarea
                    id="kz-before-desc"
                    rows={8}
                    value={data.beforeDescription}
                    onChange={(e) =>
                      patchField('beforeDescription', e.target.value)
                    }
                    placeholder="- Jelaskan kondisi sebelum perbaikan&#10;- Cantumkan masalah, kapasitas, atau waktu proses awal..."
                    className={`${inputBase} leading-relaxed text-[13px]`}
                  />
                </div>
              </div>

              {/* RIGHT: AFTER */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="text-xs font-bold tracking-wider text-[#0000CC] uppercase">
                    AFTER (Sesudah Perbaikan)
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {data.afterImageItems.length}/{MAX_FREE_IMAGES} foto
                  </span>
                </div>

                <MultiImageDropzone
                  label="Foto / Diagram AFTER"
                  items={data.afterImageItems}
                  onChange={(imgs) => updateSideImages('after', imgs)}
                  onError={(msg) => onNotify(msg, 'error')}
                />

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <label className={labelBase} htmlFor="kz-after-desc">
                      Description (AFTER)
                    </label>
                    <EnhanceTextButton
                      field="afterDescription"
                      value={data.afterDescription}
                      contextTitle={data.title}
                      onApply={(val) => patchField('afterDescription', val)}
                      onNotify={onNotify}
                    />
                  </div>
                  <textarea
                    id="kz-after-desc"
                    rows={8}
                    value={data.afterDescription}
                    onChange={(e) =>
                      patchField('afterDescription', e.target.value)
                    }
                    placeholder="- Jelaskan perubahan yang dilakukan&#10;&#10;Note: Catatan penting berwarna merah"
                    className={`${inputBase} leading-relaxed text-[13px]`}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== STEP 2: BENCHMARK DATA & BENEFIT (QUANTITATIVE | QUALITATIVE SIDE BY SIDE) ==================== */}
        {activeSection === 'benchmarkBenefit' && (
          <div className="space-y-5">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Isi BENCHMARK DATA &amp; BENEFIT
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Isi data <span className="font-semibold text-slate-700">Quantitative</span> dan{' '}
                <span className="font-semibold text-slate-700">Qualitative</span> secara berdampingan untuk masing-masing bagian. Gunakan{' '}
                <span className="font-semibold text-[#0000CC]">Enhance Paragraf</span>{' '}
                untuk merapikan perhitungan dan narasi.
              </p>
            </div>

            {/* TOP BLOCK: BENCHMARK DATA (Quantitative | Qualitative Side-by-Side) */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-3.5 space-y-3">
              <div className="text-xs font-bold tracking-wider text-[#0000CC] uppercase border-b border-slate-200 pb-2">
                BENCHMARK DATA (Kondisi Awal)
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <label className={labelBase} htmlFor="kz-bench-quant">
                      QUANTITATIVE
                    </label>
                    <EnhanceTextButton
                      field="benchmarkQuantitative"
                      value={data.benchmarkQuantitativeText}
                      contextTitle={data.title}
                      onApply={(val) =>
                        patchField('benchmarkQuantitativeText', val)
                      }
                      onNotify={onNotify}
                    />
                  </div>
                  <textarea
                    id="kz-bench-quant"
                    rows={7}
                    value={data.benchmarkQuantitativeText}
                    onChange={(e) =>
                      patchField('benchmarkQuantitativeText', e.target.value)
                    }
                    placeholder="- Rata-rata waktu awal...&#10;= 150 detik per proses..."
                    className={`${inputBase} leading-relaxed text-[13px]`}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <label className={labelBase} htmlFor="kz-bench-qual">
                      QUALITATIVE
                    </label>
                    <EnhanceTextButton
                      field="benchmarkQualitative"
                      value={data.benchmarkQualitativeText}
                      contextTitle={data.title}
                      onApply={(val) =>
                        patchField('benchmarkQualitativeText', val)
                      }
                      onNotify={onNotify}
                    />
                  </div>
                  <textarea
                    id="kz-bench-qual"
                    rows={7}
                    value={data.benchmarkQualitativeText}
                    onChange={(e) =>
                      patchField('benchmarkQualitativeText', e.target.value)
                    }
                    placeholder="- Fatigue : Movement Manpower..."
                    className={`${inputBase} leading-relaxed text-[13px]`}
                  />
                </div>
              </div>
            </div>

            {/* BOTTOM BLOCK: BENEFIT (Quantitative | Qualitative Side-by-Side) */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/40 p-3.5 space-y-3">
              <div className="text-xs font-bold tracking-wider text-[#0000CC] uppercase border-b border-slate-200 pb-2">
                BENEFIT (Dampak Perbaikan)
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <label className={labelBase} htmlFor="kz-ben-quant">
                      QUANTITATIVE
                    </label>
                    <EnhanceTextButton
                      field="benefitQuantitative"
                      value={data.benefitQuantitativeText}
                      contextTitle={data.title}
                      onApply={(val) =>
                        patchField('benefitQuantitativeText', val)
                      }
                      onNotify={onNotify}
                    />
                  </div>
                  <textarea
                    id="kz-ben-quant"
                    rows={7}
                    value={data.benefitQuantitativeText}
                    onChange={(e) =>
                      patchField('benefitQuantitativeText', e.target.value)
                    }
                    placeholder="- Penghematan waktu / biaya...&#10;= 0 detik downtime..."
                    className={`${inputBase} leading-relaxed text-[13px]`}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <label className={labelBase} htmlFor="kz-ben-qual">
                      QUALITATIVE
                    </label>
                    <EnhanceTextButton
                      field="benefitQualitative"
                      value={data.benefitQualitativeText}
                      contextTitle={data.title}
                      onApply={(val) =>
                        patchField('benefitQualitativeText', val)
                      }
                      onNotify={onNotify}
                    />
                  </div>
                  <textarea
                    id="kz-ben-qual"
                    rows={7}
                    value={data.benefitQualitativeText}
                    onChange={(e) =>
                      patchField('benefitQualitativeText', e.target.value)
                    }
                    placeholder="- Persiapan proses lebih cepat..."
                    className={`${inputBase} leading-relaxed text-[13px]`}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== STEP 3: IDENTITAS, TIMELINE & KLASIFIKASI ==================== */}
        {activeSection === 'header' && (
          <div className="space-y-5">
            <div className="space-y-3.5">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Identitas Pembuat Ide
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lengkapi biodata pembuat Kaizen dan area kerja.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-name">
                    Name
                  </label>
                  <input
                    id="kz-name"
                    type="text"
                    value={data.name}
                    onChange={(e) => patchField('name', e.target.value)}
                    placeholder="Slamet Arifin"
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-nik">
                    NIK
                  </label>
                  <input
                    id="kz-nik"
                    type="text"
                    value={data.nik}
                    onChange={(e) => patchField('nik', e.target.value)}
                    placeholder="20070006200285"
                    className={`${inputBase} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-dept">
                    Department
                  </label>
                  <input
                    id="kz-dept"
                    type="text"
                    value={data.department}
                    onChange={(e) => patchField('department', e.target.value)}
                    placeholder="Production"
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-section">
                    Section
                  </label>
                  <input
                    id="kz-section"
                    type="text"
                    value={data.section}
                    onChange={(e) => patchField('section', e.target.value)}
                    placeholder="Export"
                    className={inputBase}
                  />
                </div>
              </div>
            </div>

            <hr className="border-slate-100" />

            <div className="space-y-3.5">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Idea Classification &amp; Period
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-3 items-start">
                <div>
                  <span className={`${labelBase} mb-1.5`}>
                    Tandai Kategori Dampak (Kotak Hitam)
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { key: 'quality', label: 'Quality' },
                        { key: 'cost', label: 'Cost' },
                        { key: 'delivery', label: 'Delivery' },
                        { key: 'safety', label: 'Safety' },
                      ] as const
                    ).map((item) => {
                      const active = data.classification[item.key];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => toggleClassification(item.key)}
                          className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'border-black bg-black text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`w-3 h-3 border ${
                              active
                                ? 'bg-white border-white'
                                : 'bg-white border-slate-400'
                            }`}
                          />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-period">
                    Period
                  </label>
                  <input
                    id="kz-period"
                    type="text"
                    value={data.period}
                    onChange={(e) => patchField('period', e.target.value)}
                    placeholder="2026"
                    className={`${inputBase} font-mono`}
                  />
                </div>
              </div>
            </div>

            <hr className="border-slate-100" />

            <div className="space-y-3.5">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Project Timeline, Area &amp; Registration No
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-area">
                    Project Area
                  </label>
                  <input
                    id="kz-area"
                    type="text"
                    value={data.projectArea}
                    onChange={(e) => patchField('projectArea', e.target.value)}
                    placeholder="Contoh: MVVS"
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-reg">
                    Registration No (Opsional)
                  </label>
                  <input
                    id="kz-reg"
                    type="text"
                    value={data.registrationNo}
                    onChange={(e) => patchField('registrationNo', e.target.value)}
                    placeholder="Kosongkan jika belum ada"
                    className={`${inputBase} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-start">
                    Start Date (Bulan / Tanggal)
                  </label>
                  <input
                    id="kz-start"
                    type="text"
                    value={data.startDate}
                    onChange={(e) => patchField('startDate', e.target.value)}
                    placeholder="Contoh: Oktober atau 01 Okt 2026"
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-finish">
                    Finish Date (Bulan / Tanggal)
                  </label>
                  <input
                    id="kz-finish"
                    type="text"
                    value={data.finishDate}
                    onChange={(e) => patchField('finishDate', e.target.value)}
                    placeholder="Contoh: Oktober atau 25 Okt 2026"
                    className={inputBase}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== STEP 4: APPROVAL, RATING & KOP DOKUMEN ==================== */}
        {activeSection === 'approvalRating' && (
          <div className="space-y-6">
            {/* Komentar Manajemen */}
            <div className="space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Komentar Manajemen &amp; Juri (Opsional)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-comment-pm">
                    Comment Plant Manager/ COO
                  </label>
                  <textarea
                    id="kz-comment-pm"
                    rows={2}
                    value={data.commentPlantManager}
                    onChange={(e) =>
                      patchField('commentPlantManager', e.target.value)
                    }
                    placeholder="Catatan dari Plant Manager / COO..."
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-comment-judges">
                    Comment Judges
                  </label>
                  <textarea
                    id="kz-comment-judges"
                    rows={2}
                    value={data.commentJudges}
                    onChange={(e) => patchField('commentJudges', e.target.value)}
                    placeholder="Catatan evaluasi juri..."
                    className={inputBase}
                  />
                </div>
              </div>
            </div>

            <hr className="border-slate-100" />

            {/* Rating Idea */}
            <div className="space-y-3">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Rating Idea
              </h3>
              <div className="grid grid-cols-1 gap-2.5">
                {(
                  [
                    {
                      key: 'toStandarized',
                      title: 'To Standarized',
                      codes: STANDARIZED_CODES,
                    },
                    {
                      key: 'toImprove',
                      title: 'To Improve',
                      codes: IMPROVE_CODES,
                    },
                    {
                      key: 'toCreate',
                      title: 'To Create',
                      codes: CREATE_CODES,
                    },
                  ] as const
                ).map((group) => (
                  <div
                    key={group.key}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                      {group.title}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {group.codes.map((code, idx) => {
                        const selected = data.rating[group.key].includes(code);
                        const isLetter = idx === 0;
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() => toggleRating(group.key, code)}
                            className={`w-8 h-8 rounded border font-mono text-xs font-bold transition-colors cursor-pointer ${
                              selected
                                ? 'border-[#0000CC] bg-[#0000CC] text-white'
                                : isLetter
                                ? 'border-slate-300 bg-[#FFFF00] text-black'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {code}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-paraf">
                    Initial &amp; Paraf Penilai
                  </label>
                  <input
                    id="kz-paraf"
                    type="text"
                    value={data.rating.initialParaf}
                    onChange={(e) =>
                      onUpdateData((prev) => ({
                        ...prev,
                        updatedAt: new Date().toISOString(),
                        rating: {
                          ...prev.rating,
                          initialParaf: e.target.value,
                        },
                      }))
                    }
                    placeholder="Inisial / paraf penilai"
                    className={`${inputBase} font-mono`}
                  />
                </div>
              </div>
            </div>

            <hr className="border-slate-100" />

            {/* Persetujuan Sign & Initial */}
            <div className="space-y-3.5">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Persetujuan (Sign &amp; Initial)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    { key: 'ideasCreator', label: 'Ideas Creator' },
                    { key: 'directSuperior', label: 'Direct Superior' },
                    { key: 'deptHead', label: 'Dept. Head' },
                    { key: 'plantManager', label: 'Plant Manager' },
                  ] as const
                ).map((role) => {
                  const entry = data.approvals[role.key];
                  return (
                    <div
                      key={role.key}
                      className="rounded-lg border border-slate-200 p-3 space-y-2.5"
                    >
                      <div className="text-xs font-bold text-[#0000CC]">
                        {role.label}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className={`${labelBase} mb-1`}>Sign</label>
                          <input
                            type="text"
                            value={entry.signText}
                            onChange={(e) =>
                              updateApproval(role.key, {
                                signText: e.target.value,
                              })
                            }
                            placeholder="Opsional"
                            className={inputBase}
                          />
                        </div>
                        <div>
                          <label className={`${labelBase} mb-1`}>Initial</label>
                          <input
                            type="text"
                            value={entry.initial}
                            onChange={(e) =>
                              updateApproval(role.key, {
                                initial: e.target.value,
                              })
                            }
                            placeholder="S.Arifin"
                            className={inputBase}
                          />
                        </div>
                      </div>
                      <ImageDropzone
                        label="Paraf / Tanda Tangan (Opsional)"
                        hint="Drop PNG/JPG tanda tangan"
                        value={entry.signImage}
                        onChange={(v) =>
                          updateApproval(role.key, { signImage: v })
                        }
                        onError={(msg) => onNotify(msg, 'error')}
                        compact
                        preservePng
                        maxDimension={500}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <hr className="border-slate-100" />

            {/* Kop Dokumen & Logo */}
            <div className="space-y-3.5">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Kop Dokumen &amp; Logo Perusahaan
              </h3>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
                <span className="text-xs font-medium text-slate-700">
                  Tampilkan Logo Bawaan (Banshu Biru)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    patchField('useDefaultLogo', !data.useDefaultLogo)
                  }
                  className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer transition-colors ${
                    data.useDefaultLogo
                      ? 'bg-[#0000CC] text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {data.useDefaultLogo ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>
              <ImageDropzone
                label="Ganti dengan Logo Custom (Opsional)"
                hint="Tarik & lepas logo PNG/JPG untuk mengganti logo bawaan"
                value={data.logoImage}
                onChange={(v) => patchField('logoImage', v)}
                onError={(msg) => onNotify(msg, 'error')}
                compact
                preservePng
                maxDimension={600}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-banner-title">
                    Judul Kop Utama
                  </label>
                  <input
                    id="kz-banner-title"
                    type="text"
                    value={data.bannerTitle}
                    onChange={(e) => patchField('bannerTitle', e.target.value)}
                    placeholder="Sugestion System Form"
                    className={inputBase}
                  />
                </div>
                <div>
                  <label className={`${labelBase} mb-1.5`} htmlFor="kz-doc-code">
                    Kode Dokumen (Opsional)
                  </label>
                  <input
                    id="kz-doc-code"
                    type="text"
                    value={data.documentCode}
                    onChange={(e) => patchField('documentCode', e.target.value)}
                    placeholder="Kosongkan agar bersih"
                    className={`${inputBase} font-mono`}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== STEP 5: TEMPLATE .XLSX ASLI & WARNA ==================== */}
        {activeSection === 'templateStyle' && (
          <div className="space-y-6">
            <div className="space-y-3">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Template Excel Asli (.xlsx) — Opsional
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Secara bawaan, hasil Export Excel sudah 100% mengikuti warna biru{' '}
                  <span className="font-mono">#0000CC</span>, abu-abu, kotak hitam, dan kuning{' '}
                  <span className="font-mono">#FFFF00</span> persis seperti format Anda serta mendukung auto-fit 1 halaman A4. Jika ingin menulis langsung ke file{' '}
                  <span className="font-mono font-semibold">.xlsx</span> internal kantor Anda, unggah di sini.
                </p>
              </div>

              <input
                ref={xlsxInputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleXlsxFile(f);
                  e.target.value = '';
                }}
                className="hidden"
              />

              {uploadedTemplate ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-emerald-950 truncate">
                          {uploadedTemplate.fileName}
                        </div>
                        <div className="text-[11px] text-emerald-800 mt-0.5">
                          Sheet: {uploadedTemplate.sheetName} · Aktif saat Export Excel
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSetUploadedTemplate(null)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:text-red-800 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Lepas</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => xlsxInputRef.current?.click()}
                    className="w-full rounded-md border border-emerald-700/20 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 transition-colors cursor-pointer"
                  >
                    Ganti File Template .xlsx
                  </button>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => xlsxInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      xlsxInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingXlsx(true);
                  }}
                  onDragLeave={() => setIsDraggingXlsx(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingXlsx(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) void handleXlsxFile(f);
                  }}
                  className={`flex flex-col items-center justify-center rounded-lg border border-dashed p-4 text-center cursor-pointer transition-colors ${
                    isDraggingXlsx
                      ? 'border-blue-600 bg-blue-50'
                      : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
                  }`}
                >
                  <Upload className="w-5 h-5 text-slate-500 mb-1.5" />
                  <p className="text-xs font-semibold text-slate-800">
                    {isParsingXlsx
                      ? 'Membaca file Excel...'
                      : 'Tarik & lepas file .xlsx asli (opsional)'}
                  </p>
                </div>
              )}
            </div>

            <hr className="border-slate-200" />

            <ImageDropzone
              label="Gambar Kop Penuh Atas (Opsional)"
              hint="Drop gambar kop header utuh jika ingin mengganti kop teks"
              value={data.bannerImage}
              onChange={(v) => patchField('bannerImage', v)}
              onError={(msg) => onNotify(msg, 'error')}
              compact
              preservePng
              maxDimension={1400}
            />

            <hr className="border-slate-200" />

            <div className="space-y-4">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Preset &amp; Kustomisasi Warna Sheet
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SHEET_THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => patchTheme(preset.theme)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="truncate">{preset.name}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-slate-300"
                        style={{ backgroundColor: preset.theme.primaryBlue }}
                      />
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-slate-300"
                        style={{ backgroundColor: preset.theme.labelBg }}
                      />
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-slate-300"
                        style={{ backgroundColor: preset.theme.ratingLetterBg }}
                      />
                    </span>
                  </button>
                ))}
              </div>

              <div>
                <label className={`${labelBase} mb-1.5`} htmlFor="kz-font-family">
                  Font Lembar &amp; Excel
                </label>
                <select
                  id="kz-font-family"
                  value={data.theme.fontFamily}
                  onChange={(e) =>
                    patchTheme({
                      fontFamily: e.target.value as SheetThemeConfig['fontFamily'],
                    })
                  }
                  className={inputBase}
                >
                  <option value="Arial">Arial (Sesuai Template)</option>
                  <option value="Calibri">Calibri</option>
                  <option value="Tahoma">Tahoma</option>
                  <option value="Times New Roman">Times New Roman</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    { key: 'primaryBlue', label: 'Biru Utama' },
                    { key: 'beforeHeaderBg', label: 'Bar BEFORE' },
                    { key: 'afterHeaderBg', label: 'Bar AFTER' },
                    { key: 'benchmarkHeaderBg', label: 'Bar BENCHMARK' },
                    { key: 'benefitHeaderBg', label: 'Bar BENEFIT' },
                    { key: 'titleBoxBg', label: 'Latar Judul' },
                    { key: 'labelBg', label: 'Abu-abu Label' },
                    { key: 'subHeaderBg', label: 'Bar Description' },
                    { key: 'ratingLetterBg', label: 'Kuning A / B / C' },
                    { key: 'initialTextColor', label: 'Warna Initial' },
                  ] as Array<{ key: keyof SheetThemeConfig; label: string }>
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 cursor-pointer hover:bg-slate-50"
                  >
                    <span className="text-xs font-medium text-slate-700 truncate">
                      {item.label}
                    </span>
                    <input
                      type="color"
                      value={String(data.theme[item.key])}
                      onChange={(e) =>
                        patchTheme({ [item.key]: e.target.value })
                      }
                      className="w-7 h-6 rounded border border-slate-200 cursor-pointer bg-transparent shrink-0"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Guided Step Footer Bar */}
      <div className="border-t border-slate-200 bg-slate-50/80 px-4 py-2.5 flex items-center justify-between gap-2 shrink-0">
        {prevTab ? (
          <button
            type="button"
            onClick={() => goToSection(prevTab.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{prevTab.shortLabel}</span>
          </button>
        ) : (
          <span className="text-[11px] text-slate-500">
            Langkah 1 dari 5 · Mulai dari inti improvement
          </span>
        )}

        {nextTab ? (
          <button
            type="button"
            onClick={() => goToSection(nextTab.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0000CC] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0000AA] transition-colors cursor-pointer"
          >
            <span>Lanjut: {nextTab.shortLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <span className="text-[11px] font-medium text-emerald-700">
            Semua langkah selesai · Siap cetak A4
          </span>
        )}
      </div>
    </div>
  );
};
