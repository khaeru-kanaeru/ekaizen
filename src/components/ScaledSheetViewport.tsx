import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FormSectionId, KaizenSheetData } from '../types/kaizen';
import { computeSmartSheetLayout } from '../utils/sheetLayout';
import { KaizenOneSheetPreview } from './KaizenOneSheetPreview';

export type ZoomMode = 'fit' | 0.75 | 1 | 1.2;

interface ScaledSheetViewportProps {
  data: KaizenSheetData;
  zoom: ZoomMode;
  isExporting?: boolean;
  sheetRef: React.RefObject<HTMLDivElement | null>;
  onSelectSection?: (section: FormSectionId) => void;
  onUpdateData: (updater: (prev: KaizenSheetData) => KaizenSheetData) => void;
  onNotify: (message: string, type?: 'info' | 'error') => void;
}

export const ScaledSheetViewport: React.FC<ScaledSheetViewportProps> = ({
  data,
  zoom,
  isExporting = false,
  sheetRef,
  onSelectSection,
  onUpdateData,
  onNotify,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [fitScale, setFitScale] = useState(0.75);

  const layout = useMemo(() => computeSmartSheetLayout(data), [data]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const recalc = () => {
      const rect = el.getBoundingClientRect();
      const pad = 24;
      const availW = Math.max(280, rect.width - pad);
      const availH = Math.max(240, rect.height - pad);
      const scaleW = availW / layout.width;
      const scaleH = availH / layout.height;
      // On desktop full height fit both dimensions; on compact mobile fit width gracefully
      const computed =
        rect.height > 420
          ? Math.min(scaleW, scaleH, 1.15)
          : Math.min(scaleW, 1);
      setFitScale(Math.max(0.24, Number(computed.toFixed(4))));
    };

    recalc();
    const observer = new ResizeObserver(recalc);
    observer.observe(el);
    return () => observer.disconnect();
  }, [layout.width, layout.height]);

  const activeScale = zoom === 'fit' ? fitScale : zoom / layout.scaleFactor;
  const scaledW = Math.round(layout.width * activeScale);
  const scaledH = Math.round(layout.height * activeScale);

  return (
    <div
      ref={containerRef}
      className="w-full h-full overflow-auto flex items-start justify-center p-3 sm:p-4"
    >
      <div
        className="relative shrink-0 bg-white shadow-[0_6px_28px_rgba(15,23,42,0.10)] ring-1 ring-slate-200/90"
        style={{
          width: `${scaledW}px`,
          height: `${scaledH}px`,
        }}
      >
        <div
          style={{
            width: `${layout.width}px`,
            height: `${layout.height}px`,
            transform: `scale(${activeScale})`,
            transformOrigin: 'top left',
          }}
        >
          <KaizenOneSheetPreview
            data={data}
            layout={layout}
            isExporting={isExporting}
            sheetRef={sheetRef}
            onSelectSection={onSelectSection}
            onUpdateData={onUpdateData}
            onNotify={onNotify}
          />
        </div>
      </div>
    </div>
  );
};
