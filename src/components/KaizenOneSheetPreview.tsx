import React, { useMemo, useState } from 'react';
import {
  FormSectionId,
  FreeImageItem,
  IdeaClassification,
  KaizenSheetData,
} from '../types/kaizen';
import { appendFreeImages, MAX_FREE_IMAGES } from '../utils/imageLayout';
import {
  computeSmartSheetLayout,
  SmartSheetLayout,
} from '../utils/sheetLayout';
import { formatDisplayDate, readAndCompressImageFile } from '../utils/storage';
import { DefaultCompanyLogo } from './DefaultCompanyLogo';
import { FreeImageCanvas } from './FreeImageCanvas';

interface KaizenOneSheetPreviewProps {
  data: KaizenSheetData;
  layout?: SmartSheetLayout;
  isExporting?: boolean;
  sheetRef?: React.RefObject<HTMLDivElement | null>;
  onSelectSection?: (section: FormSectionId) => void;
  onUpdateData?: (updater: (prev: KaizenSheetData) => KaizenSheetData) => void;
  onNotify?: (message: string, type?: 'info' | 'error') => void;
}

const STANDARIZED_CODES = ['A', '1', '2', 'a', 'b'] as const;
const IMPROVE_CODES = ['B', '1', '2', 'a', 'b'] as const;
const CREATE_CODES = ['C', '1', '2', 'a', 'b'] as const;

type DropTargetSlot =
  | 'logo'
  | 'before'
  | 'after'
  | 'sign_ideasCreator'
  | 'sign_directSuperior'
  | 'sign_deptHead'
  | 'sign_plantManager';

/**
 * Renders description lines with justified alignment and automatically styles lines
 * starting with "Note:" in bold red (#CC0000) to match the Sugestion System Form style.
 */
const RichDescriptionText: React.FC<{ text: string }> = ({ text }) => {
  if (!text) return null;
  const lines = text.split('\n');
  let inRedNote = false;

  return (
    <div
      className="text-[10.5px] leading-[1.38] text-[#000000]"
      style={{ fontFamily: '"Times New Roman", Georgia, serif' }}
    >
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (/^note\s*:/i.test(trimmed)) {
          inRedNote = true;
        } else if (trimmed === '') {
          inRedNote = false;
        }
        const isFormulaLine = /^=/.test(trimmed);
        return (
          <div
            key={i}
            className={
              inRedNote ? 'font-bold text-[#CC0000]' : 'text-[#000000]'
            }
            style={{
              minHeight: trimmed === '' ? '8px' : undefined,
              textAlign: isFormulaLine ? 'left' : 'justify',
              textJustify: 'inter-word',
              hyphens: 'auto',
            }}
          >
            {line}
          </div>
        );
      })}
    </div>
  );
};

/**
 * Renders Benchmark/Benefit multiline blocks with clean justified prose while keeping
 * calculation lines starting with "=" neatly left-aligned.
 */
const JustifiedBlockText: React.FC<{ text: string }> = ({ text }) => {
  if (!text) return null;
  const lines = text.split('\n');
  return (
    <div
      className="text-[10.5px] leading-[1.35] text-[#000000]"
      style={{ fontFamily: '"Times New Roman", Georgia, serif' }}
    >
      {lines.map((line, i) => {
        const trimmed = line.trim();
        const isFormula = /^=/.test(trimmed);
        return (
          <div
            key={i}
            style={{
              minHeight: trimmed === '' ? '8px' : undefined,
              textAlign: isFormula ? 'left' : 'justify',
              textJustify: 'inter-word',
              hyphens: 'auto',
            }}
          >
            {line}
          </div>
        );
      })}
    </div>
  );
};

