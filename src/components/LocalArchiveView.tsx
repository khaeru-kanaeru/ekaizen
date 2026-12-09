import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { IdeaClassification, KaizenSheetData } from '../types/kaizen';

interface LocalArchiveViewProps {
  items: KaizenSheetData[];
  currentSheetId: string;
  onOpenSheet: (sheet: KaizenSheetData) => void;
  onDuplicateSheet: (sheet: KaizenSheetData) => void;
  onDeleteSheet: (id: string) => void;
  onExportExcelItem: (sheet: KaizenSheetData) => void;
  onSaveCurrentToArchive: () => void;
  onImportBackup: (sheets: KaizenSheetData[]) => void;
  onNotify: (message: string, type?: 'info' | 'error') => void;
}

type ClassificationFilter = 'all' | keyof IdeaClassification;

const FILTER_OPTIONS: Array<{ id: ClassificationFilter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'quality', label: 'Quality' },
  { id: 'cost', label: 'Cost' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'safety', label: 'Safety' },
];

function formatUpdatedDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const LocalArchiveView: React.FC<LocalArchiveViewProps> = ({
  items,
  currentSheetId,
  onOpenSheet,
  onDuplicateSheet,
  onDeleteSheet,
  onExportExcelItem,
  onSaveCurrentToArchive,
  onImportBackup,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ClassificationFilter>('all');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== 'all' && !item.classification[filter]) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        item.registrationNo,
        item.title,
        item.name,
        item.department,
        item.section,
        item.projectArea,
        item.period,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [items, query, filter]);

  const handleDownloadJsonBackup = () => {
    const payload = JSON.stringify(items, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KaizenSheet_Arsip_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Cadangan arsip JSON berhasil diunduh.');
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed)) {
          throw new Error('Format file JSON tidak sesuai.');
        }
        const valid = parsed.filter(
          (row): row is KaizenSheetData =>
            row && typeof row === 'object' && typeof row.id === 'string'
        );
        if (valid.length === 0) {
          throw new Error('Tidak ditemukan data Kaizen yang valid di file ini.');
        }
        onImportBackup(valid);
      } catch (err) {
        onNotify(
          err instanceof Error ? err.message : 'Gagal mengimpor file JSON.',
          'error'
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Arsip Kaizen Lokal
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Seluruh dokumen tersimpan langsung di penyimpanan browser perangkat ini tanpa perlu akun.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportJsonFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Impor JSON</span>
          </button>
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleDownloadJsonBackup}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor Cadangan</span>
          </button>
          <button
            type="button"
            onClick={onSaveCurrentToArchive}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162C49] transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Simpan Lembar Aktif</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul, No. Registrasi, kreator, atau departemen..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg overflow-x-auto">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === opt.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Archive List or Empty State */}
      {items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-14 text-center">
          <FolderOpen className="w-9 h-9 text-slate-300 mx-auto mb-3" />
          <h2 className="font-display text-base font-bold text-slate-900">
            Belum Ada Arsip Tersimpan
          </h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
            Simpan Kaizen One Sheet yang sedang Anda buat ke arsip lokal agar mudah dibuka kembali, diduplikasi, atau dicetak kapan saja.
          </p>
          <button
            type="button"
            onClick={onSaveCurrentToArchive}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162C49] transition-colors cursor-pointer"
          >
            <span>Simpan Lembar Saat Ini ke Arsip</span>
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            Tidak ada dokumen yang cocok dengan pencarian atau filter Anda.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setFilter('all');
            }}
            className="mt-3 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
          >
            Reset pencarian
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
          {filteredItems.map((sheet) => {
            const isCurrent = sheet.id === currentSheetId;
            const activeClasses = (
              [
                sheet.classification.quality ? 'Quality' : null,
                sheet.classification.cost ? 'Cost' : null,
                sheet.classification.delivery ? 'Delivery' : null,
                sheet.classification.safety ? 'Safety' : null,
              ].filter(Boolean) as string[]
            ).join(', ');

            return (
              <div
                key={sheet.id}
                className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#1E3A5F]">
                      {sheet.registrationNo || 'Tanpa No. Reg'}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      /
                    </span>
                    <h3 className="font-display text-sm font-bold text-slate-900 truncate max-w-xl">
                      {sheet.title || 'Kaizen Tanpa Judul'}
                    </h3>
                    {isCurrent && (
                      <span className="text-xs font-semibold text-blue-700">
                        · Sedang dibuka
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                    <span>{sheet.name || 'Kreator belum diisi'}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {[sheet.department, sheet.section]
                        .filter(Boolean)
                        .join(' / ') || 'Departemen belum diisi'}
                    </span>
                    {activeClasses && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-700 font-medium">
                          {activeClasses}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      Diperbarui {formatUpdatedDate(sheet.updatedAt)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenSheet(sheet)}
                    className="px-3 py-1.5 rounded-lg bg-[#1E3A5F] text-white text-xs font-semibold hover:bg-[#162C49] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Buka
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportExcelItem(sheet)}
                    title="Export Excel (.xlsx)"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateSheet(sheet)}
                    title="Duplikasi dokumen"
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSheet(sheet.id)}
                    title="Hapus dari arsip"
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:border-red-200 hover:text-red-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
