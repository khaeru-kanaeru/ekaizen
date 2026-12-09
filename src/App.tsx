import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FileDown,
  FilePlus2,
  FileSpreadsheet,
  Palette,
  Printer,
  RotateCcw,
  Save,
  ZoomIn,
} from 'lucide-react';
import { KaizenFormEditor } from './components/KaizenFormEditor';
import { KaizenOneSheetPreview } from './components/KaizenOneSheetPreview';
import { LocalArchiveView } from './components/LocalArchiveView';
import {
  ScaledSheetViewport,
  ZoomMode,
} from './components/ScaledSheetViewport';
import {
  FormSectionId,
  KaizenSheetData,
  SheetThemeConfig,
  UploadedExcelTemplateMeta,
  WorkspaceView,
} from './types/kaizen';
import { exportKaizenToExcel } from './utils/exportExcel';
import { exportKaizenToPdf } from './utils/exportPdf';
import { computeSmartSheetLayout } from './utils/sheetLayout';
import {
  createEmptyKaizenSheet,
  createSampleKaizenSheet,
  generateId,
  loadArchiveList,
  loadCurrentDraft,
  loadUploadedExcelTemplate,
  saveArchiveList,
  saveCurrentDraft,
  saveUploadedExcelTemplate,
} from './utils/storage';

interface ToastMessage {
  id: number;
  text: string;
  type: 'info' | 'error';
}

const NAV_VIEWS: Array<{ id: WorkspaceView; label: string }> = [
  { id: 'split', label: 'Editor & Preview' },
  { id: 'form', label: 'Formulir' },
  { id: 'sheet', label: 'Pratinjau Sheet' },
  { id: 'archive', label: 'Arsip Lokal' },
];

