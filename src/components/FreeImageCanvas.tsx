import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutGrid,
  Move,
  Trash2,
  Upload,
} from 'lucide-react';
import { FreeImageItem } from '../types/kaizen';
import {
  autoArrangeFreeImages,
  bringImageToFront,
  clampFreeImage,
  MIN_IMG_PCT,
} from '../utils/imageLayout';

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface DragState {
  mode: 'move' | ResizeHandle;
  id: string;
  startClientX: number;
  startClientY: number;
  startItem: FreeImageItem;
  containerW: number;
  containerH: number;
}

interface FreeImageCanvasProps {
  items: FreeImageItem[];
  label: string;
  interactive?: boolean;
  isExporting?: boolean;
  compactControls?: boolean;
  onChange?: (nextItems: FreeImageItem[]) => void;
  onEmptyClick?: () => void;
  onAutoArrange?: () => void;
}

const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  nw: 'nwse-resize',
  n: 'ns-resize',
  ne: 'nesw-resize',
  e: 'ew-resize',
  se: 'nwse-resize',
  s: 'ns-resize',
  sw: 'nesw-resize',
  w: 'ew-resize',
};

const HANDLE_POSITIONS: Record<ResizeHandle, string> = {
  nw: '-top-1.5 -left-1.5',
  n: '-top-1.5 left-1/2 -translate-x-1/2',
  ne: '-top-1.5 -right-1.5',
  e: 'top-1/2 -right-1.5 -translate-y-1/2',
  se: '-bottom-1.5 -right-1.5',
  s: '-bottom-1.5 left-1/2 -translate-x-1/2',
  sw: '-bottom-1.5 -left-1.5',
  w: 'top-1/2 -left-1.5 -translate-y-1/2',
};

