const rawApiBase = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ''
)
  .trim()
  .replace(/\/+$/, '');

export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return rawApiBase ? `${rawApiBase}${normalizedPath}` : normalizedPath;
}

export const STATIC_HOST_AI_ERROR =
  'Fitur AI membutuhkan server backend (GitHub Pages hanya hosting statis). Hubungkan repo GitHub ke Vercel/Render lalu isi variabel API_BASE_URL di GitHub Settings, atau akses langsung dari URL Vercel/Render.';
