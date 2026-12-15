import React, { useState } from 'react';
import { Loader2, Sparkles, Undo2 } from 'lucide-react';
import { getApiUrl, STATIC_HOST_AI_ERROR } from '../utils/api';

export type EnhanceFieldType =
  | 'title'
  | 'beforeDescription'
  | 'afterDescription'
  | 'benchmarkQuantitative'
  | 'benchmarkQualitative'
  | 'benefitQuantitative'
  | 'benefitQualitative';

type EnhanceMode = 'polish' | 'concise' | 'detailed';

interface EnhanceTextButtonProps {
  field: EnhanceFieldType;
  value: string;
  contextTitle?: string;
  onApply: (enhancedText: string) => void;
  onNotify: (message: string, type?: 'info' | 'error') => void;
  compact?: boolean;
}

export const EnhanceTextButton: React.FC<EnhanceTextButtonProps> = ({
  field,
  value,
  contextTitle,
  onApply,
  onNotify,
  compact = false,
}) => {
  const [mode, setMode] = useState<EnhanceMode>('polish');
  const [isLoading, setIsLoading] = useState(false);
  const [previousText, setPreviousText] = useState<string | null>(null);

  const handleEnhance = async () => {
    const trimmed = value.trim();
    if (!trimmed) {
      onNotify(
        'Ketik dulu poin atau draf singkat sebelum menekan Enhance Paragraf.',
        'error'
      );
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(getApiUrl('/api/enhance-paragraph'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: value,
          field,
          contextTitle: contextTitle?.trim() || undefined,
          mode,
        }),
      });

      if (res.status === 405) {
        throw new Error(STATIC_HOST_AI_ERROR);
      }

      const payload = (await res.json().catch(() => ({}))) as {
        enhanced?: string;
        error?: string;
      };

      if (!res.ok || !payload.enhanced) {
        throw new Error(
          payload.error || 'Gagal menyempurnakan paragraf. Silakan coba lagi.'
        );
      }

      setPreviousText(value);
      onApply(payload.enhanced);
      onNotify('Paragraf berhasil disempurnakan.');
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke layanan Enhance Paragraf.',
        'error'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleUndo = () => {
    if (previousText === null) return;
    onApply(previousText);
    setPreviousText(null);
    onNotify('Teks dikembalikan ke versi sebelumnya.');
  };

  return (
    <div className="inline-flex items-center gap-1.5 flex-wrap">
      {!compact && (
        <select
          aria-label="Gaya perbaikan paragraf"
          value={mode}
          disabled={isLoading}
          onChange={(e) => setMode(e.target.value as EnhanceMode)}
          className="h-6 rounded border border-slate-200 bg-slate-50 px-1.5 text-[11px] font-medium text-slate-700 focus:border-[#0000CC] focus:outline-none cursor-pointer"
        >
          <option value="polish">Rapikan</option>
          <option value="concise">Ringkas</option>
          <option value="detailed">Detail</option>
        </select>
      )}

      <button
        type="button"
        disabled={isLoading || !value.trim()}
        onClick={() => void handleEnhance()}
        className="inline-flex items-center gap-1 h-6 rounded border border-[#0000CC]/25 bg-[#0000CC]/5 px-2 text-[11px] font-semibold text-[#0000CC] hover:bg-[#0000CC]/10 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
      >
        {isLoading ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          <Sparkles className="w-3 h-3" />
        )}
        <span>{isLoading ? 'Memproses...' : 'Enhance Paragraf'}</span>
      </button>

      {previousText !== null && (
        <button
          type="button"
          onClick={handleUndo}
          title="Kembalikan teks sebelum di-enhance"
          className="inline-flex items-center gap-1 h-6 rounded border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Undo2 className="w-3 h-3" />
          <span>Urungkan</span>
        </button>
      )}
    </div>
  );
};