export const FreeImageCanvas: React.FC<FreeImageCanvasProps> = ({
  items,
  label,
  interactive = true,
  isExporting = false,
  compactControls = false,
  onChange,
  onEmptyClick,
  onAutoArrange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemsRef = useRef<FreeImageItem[]>(items);
  itemsRef.current = items;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeDrag, setActiveDrag] = useState<DragState | null>(null);

  const canEdit = interactive && !isExporting && Boolean(onChange);

  // Clear selection if selected item was removed or when exporting
  useEffect(() => {
    if (isExporting) {
      setSelectedId(null);
      return;
    }
    if (selectedId && !items.some((it) => it.id === selectedId)) {
      setSelectedId(null);
    }
  }, [items, selectedId, isExporting]);

  // Deselect when clicking outside this canvas
  useEffect(() => {
    if (!selectedId || !canEdit) return;
    const handleOutside = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setSelectedId(null);
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  }, [selectedId, canEdit]);

  // Handle pointer move & up during drag/resize
  useEffect(() => {
    if (!activeDrag || !onChange) return;

    const handlePointerMove = (e: PointerEvent) => {
      e.preventDefault();
      const dxPct =
        ((e.clientX - activeDrag.startClientX) /
          Math.max(1, activeDrag.containerW)) *
        100;
      const dyPct =
        ((e.clientY - activeDrag.startClientY) /
          Math.max(1, activeDrag.containerH)) *
        100;

      const s = activeDrag.startItem;
      let nextX = s.x;
      let nextY = s.y;
      let nextW = s.w;
      let nextH = s.h;

      if (activeDrag.mode === 'move') {
        nextX = Math.max(0, Math.min(100 - s.w, s.x + dxPct));
        nextY = Math.max(0, Math.min(100 - s.h, s.y + dyPct));
      } else {
        const mode = activeDrag.mode;
        const rightEdge = s.x + s.w;
        const bottomEdge = s.y + s.h;

        if (mode.includes('w')) {
          const clampedLeft = Math.max(
            0,
            Math.min(rightEdge - MIN_IMG_PCT, s.x + dxPct)
          );
          nextX = clampedLeft;
          nextW = rightEdge - clampedLeft;
        }
        if (mode.includes('e')) {
          const clampedRight = Math.min(
            100,
            Math.max(s.x + MIN_IMG_PCT, rightEdge + dxPct)
          );
          nextW = clampedRight - s.x;
        }
        if (mode.includes('n')) {
          const clampedTop = Math.max(
            0,
            Math.min(bottomEdge - MIN_IMG_PCT, s.y + dyPct)
          );
          nextY = clampedTop;
          nextH = bottomEdge - clampedTop;
        }
        if (mode.includes('s')) {
          const clampedBottom = Math.min(
            100,
            Math.max(s.y + MIN_IMG_PCT, bottomEdge + dyPct)
          );
          nextH = clampedBottom - s.y;
        }
      }

      const updated = itemsRef.current.map((it) =>
        it.id === activeDrag.id
          ? clampFreeImage({
              ...it,
              x: nextX,
              y: nextY,
              w: nextW,
              h: nextH,
            })
          : it
      );
      onChange(updated);
    };

    const handlePointerUp = () => {
      setActiveDrag(null);
    };

    window.addEventListener('pointermove', handlePointerMove, {
      passive: false,
    });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [activeDrag, onChange]);

  const startInteraction = (
    e: React.PointerEvent,
    item: FreeImageItem,
    mode: 'move' | ResizeHandle
  ) => {
    if (!canEdit || !onChange) return;
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 10 || rect.height < 10) return;

    setSelectedId(item.id);
    const brought = bringImageToFront(itemsRef.current, item.id);
    onChange(brought);
    const latestItem = brought.find((it) => it.id === item.id) || item;

    setActiveDrag({
      mode,
      id: item.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startItem: latestItem,
      containerW: rect.width,
      containerH: rect.height,
    });
  };

  const handleRemoveItem = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!onChange) return;
    onChange(items.filter((it) => it.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const handleAutoArrangeClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (onAutoArrange) {
      onAutoArrange();
      return;
    }
    if (onChange) {
      onChange(autoArrangeFreeImages(items));
    }
  };

  if (items.length === 0) {
    if (isExporting) return null;
    return (
      <div
        onClick={onEmptyClick}
        className="no-print w-full h-full flex items-center justify-center p-2 cursor-pointer"
      >
        <div className="flex flex-col items-center justify-center text-center p-3 border border-dashed border-[#CBD5E1] rounded bg-[#F8FAFC] hover:border-[#94A3B8] transition-colors w-[90%] h-[82%]">
          <Upload className="w-4 h-4 text-[#94A3B8] mb-1.5" />
          <span className="text-[10.5px] font-semibold text-[#475569]">
            Drop 1–6 Foto / Diagram {label}
          </span>
          <span className="text-[9px] text-[#94A3B8] mt-0.5">
            Bebas geser &amp; ubah ukuran di dalam kotak ini
          </span>
        </div>
      </div>
    );
  }

  const sortedItems = [...items].sort((a, b) => (a.z || 1) - (b.z || 1));

  return (
    <div
      ref={containerRef}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setSelectedId(null);
        }
      }}
      className="relative w-full h-full overflow-hidden select-none group/canvas"
    >
      {sortedItems.map((item) => {
        const isSelected = canEdit && selectedId === item.id;
        const isDraggingThis = activeDrag?.id === item.id;
        const handles: ResizeHandle[] = compactControls
          ? ['nw', 'ne', 'se', 'sw']
          : ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

        return (
          <div
            key={item.id}
            onPointerDown={(e) => startInteraction(e, item, 'move')}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              left: `${item.x}%`,
              top: `${item.y}%`,
              width: `${item.w}%`,
              height: `${item.h}%`,
              zIndex: item.z || 1,
            }}
            className={`touch-none flex items-center justify-center ${
              canEdit ? 'cursor-move' : ''
            } ${
              isSelected
                ? 'ring-[1.5px] ring-[#2563EB] bg-blue-500/[0.03]'
                : canEdit
                ? 'hover:ring-1 hover:ring-[#2563EB]/60'
                : ''
            } ${isDraggingThis ? 'opacity-95' : ''}`}
          >
            <img
              src={item.src}
              alt={`${label}`}
              draggable={false}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain pointer-events-none select-none"
            />

            {/* Selection Resize Handles & Micro Delete Button (Hidden on print/PDF) */}
            {isSelected && (
              <>
                {handles.map((handle) => {
                  const isCorner = handle.length === 2;
                  return (
                    <span
                      key={handle}
                      role="presentation"
                      onPointerDown={(e) => startInteraction(e, item, handle)}
                      style={{ cursor: HANDLE_CURSORS[handle] }}
                      className={`no-print absolute ${HANDLE_POSITIONS[handle]} z-30 touch-none ${
                        isCorner
                          ? compactControls
                            ? 'w-2.5 h-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2563EB] shadow-sm'
                            : 'w-3 h-3 rounded-[2px] bg-white border-[1.5px] border-[#2563EB] shadow-sm'
                          : 'w-2 h-2 rounded-full bg-white border border-[#2563EB]'
                      }`}
                    />
                  );
                })}

                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => handleRemoveItem(e, item.id)}
                  title="Hapus gambar ini"
                  className="no-print absolute top-1 right-1 z-30 w-5 h-5 rounded bg-white/95 border border-red-200 text-red-600 hover:bg-red-50 flex items-center justify-center shadow-sm cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </>
            )}
          </div>
        );
      })}

      {/* Quiet Hover Utility Bar (Auto-arrange + move hint, strictly hidden in print/PDF) */}
      {canEdit && !activeDrag && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="no-print absolute bottom-1 right-1 z-40 flex items-center gap-1 opacity-0 group-hover/canvas:opacity-100 focus-within:opacity-100 transition-opacity"
        >
          {!compactControls && (
            <span className="inline-flex items-center gap-1 rounded bg-slate-900/75 text-white text-[9px] px-1.5 py-0.5 pointer-events-none">
              <Move className="w-2.5 h-2.5" />
              <span>Geser / tarik sudut</span>
            </span>
          )}
          <button
            type="button"
            onClick={handleAutoArrangeClick}
            title="Susun otomatis rapi di dalam kotak"
            className="inline-flex items-center gap-1 rounded bg-white/95 border border-slate-300 text-slate-700 hover:bg-slate-50 text-[9px] font-semibold px-1.5 py-0.5 shadow-sm cursor-pointer"
          >
            <LayoutGrid className="w-2.5 h-2.5" />
            <span>Tata Rapi</span>
          </button>
        </div>
      )}
    </div>
  );
};