export const KaizenOneSheetPreview: React.FC<KaizenOneSheetPreviewProps> = ({
  data,
  layout: providedLayout,
  isExporting = false,
  sheetRef,
  onSelectSection,
  onUpdateData,
  onNotify,
}) => {
  const [dragOverSlot, setDragOverSlot] = useState<DropTargetSlot | null>(null);
  const theme = data.theme;
  const computedLayout = useMemo(() => computeSmartSheetLayout(data), [data]);
  const layout = providedLayout ?? computedLayout;

  const uiFontFamily =
    theme.fontFamily === 'Calibri'
      ? 'Calibri, Arial, sans-serif'
      : theme.fontFamily === 'Times New Roman'
      ? '"Times New Roman", Georgia, serif'
      : theme.fontFamily === 'Tahoma'
      ? 'Tahoma, Verdana, sans-serif'
      : 'Arial, Helvetica, sans-serif';

  const b1 = `1px solid ${theme.borderColor}`;

  const handleToggleClassification = (key: keyof IdeaClassification) => {
    if (!onUpdateData) return;
    onUpdateData((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      classification: {
        ...prev.classification,
        [key]: !prev.classification[key],
      },
    }));
  };

  const handleToggleRating = (
    group: 'toStandarized' | 'toImprove' | 'toCreate',
    code: string
  ) => {
    if (!onUpdateData) return;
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

  const handleUpdateFreeImages = (
    side: 'before' | 'after',
    nextItems: FreeImageItem[]
  ) => {
    if (!onUpdateData) return;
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

  const handleDropOnSlot = async (
    e: React.DragEvent,
    target: DropTargetSlot
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverSlot(null);
    if (!onUpdateData) return;

    const files = Array.from(e.dataTransfer.files || []).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length === 0) return;

    try {
      const isLogoOrSign = target === 'logo' || target.startsWith('sign_');
      if (isLogoOrSign) {
        const dataUrl = await readAndCompressImageFile(files[0], 600, true);
        onUpdateData((prev) => {
          const updatedAt = new Date().toISOString();
          if (target === 'logo') {
            return { ...prev, updatedAt, logoImage: dataUrl, useDefaultLogo: false };
          }
          const role = target.replace('sign_', '') as keyof KaizenSheetData['approvals'];
          return {
            ...prev,
            updatedAt,
            approvals: {
              ...prev.approvals,
              [role]: { ...prev.approvals[role], signImage: dataUrl },
            },
          };
        });
        onNotify?.('Gambar berhasil ditambahkan.');
        return;
      }

      const uploaded = await Promise.all(
        files.slice(0, MAX_FREE_IMAGES).map((f) =>
          readAndCompressImageFile(f, 1100, false)
        )
      );
      onUpdateData((prev) => {
        const updatedAt = new Date().toISOString();
        if (target === 'before') {
          const next = appendFreeImages(
            prev.beforeImageItems,
            uploaded,
            MAX_FREE_IMAGES
          );
          return {
            ...prev,
            updatedAt,
            beforeImageItems: next,
            beforeImages: next.map((it) => it.src),
          };
        }
        const next = appendFreeImages(
          prev.afterImageItems,
          uploaded,
          MAX_FREE_IMAGES
        );
        return {
          ...prev,
          updatedAt,
          afterImageItems: next,
          afterImages: next.map((it) => it.src),
        };
      });
      onNotify?.(
        `${uploaded.length} gambar ditambahkan ke ${target.toUpperCase()} — bebas geser & ubah ukuran.`
      );
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Gagal memuat gambar.',
        'error'
      );
    }
  };

  const handleDragOver = (e: React.DragEvent, slot: DropTargetSlot) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragOverSlot !== slot) setDragOverSlot(slot);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverSlot(null);
  };

  const approvalRoles: Array<{
    key: keyof KaizenSheetData['approvals'];
    label: string;
    slot: DropTargetSlot;
  }> = [
    { key: 'ideasCreator', label: 'Ideas Creator', slot: 'sign_ideasCreator' },
    { key: 'directSuperior', label: 'Direct Superior', slot: 'sign_directSuperior' },
    { key: 'deptHead', label: 'Dept. Head', slot: 'sign_deptHead' },
    { key: 'plantManager', label: 'Plant Manager', slot: 'sign_plantManager' },
  ];

  const classificationItems: Array<{
    key: keyof IdeaClassification;
    label: string;
  }> = [
    { key: 'quality', label: 'Quality' },
    { key: 'cost', label: 'Cost' },
    { key: 'delivery', label: 'Delivery' },
    { key: 'safety', label: 'Safety' },
  ];

  const sheetCssVars = {
    '--sheet-w': `${layout.width}px`,
    '--sheet-h': `${layout.height}px`,
    '--print-scale': String(layout.printScale),
  } as React.CSSProperties;

  return (
    <div
      ref={sheetRef}
      className="kaizen-sheet-printable relative bg-[#FFFFFF] text-[#000000] select-none"
      style={{
        ...sheetCssVars,
        width: `${layout.width}px`,
        height: `${layout.height}px`,
        padding: '10px 12px',
        boxSizing: 'border-box',
        fontFamily: uiFontFamily,
      }}
    >
      <div className="w-full h-full flex flex-col gap-[5px]">
        {/* ================= 1. TOP BANNER BOX ================= */}
        <div
          style={{
            height: '58px',
            flexShrink: 0,
            border: b1,
            backgroundColor: theme.bannerBg,
          }}
          className="relative flex items-center justify-between px-3 overflow-hidden"
        >
          {data.bannerImage ? (
            <div
              onClick={() => onSelectSection?.('templateStyle')}
              className="w-full h-full flex items-center justify-center cursor-pointer"
            >
              <img
                src={data.bannerImage}
                alt="Banner Kop"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <>
              {/* Left Circular Logo */}
              <div
                onClick={() => onSelectSection?.('approvalRating')}
                onDragOver={(e) => handleDragOver(e, 'logo')}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDropOnSlot(e, 'logo')}
                title="Klik untuk ganti logo atau tarik file logo ke sini"
                className={`w-[120px] h-[50px] flex items-center cursor-pointer ${
                  dragOverSlot === 'logo' ? 'ring-2 ring-blue-600 rounded' : ''
                }`}
              >
                {data.logoImage ? (
                  <img
                    src={data.logoImage}
                    alt="Logo Perusahaan"
                    referrerPolicy="no-referrer"
                    className="max-h-[48px] max-w-[110px] object-contain"
                  />
                ) : data.useDefaultLogo ? (
                  <DefaultCompanyLogo className="w-[48px] h-[48px]" />
                ) : null}
              </div>

              {/* Center Sugestion System Form WordArt Title */}
              <div
                onClick={() => onSelectSection?.('approvalRating')}
                className="flex-1 flex flex-col items-center justify-center text-center cursor-pointer"
              >
                <div
                  className="font-bold tracking-tight leading-none"
                  style={{
                    fontSize: '28px',
                    color: theme.bannerText,
                    textShadow: `2px 2px 3px ${theme.bannerShadow}`,
                  }}
                >
                  {data.bannerTitle || 'Sugestion System Form'}
                </div>
                {data.companyName.trim() && (
                  <div className="text-[9.5px] font-semibold text-[#334155] mt-0.5">
                    {data.companyName}
                  </div>
                )}
              </div>

              {/* Right spacer / optional Document Code */}
              <div
                onClick={() => onSelectSection?.('approvalRating')}
                className="w-[120px] text-right cursor-pointer"
              >
                {data.documentCode.trim() && (
                  <span className="font-mono text-[9.5px] font-semibold text-[#334155]">
                    {data.documentCode}
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        {/* ================= 2. UPPER META BLOCK (3 SEPARATE BOXES WITH WHITE GUTTERS) ================= */}
        <div
          className="grid gap-[6px]"
          style={{
            gridTemplateColumns: '23.2% 1fr 22.8%',
            height: '104px',
            flexShrink: 0,
          }}
        >
          {/* Left Box: Registration No + Project Timeline + Start Date + Finish Date */}
          <div
            onClick={() => onSelectSection?.('header')}
            style={{ border: b1 }}
            className="flex flex-col bg-[#FFFFFF] cursor-pointer overflow-hidden"
          >
            {/* Registration No : */}
            <div
              className="flex items-center px-1.5 h-[22px] bg-[#FFFFFF]"
              style={{ borderBottom: b1 }}
            >
              <span className="text-[10.5px] font-bold text-[#000000] whitespace-nowrap mr-1.5">
                Registration No :
              </span>
              <span className="text-[10.5px] font-semibold text-[#000000] truncate">
                {data.registrationNo}
              </span>
            </div>

            {/* Project Timeline (Royal Blue #0000CC) */}
            <div
              className="flex items-center px-1.5 h-[24px]"
              style={{
                borderBottom: b1,
                backgroundColor: theme.primaryBlue,
                color: '#FFFFFF',
              }}
            >
              <span className="text-[10.5px] font-bold">Project Timeline</span>
            </div>

            {/* Start Date */}
            <div
              className="grid grid-cols-[47%_53%] flex-1"
              style={{ borderBottom: b1 }}
            >
              <div
                className="flex items-center px-1.5 text-[10px] font-bold"
                style={{
                  borderRight: b1,
                  backgroundColor: theme.labelBg,
                  color: theme.labelText,
                }}
              >
                Start Date
              </div>
              <div className="flex items-center justify-center px-1.5 text-[10px] text-[#000000] bg-[#FFFFFF] truncate">
                {formatDisplayDate(data.startDate)}
              </div>
            </div>

            {/* Finish Date */}
            <div className="grid grid-cols-[47%_53%] flex-1">
              <div
                className="flex items-center px-1.5 text-[10px] font-bold"
                style={{
                  borderRight: b1,
                  backgroundColor: theme.labelBg,
                  color: theme.labelText,
                }}
              >
                Finish Date
              </div>
              <div className="flex items-center justify-center px-1.5 text-[10px] text-[#000000] bg-[#FFFFFF] truncate">
                {formatDisplayDate(data.finishDate)}
              </div>
            </div>
          </div>

          {/* Center Box: Title (Light Gray #F2F2F2) */}
          <div
            onClick={() => onSelectSection?.('beforeAfter')}
            style={{
              border: b1,
              backgroundColor: theme.titleBoxBg,
            }}
            className="flex items-center justify-center px-6 py-2 text-center cursor-pointer overflow-hidden"
          >
            {data.title.trim() ? (
              <div
                className="font-bold text-[#000000] leading-[1.3] whitespace-pre-line"
                style={{ fontSize: '16px' }}
              >
                {data.title}
              </div>
            ) : (
              <span className="text-[13px] italic text-[#94A3B8]">(title)</span>
            )}
          </div>

          {/* Right Box: Comment Plant Manager/ COO, Comment Judges, Project Area */}
          <div
            onClick={() => onSelectSection?.('approvalRating')}
            style={{ border: b1 }}
            className="flex flex-col bg-[#FFFFFF] cursor-pointer overflow-hidden"
          >
            {/* Comment Plant Manager/ COO */}
            <div
              className="grid grid-cols-[38%_62%] h-[44px]"
              style={{ borderBottom: b1 }}
            >
              <div
                className="flex items-center justify-center text-center px-1 text-[9.5px] font-bold leading-[1.15]"
                style={{
                  borderRight: b1,
                  backgroundColor: theme.primaryBlue,
                  color: '#FFFFFF',
                }}
              >
                Comment
                <br />
                Plant
                <br />
                Manager/ COO
              </div>
              <div className="p-1 text-[9px] leading-tight text-[#000000] overflow-hidden">
                {data.commentPlantManager}
              </div>
            </div>

            {/* Comment Judges */}
            <div
              className="grid grid-cols-[38%_62%] h-[36px]"
              style={{ borderBottom: b1 }}
            >
              <div
                className="flex items-center justify-center text-center px-1 text-[9.5px] font-bold leading-[1.15]"
                style={{
                  borderRight: b1,
                  backgroundColor: theme.primaryBlue,
                  color: '#FFFFFF',
                }}
              >
                Comment
                <br />
                Judges
              </div>
              <div className="p-1 text-[9px] leading-tight text-[#000000] overflow-hidden">
                {data.commentJudges}
              </div>
            </div>

            {/* Project Area */}
            <div
              onClick={(e) => {
                e.stopPropagation();
                onSelectSection?.('header');
              }}
              className="grid grid-cols-[38%_62%] flex-1"
            >
              <div
                className="flex items-center justify-center text-center px-1 text-[9.5px] font-bold"
                style={{
                  borderRight: b1,
                  backgroundColor: theme.primaryBlue,
                  color: '#FFFFFF',
                }}
              >
                Project Area
              </div>
              <div className="flex items-center justify-center px-1.5 text-[10px] text-[#000000] truncate">
                {data.projectArea}
              </div>
            </div>
          </div>
        </div>

        {/* ================= 3. IDENTITY ROW (4 SEPARATE BOXED PAIRS) ================= */}
        <div
          onClick={() => onSelectSection?.('header')}
          className="grid gap-[6px] cursor-pointer"
          style={{
            gridTemplateColumns: '29.2% 23.8% 1fr 22.8%',
            height: '22px',
            flexShrink: 0,
          }}
        >
          {/* Name */}
          <div
            style={{ border: b1 }}
            className="grid grid-cols-[37%_63%] bg-[#FFFFFF] overflow-hidden"
          >
            <div
              className="flex items-center px-1.5 text-[10px] font-bold"
              style={{
                borderRight: b1,
                backgroundColor: theme.labelBg,
                color: theme.labelText,
              }}
            >
              Name
            </div>
            <div className="flex items-center justify-center px-1.5 text-[10px] text-[#000000] truncate">
              {data.name}
            </div>
          </div>

          {/* NIK */}
          <div
            style={{ border: b1 }}
            className="grid grid-cols-[39%_61%] bg-[#FFFFFF] overflow-hidden"
          >
            <div
              className="flex items-center px-1.5 text-[10px] font-bold"
              style={{
                borderRight: b1,
                backgroundColor: theme.labelBg,
                color: theme.labelText,
              }}
            >
              NIK
            </div>
            <div className="flex items-center justify-center px-1.5 text-[10px] tabular-nums text-[#000000] truncate">
              {data.nik}
            </div>
          </div>

          {/* Department */}
          <div
            style={{ border: b1 }}
            className="grid grid-cols-[35%_65%] bg-[#FFFFFF] overflow-hidden"
          >
            <div
              className="flex items-center px-1.5 text-[10px] font-bold"
              style={{
                borderRight: b1,
                backgroundColor: theme.labelBg,
                color: theme.labelText,
              }}
            >
              Department
            </div>
            <div className="flex items-center justify-center px-1.5 text-[10px] text-[#000000] truncate">
              {data.department}
            </div>
          </div>

          {/* Section */}
          <div
            style={{ border: b1 }}
            className="grid grid-cols-[38%_62%] bg-[#FFFFFF] overflow-hidden"
          >
            <div
              className="flex items-center px-1.5 text-[10px] font-bold"
              style={{
                borderRight: b1,
                backgroundColor: theme.labelBg,
                color: theme.labelText,
              }}
            >
              Section
            </div>
            <div className="flex items-center justify-center px-1.5 text-[10px] text-[#000000] truncate">
              {data.section}
            </div>
          </div>
        </div>

        {/* ================= 4. IDEA CLASSIFICATION ROW (SOLID BLACK CHECKBOXES + PERIOD) ================= */}
        <div
          className="grid gap-[6px]"
          style={{
            gridTemplateColumns: '1fr 22.8%',
            height: '22px',
            flexShrink: 0,
          }}
        >
          {/* Left: Idea Classification + 4 Checkbox/Label pairs */}
          <div className="flex items-center gap-[8px] h-full">
            <div
              onClick={() => onSelectSection?.('header')}
              style={{
                border: b1,
                backgroundColor: theme.labelBg,
                color: theme.labelText,
                width: '122px',
              }}
              className="h-full flex items-center px-1.5 text-[10px] font-bold shrink-0 cursor-pointer"
            >
              Idea Classification
            </div>

            <div className="flex-1 grid grid-cols-[1.1fr_1.4fr_1.1fr_0.9fr] gap-[10px] h-full">
              {classificationItems.map((item) => {
                const checked = data.classification[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleToggleClassification(item.key)}
                    className="flex items-center gap-[7px] h-full cursor-pointer group"
                  >
                    {/* Solid BLACK square when checked, white bordered square when unchecked */}
                    <span
                      className="h-full shrink-0 transition-colors"
                      style={{
                        width: '22px',
                        border: b1,
                        backgroundColor: checked ? '#000000' : '#FFFFFF',
                      }}
                    />
                    <span
                      className="flex-1 h-full flex items-center justify-center text-[10px] text-[#000000] bg-[#FFFFFF] group-hover:bg-[#F8FAFC] truncate px-1"
                      style={{ border: b1 }}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Period */}
          <div
            onClick={() => onSelectSection?.('header')}
            style={{ border: b1 }}
            className="grid grid-cols-[38%_62%] bg-[#FFFFFF] cursor-pointer overflow-hidden"
          >
            <div
              className="flex items-center px-1.5 text-[10px] font-bold"
              style={{
                borderRight: b1,
                backgroundColor: theme.labelBg,
                color: theme.labelText,
              }}
            >
              Period
            </div>
            <div className="flex items-center justify-center px-1.5 text-[10px] tabular-nums text-[#000000] truncate">
              {data.period}
            </div>
          </div>
        </div>

        {/* ================= 5. MAIN UNIFIED GRID: BEFORE/AFTER + BENCHMARK DATA/BENEFIT ================= */}
        <div
          style={{ border: b1 }}
          className="flex-1 flex flex-col bg-[#FFFFFF] overflow-hidden min-h-0"
        >
          {/* BEFORE & AFTER Royal Blue Header Bar */}
          <div
            className="grid grid-cols-[49.2%_50.8%] h-[22px] shrink-0"
            style={{ borderBottom: b1 }}
          >
            <div
              style={{
                borderRight: b1,
                backgroundColor: theme.beforeHeaderBg,
                color: theme.beforeHeaderText,
              }}
              className="flex items-center justify-center text-[12px] font-bold tracking-wide"
            >
              BEFORE
            </div>
            <div
              style={{
                backgroundColor: theme.afterHeaderBg,
                color: theme.afterHeaderText,
              }}
              className="flex items-center justify-center text-[12px] font-bold tracking-wide"
            >
              AFTER
            </div>
          </div>

          {/* BEFORE & AFTER Body (Photos + Description) */}
          <div
            className="grid grid-cols-[49.2%_50.8%] overflow-hidden"
            style={{
              height: `${layout.beforeAfterHeight}px`,
              flexShrink: 0,
              borderBottom: b1,
            }}
          >
            {/* BEFORE Half */}
            <div
              className="grid overflow-hidden"
              style={{
                borderRight: b1,
                gridTemplateColumns: `${100 - layout.beforeDescWidthPct}% ${layout.beforeDescWidthPct}%`,
              }}
            >
              {/* BEFORE Free-Layout Attachment Box */}
              <div
                onDragOver={(e) => handleDragOver(e, 'before')}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDropOnSlot(e, 'before')}
                style={{ borderRight: b1 }}
                className={`relative flex flex-col overflow-hidden ${
                  dragOverSlot === 'before'
                    ? 'bg-[#DBEAFE] ring-2 ring-inset ring-[#2563EB]'
                    : 'bg-[#FFFFFF]'
                }`}
              >
                <div className="flex-1 min-h-0 w-full relative">
                  <FreeImageCanvas
                    items={data.beforeImageItems}
                    label="BEFORE"
                    interactive={!isExporting && Boolean(onUpdateData)}
                    isExporting={isExporting}
                    onChange={(next) => handleUpdateFreeImages('before', next)}
                    onEmptyClick={() => onSelectSection?.('beforeAfter')}
                  />
                </div>
                {data.beforeImageCaption.trim() && (
                  <div className="w-full text-center text-[9px] italic text-[#334155] pb-0.5 px-1 truncate shrink-0">
                    {data.beforeImageCaption}
                  </div>
                )}
              </div>

              {/* BEFORE Description */}
              <div
                onClick={() => onSelectSection?.('beforeAfter')}
                className="flex flex-col overflow-hidden cursor-pointer bg-[#FFFFFF]"
              >
                <div
                  className="h-[20px] flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: theme.subHeaderBg,
                    color: theme.subHeaderText,
                  }}
                >
                  <span
                    className="text-[10.5px] font-bold"
                    style={{ fontFamily: '"Times New Roman", Georgia, serif' }}
                  >
                    Description
                  </span>
                </div>
                <div className="flex-1 p-2 overflow-hidden">
                  <RichDescriptionText text={data.beforeDescription} />
                </div>
              </div>
            </div>

            {/* AFTER Half */}
            <div
              className="grid overflow-hidden"
              style={{
                gridTemplateColumns: `${100 - layout.afterDescWidthPct}% ${layout.afterDescWidthPct}%`,
              }}
            >
              {/* AFTER Free-Layout Attachment Box */}
              <div
                onDragOver={(e) => handleDragOver(e, 'after')}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDropOnSlot(e, 'after')}
                style={{ borderRight: b1 }}
                className={`relative flex flex-col overflow-hidden ${
                  dragOverSlot === 'after'
                    ? 'bg-[#DBEAFE] ring-2 ring-inset ring-[#2563EB]'
                    : 'bg-[#FFFFFF]'
                }`}
              >
                <div className="flex-1 min-h-0 w-full relative">
                  <FreeImageCanvas
                    items={data.afterImageItems}
                    label="AFTER"
                    interactive={!isExporting && Boolean(onUpdateData)}
                    isExporting={isExporting}
                    onChange={(next) => handleUpdateFreeImages('after', next)}
                    onEmptyClick={() => onSelectSection?.('beforeAfter')}
                  />
                </div>
                {data.afterImageCaption.trim() && (
                  <div className="w-full text-center text-[9px] italic text-[#334155] pb-0.5 px-1 truncate shrink-0">
                    {data.afterImageCaption}
                  </div>
                )}
              </div>

              {/* AFTER Description */}
              <div
                onClick={() => onSelectSection?.('beforeAfter')}
                className="flex flex-col overflow-hidden cursor-pointer bg-[#FFFFFF]"
              >
                <div
                  className="h-[20px] flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: theme.subHeaderBg,
                    color: theme.subHeaderText,
                  }}
                >
                  <span
                    className="text-[10.5px] font-bold"
                    style={{ fontFamily: '"Times New Roman", Georgia, serif' }}
                  >
                    Description
                  </span>
                </div>
                <div className="flex-1 p-2 overflow-hidden">
                  <RichDescriptionText text={data.afterDescription} />
                </div>
              </div>
            </div>
          </div>

          {/* BENCHMARK DATA & BENEFIT Royal Blue Header Bar */}
          <div
            onClick={() => onSelectSection?.('benchmarkBenefit')}
            className="grid grid-cols-[49.2%_50.8%] h-[24px] shrink-0 cursor-pointer"
            style={{ borderBottom: b1 }}
          >
            <div
              style={{
                borderRight: b1,
                backgroundColor: theme.benchmarkHeaderBg,
                color: theme.benchmarkHeaderText,
                fontFamily: '"Times New Roman", Georgia, serif',
              }}
              className="flex items-center justify-center text-[11.5px] font-bold tracking-wide"
            >
              BENCHMARK DATA
            </div>
            <div
              style={{
                backgroundColor: theme.benefitHeaderBg,
                color: theme.benefitHeaderText,
                fontFamily: '"Times New Roman", Georgia, serif',
              }}
              className="flex items-center justify-center text-[11.5px] font-bold tracking-wide"
            >
              BENEFIT
            </div>
          </div>

          {/* QUANTITATIVE / QUALITATIVE Sub-headers + Body */}
          <div
            onClick={() => onSelectSection?.('benchmarkBenefit')}
            className="flex-1 grid grid-cols-[49.2%_50.8%] overflow-hidden cursor-pointer min-h-0"
          >
            {/* BENCHMARK DATA Columns */}
            <div
              className="grid grid-cols-[60%_40%] overflow-hidden"
              style={{ borderRight: b1 }}
            >
              {/* Benchmark Quantitative */}
              <div
                className="flex flex-col overflow-hidden"
                style={{ borderRight: b1 }}
              >
                <div
                  className="h-[22px] flex items-center justify-center shrink-0"
                  style={{
                    borderBottom: b1,
                    backgroundColor: theme.labelBg,
                    color: theme.labelText,
                  }}
                >
                  <span className="text-[10px] font-bold">QUANTITATIVE</span>
                </div>
                <div className="flex-1 p-2 overflow-hidden">
                  <JustifiedBlockText text={data.benchmarkQuantitativeText} />
                </div>
              </div>

              {/* Benchmark Qualitative */}
              <div className="flex flex-col overflow-hidden">
                <div
                  className="h-[22px] flex items-center justify-center shrink-0"
                  style={{
                    borderBottom: b1,
                    backgroundColor: theme.labelBg,
                    color: theme.labelText,
                  }}
                >
                  <span className="text-[10px] font-bold">QUALITATIVE</span>
                </div>
                <div className="flex-1 p-2 overflow-hidden">
                  <JustifiedBlockText text={data.benchmarkQualitativeText} />
                </div>
              </div>
            </div>

            {/* BENEFIT Columns */}
            <div className="grid grid-cols-[55.5%_44.5%] overflow-hidden">
              {/* Benefit Quantitative */}
              <div
                className="flex flex-col overflow-hidden"
                style={{ borderRight: b1 }}
              >
                <div
                  className="h-[22px] flex items-center justify-center shrink-0"
                  style={{
                    borderBottom: b1,
                    backgroundColor: theme.labelBg,
                    color: theme.labelText,
                  }}
                >
                  <span className="text-[10px] font-bold">QUANTITATIVE</span>
                </div>
                <div className="flex-1 p-2 overflow-hidden">
                  <JustifiedBlockText text={data.benefitQuantitativeText} />
                </div>
              </div>

              {/* Benefit Qualitative */}
              <div className="flex flex-col overflow-hidden">
                <div
                  className="h-[22px] flex items-center justify-center shrink-0"
                  style={{
                    borderBottom: b1,
                    backgroundColor: theme.labelBg,
                    color: theme.labelText,
                  }}
                >
                  <span className="text-[10px] font-bold">QUALITATIVE</span>
                </div>
                <div className="flex-1 p-2 overflow-hidden">
                  <JustifiedBlockText text={data.benefitQualitativeText} />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ================= 6. FOOTER BOX: APPROVALS & RATING IDEA ================= */}
        <div
          style={{
            height: '82px',
            flexShrink: 0,
            border: b1,
            backgroundColor: '#FFFFFF',
          }}
          className="grid grid-cols-[49.5%_50.5%] px-2 py-1.5 gap-3 overflow-hidden"
        >
          {/* Left: 4 Approval Blocks */}
          <div className="grid grid-cols-[1.05fr_1.05fr_1.05fr_1.35fr] gap-3 items-stretch">
            {approvalRoles.map((role) => {
              const entry = data.approvals[role.key];
              return (
                <div
                  key={role.key}
                  onClick={() => onSelectSection?.('approvalRating')}
                  onDragOver={(e) => handleDragOver(e, role.slot)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDropOnSlot(e, role.slot)}
                  title={`Klik untuk edit atau drop tanda tangan ${role.label}`}
                  className={`flex flex-col justify-between cursor-pointer ${
                    dragOverSlot === role.slot ? 'ring-2 ring-blue-600 rounded' : ''
                  }`}
                >
                  <div className="text-[10.5px] text-[#000000] leading-tight">
                    {role.label}
                  </div>

                  <div className="grid grid-cols-[36px_1fr] items-center gap-1 mt-0.5">
                    <span className="text-[10px] text-[#000000]">Sign :</span>
                    <div
                      style={{ border: b1 }}
                      className="h-[22px] bg-[#FFFFFF] flex items-center justify-center px-1 overflow-hidden"
                    >
                      {entry.signImage ? (
                        <img
                          src={entry.signImage}
                          alt={`Sign ${role.label}`}
                          referrerPolicy="no-referrer"
                          className="max-h-[20px] max-w-full object-contain"
                        />
                      ) : (
                        <span className="text-[9.5px] italic text-[#000000] truncate">
                          {entry.signText}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-[36px_1fr] items-center gap-1 mt-0.5">
                    <span className="text-[10px] text-[#000000]">Initial :</span>
                    <div
                      style={{ border: b1 }}
                      className="h-[22px] bg-[#FFFFFF] flex items-center justify-center px-1 overflow-hidden"
                    >
                      <span
                        className="text-[10.5px] font-bold truncate"
                        style={{ color: theme.initialTextColor }}
                      >
                        {entry.initial}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Rating Idea Matrix */}
          <div className="flex flex-col justify-between">
            <div className="text-center text-[12px] text-[#000000] leading-none pt-0.5">
              Rating Idea :
            </div>

            <div className="grid grid-cols-[1fr_1fr_1fr_0.9fr] gap-2.5 items-end pb-0.5">
              {/* To Standarized */}
              <div className="flex flex-col gap-1">
                <div className="text-[10px] text-[#000000] text-center leading-none">
                  To Standarized
                </div>
                <div
                  className="grid grid-cols-5 h-[22px]"
                  style={{ border: b1 }}
                >
                  {STANDARIZED_CODES.map((code, i) => {
                    const isLetter = code === 'A';
                    const selected = data.rating.toStandarized.includes(code);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => handleToggleRating('toStandarized', code)}
                        style={{
                          borderRight: i < 4 ? b1 : 'none',
                          backgroundColor: selected
                            ? theme.ratingActiveBg
                            : isLetter
                            ? theme.ratingLetterBg
                            : '#FFFFFF',
                          color: selected ? theme.ratingActiveText : '#000000',
                        }}
                        className="flex items-center justify-center text-[10.5px] font-medium cursor-pointer transition-colors"
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* To Improve */}
              <div className="flex flex-col gap-1">
                <div className="text-[10px] text-[#000000] text-center leading-none">
                  To Improve
                </div>
                <div
                  className="grid grid-cols-5 h-[22px]"
                  style={{ border: b1 }}
                >
                  {IMPROVE_CODES.map((code, i) => {
                    const isLetter = code === 'B';
                    const selected = data.rating.toImprove.includes(code);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => handleToggleRating('toImprove', code)}
                        style={{
                          borderRight: i < 4 ? b1 : 'none',
                          backgroundColor: selected
                            ? theme.ratingActiveBg
                            : isLetter
                            ? theme.ratingLetterBg
                            : '#FFFFFF',
                          color: selected ? theme.ratingActiveText : '#000000',
                        }}
                        className="flex items-center justify-center text-[10.5px] font-medium cursor-pointer transition-colors"
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* To Create */}
              <div className="flex flex-col gap-1">
                <div className="text-[10px] text-[#000000] text-center leading-none">
                  To Create
                </div>
                <div
                  className="grid grid-cols-5 h-[22px]"
                  style={{ border: b1 }}
                >
                  {CREATE_CODES.map((code, i) => {
                    const isLetter = code === 'C';
                    const selected = data.rating.toCreate.includes(code);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => handleToggleRating('toCreate', code)}
                        style={{
                          borderRight: i < 4 ? b1 : 'none',
                          backgroundColor: selected
                            ? theme.ratingActiveBg
                            : isLetter
                            ? theme.ratingLetterBg
                            : '#FFFFFF',
                          color: selected ? theme.ratingActiveText : '#000000',
                        }}
                        className="flex items-center justify-center text-[10.5px] font-medium cursor-pointer transition-colors"
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Initial & Paraf */}
              <div
                onClick={() => onSelectSection?.('approvalRating')}
                className="flex flex-col gap-1 cursor-pointer"
              >
                <div className="text-[10px] text-[#000000] text-center leading-none">
                  Initial &amp; Paraf
                </div>
                <div
                  style={{ border: b1 }}
                  className="h-[22px] bg-[#FFFFFF] flex items-center justify-center px-1 text-[10px] font-bold text-[#000000] truncate"
                >
                  {data.rating.initialParaf}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