export default function App() {
  const [data, setData] = useState<KaizenSheetData>(() => loadCurrentDraft());
  const [archive, setArchive] = useState<KaizenSheetData[]>(() =>
    loadArchiveList()
  );
  const [uploadedTemplate, setUploadedTemplate] =
    useState<UploadedExcelTemplateMeta | null>(() =>
      loadUploadedExcelTemplate()
    );
  const [view, setView] = useState<WorkspaceView>('split');
  const [activeSection, setActiveSection] = useState<FormSectionId>('beforeAfter');
  const [zoom, setZoom] = useState<ZoomMode>('fit');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>(
    'saved'
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const sheetLayout = useMemo(() => computeSmartSheetLayout(data), [data]);

  const sheetPreviewRef = useRef<HTMLDivElement | null>(null);
  const printSheetRef = useRef<HTMLDivElement | null>(null);

  const notify = useCallback((text: string, type: 'info' | 'error' = 'info') => {
    const id = Date.now();
    setToast({ id, text, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3600);
  }, []);

  // Auto-save working sheet to localStorage
  useEffect(() => {
    setSaveState('saving');
    const timer = window.setTimeout(() => {
      const ok = saveCurrentDraft(data);
      setSaveState(ok ? 'saved' : 'error');
      if (!ok) {
        notify(
          'Penyimpanan lokal hampir penuh. Coba hapus foto berukuran besar atau arsip lama.',
          'error'
        );
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [data, notify]);

  const handleSetUploadedTemplate = (
    meta: UploadedExcelTemplateMeta | null,
    extractedTheme?: Partial<SheetThemeConfig>
  ) => {
    const ok = saveUploadedExcelTemplate(meta);
    if (!ok) {
      notify(
        'File template .xlsx terlalu besar untuk localStorage browser. Coba kompres gambar di dalam template Excel Anda.',
        'error'
      );
      return;
    }

    setUploadedTemplate(meta);
    if (meta) {
      setData((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        bannerImage: meta.extractedBannerImage || prev.bannerImage,
        theme: {
          ...prev.theme,
          ...(extractedTheme || {}),
        },
      }));
      notify(
        `Template "${meta.fileName}" aktif! Warna, kop, dan format Excel asli disinkronkan.`
      );
    } else {
      notify('Template Excel asli dilepas. Kembali ke format standar 80×77.');
    }
  };

  const handleSelectSectionFromSheet = (section: FormSectionId) => {
    setActiveSection(section);
    if (view === 'sheet') {
      setView('split');
    }
  };

  const handleSaveToArchive = () => {
    const now = new Date().toISOString();
    const snapshot: KaizenSheetData = { ...data, updatedAt: now };
    setArchive((prev) => {
      const exists = prev.some((item) => item.id === snapshot.id);
      const next = exists
        ? prev.map((item) => (item.id === snapshot.id ? snapshot : item))
        : [snapshot, ...prev];
      const ok = saveArchiveList(next);
      if (ok) {
        notify(
          exists
            ? 'Dokumen di Arsip Lokal berhasil diperbarui.'
            : 'Kaizen One Sheet berhasil disimpan ke Arsip Lokal.'
        );
      } else {
        notify('Gagal menyimpan arsip: kuota localStorage penuh.', 'error');
      }
      return next;
    });
  };

  const handleNewEmptySheet = () => {
    setData(createEmptyKaizenSheet(data.theme));
    setActiveSection('beforeAfter');
    if (view === 'archive') setView('split');
    notify('Lembar Kaizen kosong siap diisi dari Before & After.');
  };

  const handleLoadSample = () => {
    setData(createSampleKaizenSheet(data.theme));
    setActiveSection('beforeAfter');
    if (view === 'archive') setView('split');
    notify('Contoh Kaizen One Sheet berhasil dimuat.');
  };

  const handleOpenArchiveSheet = (sheet: KaizenSheetData) => {
    setData(sheet);
    setView('split');
    setActiveSection('beforeAfter');
    notify(`Membuka "${sheet.title || sheet.registrationNo || 'Dokumen Kaizen'}".`);
  };

  const handleDuplicateArchiveSheet = (sheet: KaizenSheetData) => {
    const now = new Date().toISOString();
    const copy: KaizenSheetData = {
      ...sheet,
      id: generateId('sheet'),
      createdAt: now,
      updatedAt: now,
      title: sheet.title ? `${sheet.title} (Salinan)` : 'Salinan Kaizen',
    };
    setArchive((prev) => {
      const next = [copy, ...prev];
      saveArchiveList(next);
      return next;
    });
    notify('Dokumen berhasil diduplikasi di Arsip Lokal.');
  };

  const handleDeleteArchiveSheet = (id: string) => {
    setArchive((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveArchiveList(next);
      return next;
    });
    notify('Dokumen dihapus dari Arsip Lokal.');
  };

  const handleImportBackup = (imported: KaizenSheetData[]) => {
    setArchive((prev) => {
      const existingIds = new Set(prev.map((i) => i.id));
      const merged = [
        ...imported.filter((i) => !existingIds.has(i.id)),
        ...prev,
      ];
      saveArchiveList(merged);
      return merged;
    });
    notify(`${imported.length} dokumen berhasil diimpor ke Arsip Lokal.`);
  };

  const handleExportExcel = async (targetSheet: KaizenSheetData = data) => {
    setIsExportingExcel(true);
    try {
      await exportKaizenToExcel(targetSheet, uploadedTemplate);
      notify(
        uploadedTemplate
          ? `Export Excel selesai menggunakan template asli "${uploadedTemplate.fileName}".`
          : 'File Excel (.xlsx) format 80×77 siap cetak berhasil diunduh.'
      );
    } catch (err) {
      notify(
        err instanceof Error
          ? `Gagal ekspor Excel: ${err.message}`
          : 'Gagal mengekspor ke Excel.',
        'error'
      );
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportPdf = async () => {
    const node = printSheetRef.current || sheetPreviewRef.current;
    if (!node) {
      notify('Pratinjau sheet belum siap untuk diekspor.', 'error');
      return;
    }

    setIsExportingPdf(true);
    try {
      await new Promise((r) => window.requestAnimationFrame(() => r(undefined)));
      await exportKaizenToPdf(node, data);
      notify('File PDF A4 Landscape siap cetak berhasil diunduh.');
    } catch (err) {
      notify(
        err instanceof Error
          ? `Gagal ekspor PDF: ${err.message}`
          : 'Gagal mengekspor ke PDF.',
        'error'
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F8] text-slate-900">
      {/* ================= TOP BAR (Strict 3-Zone Contract) ================= */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => setView('split')}
          className="font-display text-lg font-extrabold tracking-tight text-[#1E3A5F] whitespace-nowrap shrink-0 cursor-pointer"
        >
          KaizenSheet
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav
          aria-label="Navigasi tampilan"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_VIEWS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`relative py-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-[#1E3A5F] font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.id === 'archive' && archive.length > 0
                  ? `${item.label} (${archive.length})`
                  : item.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#1E3A5F]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162C49] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Sheet</span>
          </button>
        </div>
      </header>

      {/* Mobile Navigation Bar */}
      <div className="no-print md:hidden bg-white border-b border-slate-200 px-3 py-2 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {NAV_VIEWS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1E3A5F] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.id === 'archive' && archive.length > 0
                  ? `${item.label} (${archive.length})`
                  : item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= WORKSPACE TOOLBAR ================= */}
      {view !== 'archive' && (
        <div className="no-print bg-white border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Document Lifecycle & Template Shortcut */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveToArchive}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5 text-[#1E3A5F]" />
              <span>Simpan Arsip</span>
            </button>
            <button
              type="button"
              onClick={handleNewEmptySheet}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-slate-500" />
              <span>Kosong</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>Contoh</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSection('templateStyle');
                if (view === 'sheet') setView('split');
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                uploadedTemplate
                  ? 'border-emerald-700/25 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>
                {uploadedTemplate
                  ? 'Template .xlsx Aktif'
                  : 'Template .xlsx & Warna'}
              </span>
            </button>

            <span className="hidden xl:inline-flex items-center gap-1.5 text-xs text-slate-500 pl-1">
              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                {saveState === 'saving'
                  ? 'Menyimpan...'
                  : saveState === 'error'
                  ? 'Gagal simpan lokal'
                  : 'Tersimpan lokal'}
              </span>
            </span>
          </div>

          {/* Right: Zoom & Export Excel / PDF */}
          <div className="flex flex-wrap items-center gap-2">
            {view !== 'form' && (
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
                <ZoomIn className="w-3.5 h-3.5 text-slate-500 ml-2 mr-1 hidden sm:block" />
                {(
                  [
                    { val: 'fit', label: 'Fit' },
                    { val: 0.75, label: '75%' },
                    { val: 1, label: '100%' },
                    { val: 1.2, label: '120%' },
                  ] as Array<{ val: ZoomMode; label: string }>
                ).map((z) => (
                  <button
                    key={String(z.val)}
                    type="button"
                    onClick={() => setZoom(z.val)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                      zoom === z.val
                        ? 'bg-white text-slate-900 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {z.label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={isExportingExcel}
              onClick={() => void handleExportExcel(data)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/25 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>
                {isExportingExcel ? 'Membuat Excel...' : 'Export Excel (.xlsx)'}
              </span>
            </button>

            <button
              type="button"
              disabled={isExportingPdf}
              onClick={() => void handleExportPdf()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700/25 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>
                {isExportingPdf ? 'Membuat PDF...' : 'Export PDF'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ================= MAIN CONTENT AREA ================= */}
      <main className="no-print flex-1 flex flex-col min-h-0">
        {view === 'archive' ? (
          <LocalArchiveView
            items={archive}
            currentSheetId={data.id}
            onOpenSheet={handleOpenArchiveSheet}
            onDuplicateSheet={handleDuplicateArchiveSheet}
            onDeleteSheet={handleDeleteArchiveSheet}
            onExportExcelItem={(sheet) => void handleExportExcel(sheet)}
            onSaveCurrentToArchive={handleSaveToArchive}
            onImportBackup={handleImportBackup}
            onNotify={notify}
          />
        ) : view === 'form' ? (
          <div className="max-w-5xl mx-auto w-full flex-1 p-4 sm:p-6">
            <KaizenFormEditor
              data={data}
              activeSection={activeSection}
              uploadedTemplate={uploadedTemplate}
              onSectionChange={setActiveSection}
              onUpdateData={setData}
              onSetUploadedTemplate={handleSetUploadedTemplate}
              onNotify={notify}
            />
          </div>
        ) : view === 'sheet' ? (
          <div className="flex-1 min-h-[calc(100vh-116px)] flex flex-col">
            <div className="px-4 sm:px-6 pt-3 pb-1 flex items-center justify-between text-xs text-slate-500">
              <span>
                Klik bagian mana pun di lembar untuk mengedit, atau seret gambar langsung ke kotak BEFORE / AFTER.
              </span>
              <span className="font-mono tabular-nums hidden sm:inline text-slate-600">
                {sheetLayout.isExpanded
                  ? `Auto-Fit A4 · ${sheetLayout.width}×${sheetLayout.height}px`
                  : 'A4 Landscape · 1 Halaman'}
              </span>
            </div>
            <div className="flex-1 min-h-0">
              <ScaledSheetViewport
                data={data}
                zoom={zoom}
                isExporting={isExportingPdf}
                sheetRef={sheetPreviewRef}
                onSelectSection={handleSelectSectionFromSheet}
                onUpdateData={setData}
                onNotify={notify}
              />
            </div>
          </div>
        ) : (
          /* SPLIT MODE */
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-[540px_1fr] xl:grid-cols-[600px_1fr] lg:h-[calc(100vh-108px)] min-h-0">
            <section
              aria-label="Formulir isian Kaizen"
              className="p-3 sm:p-4 lg:pr-2 lg:h-full lg:overflow-hidden flex flex-col min-h-[540px]"
            >
              <KaizenFormEditor
                data={data}
                activeSection={activeSection}
                uploadedTemplate={uploadedTemplate}
                onSectionChange={setActiveSection}
                onUpdateData={setData}
                onSetUploadedTemplate={handleSetUploadedTemplate}
                onNotify={notify}
              />
            </section>

            <section
              aria-label="Pratinjau Kaizen One Sheet"
              className="flex flex-col lg:h-full min-h-[420px] lg:overflow-hidden"
            >
              <div className="px-4 pt-3 pb-0.5 flex items-center justify-between gap-4 text-xs text-slate-500 shrink-0">
                <span className="truncate">
                  {uploadedTemplate
                    ? `Mode Template Asli: ${uploadedTemplate.fileName}`
                    : 'Paragraf otomatis rata kanan-kiri · Skala cerdas menjaga rasio A4 Landscape'}
                </span>
                <span className="font-mono tabular-nums shrink-0 text-slate-600">
                  {sheetLayout.isExpanded
                    ? `Auto-Fit A4 · ${sheetLayout.width}×${sheetLayout.height}px`
                    : 'A4 Landscape'}
                </span>
              </div>
              <div className="flex-1 min-h-0">
                <ScaledSheetViewport
                  data={data}
                  zoom={zoom}
                  isExporting={isExportingPdf}
                  sheetRef={sheetPreviewRef}
                  onSelectSection={handleSelectSectionFromSheet}
                  onUpdateData={setData}
                  onNotify={notify}
                />
              </div>
            </section>
          </div>
        )}
      </main>

      {/* ================= DEDICATED PRINT & PDF EXPORT A4 LANDSCAPE SHEET ================= */}
      <div
        aria-hidden="true"
        className="print-only-container fixed -left-[20000px] top-0 pointer-events-none"
      >
        <KaizenOneSheetPreview
          data={data}
          isExporting
          sheetRef={printSheetRef}
        />
      </div>

      {/* ================= TOAST FEEDBACK ================= */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border px-4 py-2.5 text-xs font-semibold shadow-lg transition-all ${
            toast.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-slate-200 bg-slate-900 text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
