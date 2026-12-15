import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react';
import { IdeaClassification, KaizenSheetData } from '../types/kaizen';
import { getApiUrl, STATIC_HOST_AI_ERROR } from '../utils/api';

interface GeneratedDraftPayload {
  title: string;
  beforeDescription: string;
  afterDescription: string;
  benchmarkQuantitativeText: string;
  benchmarkQualitativeText: string;
  benefitQuantitativeText: string;
  benefitQualitativeText: string;
  classification: IdeaClassification;
}

interface KaizenAutoGeneratorCardProps {
  data: KaizenSheetData;
  onUpdateData: (updater: (prev: KaizenSheetData) => KaizenSheetData) => void;
  onNotify: (message: string, type?: 'info' | 'error') => void;
}

const textareaBase =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-900 placeholder:text-slate-400 leading-relaxed transition-colors focus:border-[#0000CC] focus:outline-none focus:ring-2 focus:ring-[#0000CC]/15';

export const KaizenAutoGeneratorCard: React.FC<KaizenAutoGeneratorCardProps> = ({
  data,
  onUpdateData,
  onNotify,
}) => {
  const [isOpen, setIsOpen] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [previousSnapshot, setPreviousSnapshot] =
    useState<GeneratedDraftPayload | null>(null);

  const problemText = data.problemSummary ?? '';
  const improvementText = data.improvementSummary ?? '';

  const updateBrief = (
    field: 'problemSummary' | 'improvementSummary',
    value: string
  ) => {
    onUpdateData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      [field]: value,
    }));
  };

  const handleGenerate = async () => {
    if (!problemText.trim() && !improvementText.trim()) {
      onNotify(
        'Jelaskan dulu masalah dan/atau ide perbaikannya sebelum membuat isi otomatis.',
        'error'
      );
      return;
    }

    setIsGenerating(true);
    try {
      const res = await fetch(getApiUrl('/api/generate-kaizen-draft'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemDescription: problemText,
          improvementIdea: improvementText,
        }),
      });

      if (res.status === 405) {
        throw new Error(STATIC_HOST_AI_ERROR);
      }

      const payload = (await res.json().catch(() => ({}))) as {
        draft?: GeneratedDraftPayload;
        error?: string;
      };

      if (!res.ok || !payload.draft) {
        throw new Error(
          payload.error || 'Gagal membuat isi Kaizen otomatis. Coba lagi.'
        );
      }

      const generated = payload.draft;

      setPreviousSnapshot({
        title: data.title,
        beforeDescription: data.beforeDescription,
        afterDescription: data.afterDescription,
        benchmarkQuantitativeText: data.benchmarkQuantitativeText,
        benchmarkQualitativeText: data.benchmarkQualitativeText,
        benefitQuantitativeText: data.benefitQuantitativeText,
        benefitQualitativeText: data.benefitQualitativeText,
        classification: { ...data.classification },
      });

      onUpdateData((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        title: generated.title || prev.title,
        beforeDescription: generated.beforeDescription || prev.beforeDescription,
        afterDescription: generated.afterDescription || prev.afterDescription,
        benchmarkQuantitativeText:
          generated.benchmarkQuantitativeText || prev.benchmarkQuantitativeText,
        benchmarkQualitativeText:
          generated.benchmarkQualitativeText || prev.benchmarkQualitativeText,
        benefitQuantitativeText:
          generated.benefitQuantitativeText || prev.benefitQuantitativeText,
        benefitQualitativeText:
          generated.benefitQualitativeText || prev.benefitQualitativeText,
        classification: {
          ...prev.classification,
          ...generated.classification,
        },
      }));

      onNotify(
        'Judul, deskripsi Before/After, Benchmark, Benefit, dan Klasifikasi berhasil diisi otomatis!'
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke layanan pembuat draf otomatis.',
        'error'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUndo = () => {
    if (!previousSnapshot) return;
    onUpdateData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      ...previousSnapshot,
    }));
    setPreviousSnapshot(null);
    onNotify('Hasil otomatis dibatalkan dan dikembalikan ke teks sebelumnya.');
  };

  return (
    <div className="rounded-lg border border-[#0000CC]/20 bg-[#F7F9FF] overflow-hidden">
      {/* Header Bar */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#EFF3FF] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Wand2 className="w-4 h-4 text-[#0000CC] shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-xs font-bold text-slate-900">
              Jelaskan Masalah &amp; Perbaikan — Isi Otomatis Semua Bagian
            </div>
            {!isOpen && (
              <div className="text-[11px] text-slate-500 truncate">
                Ceritakan masalah &amp; solusi Kaizen untuk mengisi Deskripsi, Benchmark, dan Benefit otomatis
              </div>
            )}
          </div>
        </div>
        <span className="text-slate-500 shrink-0">
          {isOpen ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </span>
      </button>

      {/* Body */}
      {isOpen && (
        <div className="px-3.5 pb-3.5 pt-1 space-y-3 border-t border-[#0000CC]/10">
          <p className="text-[11.5px] text-slate-600 leading-relaxed">
            Cukup jelaskan dengan bahasa santai apa masalah di lapangan dan perbaikan Kaizen yang dilakukan (sertakan angka/waktu jika ada), lalu klik tombol di bawah untuk mengisi otomatis{' '}
            <span className="font-semibold text-slate-800">
              Judul, Before/After, Benchmark, Benefit, dan Klasifikasi
            </span>
            .
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="kz-problem-brief"
                className="block text-xs font-semibold text-slate-800"
              >
                Jelaskan Masalahnya (Kondisi Awal)
              </label>
              <textarea
                id="kz-problem-brief"
                rows={4}
                value={problemText}
                onChange={(e) => updateBrief('problemSummary', e.target.value)}
                placeholder="Contoh: Operator pasang tube harus jalan bolak-balik ke meja cutting 10x sehari, sekali jalan 2,5 menit. Box plastik cuma muat 200 pcs padahal butuh 3000 pcs/hari sehingga bikin capek dan downtime..."
                className={textareaBase}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="kz-improvement-brief"
                className="block text-xs font-semibold text-slate-800"
              >
                Jelaskan Perbaikannya (Kaizen Ini)
              </label>
              <textarea
                id="kz-improvement-brief"
                rows={4}
                value={improvementText}
                onChange={(e) =>
                  updateBrief('improvementSummary', e.target.value)
                }
                placeholder="Contoh: Buat dispenser tube dari PVC ukuran 15x20x40 cm kapasitas 2000 pcs dengan alas miring 45 derajat. Tambah plotting manpower supply khusus cutting dan isi dispenser agar operator tidak perlu pindah meja..."
                className={textareaBase}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={
                  isGenerating ||
                  (!problemText.trim() && !improvementText.trim())
                }
                onClick={() => void handleGenerate()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0000CC] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0000AA] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isGenerating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>
                  {isGenerating
                    ? 'Menyusun Deskripsi, Benchmark & Benefit...'
                    : 'Buat Semua Isi Otomatis'}
                </span>
              </button>

              {previousSnapshot && (
                <button
                  type="button"
                  onClick={handleUndo}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Urungkan Hasil</span>
                </button>
              )}
            </div>

            <span className="text-[11px] text-slate-500">
              Semua hasil tetap bisa diedit manual
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
