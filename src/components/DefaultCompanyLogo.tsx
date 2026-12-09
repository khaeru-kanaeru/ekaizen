import React from 'react';

export const DEFAULT_LOGO_PATH = `${import.meta.env.BASE_URL}assets/aistudio/logo-banshu_81cd06ad.png`;

export const DefaultCompanyLogo: React.FC<{ className?: string }> = ({
  className = 'w-12 h-12',
}) => {
  return (
    <img
      src={DEFAULT_LOGO_PATH}
      alt="Logo Perusahaan"
      referrerPolicy="no-referrer"
      className={`${className} object-contain`}
    />
  );
};

let cachedDefaultLogoPng: string | null = null;

/**
 * Loads the official Banshu PNG logo asset as a base64 Data URL so Excel (.xlsx)
 * exports embed the exact pixel-identical logo in the top-left corner.
 */
export async function getDefaultLogoPngDataUrl(): Promise<string> {
  if (cachedDefaultLogoPng) {
    return cachedDefaultLogoPng;
  }
  try {
    const res = await fetch(DEFAULT_LOGO_PATH);
    if (!res.ok) return '';
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        cachedDefaultLogoPng = result;
        resolve(result);
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
}
