import React, { useRef, useState } from 'react';
import { Upload, X, Image as ImageIcon } from 'lucide-react';
import { readAndCompressImageFile } from '../utils/storage';

interface ImageDropzoneProps {
  label: string;
  hint?: string;
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  onError?: (msg: string) => void;
  compact?: boolean;
  preservePng?: boolean;
  maxDimension?: number;
  swapSlotId?: 'before' | 'after';
  onSwapWith?: (sourceSlot: 'before' | 'after') => void;
}

export const ImageDropzone: React.FC<ImageDropzoneProps> = ({
  label,
  hint = 'Tarik & lepas gambar ke sini, atau klik untuk memilih',
  value,
  onChange,
  onError,
  compact = false,
  preservePng = false,
  maxDimension = 1200,
  swapSlotId,
  onSwapWith,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isReading, setIsReading] = useState(false);

  const processFile = async (file: File) => {
    setIsReading(true);
    try {
      const dataUrl = await readAndCompressImageFile(
        file,
        maxDimension,
        preservePng
      );
      onChange(dataUrl);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Gagal memuat file gambar.');
    } finally {
      setIsReading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const sourceSlot = e.dataTransfer.getData('application/x-kaizen-form-slot') as
      | 'before'
      | 'after'
      | '';
    if (sourceSlot && swapSlotId && sourceSlot !== swapSlotId && onSwapWith) {
      onSwapWith(sourceSlot);
      return;
    }

    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleDragStart = (e: React.DragEvent) => {
    if (swapSlotId && value) {
      e.dataTransfer.setData('application/x-kaizen-form-slot', swapSlotId);
      e.dataTransfer.effectAllowed = 'move';
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700">{label}</span>
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Hapus</span>
          </button>
        )}
      </div>

      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        draggable={Boolean(swapSlotId && value)}
        onDragStart={handleDragStart}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative flex flex-col items-center justify-center rounded-lg border border-dashed transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
          compact ? 'min-h-[80px] p-2.5' : 'min-h-[144px] p-4'
        } ${
          isDragging
            ? 'border-blue-600 bg-blue-50/80'
            : 'border-slate-300 bg-slate-50/70 hover:border-slate-400 hover:bg-slate-50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFileChange}
          className="hidden"
        />

        {value ? (
          <div className="w-full flex flex-col items-center gap-2">
            <img
              src={value}
              alt={label}
              referrerPolicy="no-referrer"
              className={`${
                compact ? 'max-h-[56px]' : 'max-h-[118px]'
              } max-w-full object-contain rounded`}
            />
            <span className="text-[11px] text-slate-500">
              {swapSlotId
                ? 'Klik ganti, atau seret ke slot sebelah untuk menukar'
                : 'Klik atau drop gambar baru untuk mengganti'}
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center">
            {isReading ? (
              <ImageIcon className="w-5 h-5 text-blue-600 animate-pulse mb-1.5" />
            ) : (
              <Upload
                className={`${
                  compact ? 'w-4 h-4 mb-1' : 'w-5 h-5 mb-2'
                } text-slate-400`}
              />
            )}
            <p className="text-xs font-medium text-slate-700">
              {isReading ? 'Memproses gambar...' : hint}
            </p>
            {!compact && (
              <p className="text-[11px] text-slate-400 mt-0.5">
                PNG, JPG, atau WEBP (otomatis dioptimalkan untuk Excel &amp; PDF)
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
