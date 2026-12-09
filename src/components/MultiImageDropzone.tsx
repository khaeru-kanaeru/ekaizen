import React, { useRef, useState } from 'react';
import { LayoutGrid, Plus, Upload } from 'lucide-react';
import { FreeImageItem } from '../types/kaizen';
import {
  appendFreeImages,
  autoArrangeFreeImages,
  MAX_FREE_IMAGES,
} from '../utils/imageLayout';
import { readAndCompressImageFile } from '../utils/storage';
import { FreeImageCanvas } from './FreeImageCanvas';

interface MultiImageDropzoneProps {
  label: string;
  items: FreeImageItem[];
  maxImages?: number;
  onChange: (nextItems: FreeImageItem[]) => void;
  onError?: (msg: string) => void;
}

export const MultiImageDropzone: React.FC<MultiImageDropzoneProps> = ({
  label,
  items,
  maxImages = MAX_FREE_IMAGES,
  onChange,
  onError,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isReading, setIsReading] = useState(false);

  const handleFiles = async (fileList: FileList | File[]) => {
    const validFiles = Array.from(fileList).filter((f) =>
      f.type.startsWith('image/')
    );
    if (validFiles.length === 0) {
      onError?.('Pilih file gambar (PNG, JPG, WEBP).');
      return;
    }

    const remaining = maxImages - items.length;
    if (remaining <= 0) {
      onError?.(`Maksimal ${maxImages} gambar per kotak lampiran.`);
      return;
    }

    setIsReading(true);
    try {
      const processed = await Promise.all(
        validFiles.slice(0, remaining).map((f) =>
          readAndCompressImageFile(f, 1100, false)
        )
      );
      onChange(appendFreeImages(items, processed, maxImages));
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Gagal memuat gambar.');
    } finally {
      setIsReading(false);
    }
  };

  const handleDropZone = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    if (e.dataTransfer.files?.length) {
      void handleFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-semibold text-slate-700">
          {label} ({items.length}/{maxImages})
        </span>
        {items.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChange(autoArrangeFreeImages(items))}
              title="Susun rapi otomatis"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <LayoutGrid className="w-3 h-3" />
              <span>Tata Rapi</span>
            </button>
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-[11px] font-medium text-red-600 hover:text-red-700 cursor-pointer"
            >
              Hapus semua
            </button>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleFiles(e.target.files);
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      {items.length > 0 && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDropZone}
          className={`relative w-full aspect-[4/3] rounded-lg border bg-white overflow-hidden transition-colors ${
            isDraggingFile
              ? 'border-[#0000CC] ring-2 ring-[#0000CC]/20'
              : 'border-slate-300'
          }`}
        >
          <FreeImageCanvas
            items={items}
            label={label}
            interactive
            compactControls
            onChange={onChange}
          />
        </div>
      )}

      {items.length > 0 && (
        <p className="text-[11px] text-slate-500 leading-snug">
          Klik gambar untuk geser bebas atau tarik sudutnya untuk perbesar/perkecil.
        </p>
      )}

      {items.length < maxImages && (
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
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDropZone}
          className={`flex flex-col items-center justify-center rounded-lg border border-dashed p-3 text-center transition-colors cursor-pointer ${
            isDraggingFile
              ? 'border-[#0000CC] bg-blue-50'
              : 'border-slate-300 bg-slate-50/70 hover:border-slate-400 hover:bg-slate-50'
          }`}
        >
          {items.length > 0 ? (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Plus className="w-3.5 h-3.5" />
              <span>
                {isReading
                  ? 'Memproses gambar...'
                  : 'Tambah Foto / Diagram (Tarik & Lepas)'}
              </span>
            </div>
          ) : (
            <>
              <Upload className="w-4 h-4 text-slate-400 mb-1.5" />
              <p className="text-xs font-semibold text-slate-700">
                {isReading
                  ? 'Memproses gambar...'
                  : 'Tarik & lepas foto / diagram ke sini, atau klik pilih'}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Bebas atur posisi &amp; ukuran di dalam kotak lampiran (maks. {maxImages} foto)
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
};
