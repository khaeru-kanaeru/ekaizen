import { FreeImageItem } from '../types/kaizen';

export const MAX_FREE_IMAGES = 6;
export const MIN_IMG_PCT = 10;

export function createImageItemId(): string {
  return `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Strictly clamps an image item so it always stays 100% inside [0..100]% of its attachment box.
 */
export function clampFreeImage(item: FreeImageItem): FreeImageItem {
  const w = round2(Math.max(MIN_IMG_PCT, Math.min(100, item.w)));
  const h = round2(Math.max(MIN_IMG_PCT, Math.min(100, item.h)));
  const x = round2(Math.max(0, Math.min(100 - w, item.x)));
  const y = round2(Math.max(0, Math.min(100 - h, item.y)));
  return {
    ...item,
    x,
    y,
    w,
    h,
    z: Number.isFinite(item.z) ? item.z : 1,
  };
}

/**
 * Smart neat arrangement presets for 1..6 images (matching the classic template
 * e.g. 3 images = 2 top side-by-side + 1 wide bottom).
 */
export function autoArrangeFreeImages(items: FreeImageItem[]): FreeImageItem[] {
  const count = items.length;
  if (count === 0) return [];

  if (count === 1) {
    return [clampFreeImage({ ...items[0], x: 3, y: 3, w: 94, h: 94, z: 1 })];
  }

  if (count === 2) {
    return [
      clampFreeImage({ ...items[0], x: 2, y: 5, w: 47, h: 90, z: 1 }),
      clampFreeImage({ ...items[1], x: 51, y: 5, w: 47, h: 90, z: 2 }),
    ];
  }

  if (count === 3) {
    return [
      clampFreeImage({ ...items[0], x: 2, y: 2, w: 47, h: 47, z: 1 }),
      clampFreeImage({ ...items[1], x: 51, y: 2, w: 47, h: 47, z: 2 }),
      clampFreeImage({ ...items[2], x: 2, y: 51, w: 96, h: 47, z: 3 }),
    ];
  }

  if (count === 4) {
    const slots = [
      { x: 2, y: 2, w: 47, h: 47 },
      { x: 51, y: 2, w: 47, h: 47 },
      { x: 2, y: 51, w: 47, h: 47 },
      { x: 51, y: 51, w: 47, h: 47 },
    ];
    return items.map((item, idx) =>
      clampFreeImage({ ...item, ...slots[idx], z: idx + 1 })
    );
  }

  // 5..6 images -> 3x2 grid
  const cols = 3;
  const rows = 2;
  const gap = 2;
  const cellW = (100 - gap * (cols + 1)) / cols;
  const cellH = (100 - gap * (rows + 1)) / rows;
  return items.slice(0, MAX_FREE_IMAGES).map((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    return clampFreeImage({
      ...item,
      x: gap + col * (cellW + gap),
      y: gap + row * (cellH + gap),
      w: cellW,
      h: cellH,
      z: idx + 1,
    });
  });
}

/**
 * Adds newly uploaded data URLs into an existing free-layout array.
 * - If the box was empty, uses smart auto-arrangement so initial drop looks clean.
 * - If user already has images, keeps existing positions untouched and places new
 *   images in neat staggered slots inside the attachment box.
 */
export function appendFreeImages(
  existing: FreeImageItem[],
  newSrcs: string[],
  maxImages = MAX_FREE_IMAGES
): FreeImageItem[] {
  const remaining = Math.max(0, maxImages - existing.length);
  const toAdd = newSrcs.slice(0, remaining);
  if (toAdd.length === 0) return existing;

  if (existing.length === 0) {
    const created: FreeImageItem[] = toAdd.map((src, i) => ({
      id: createImageItemId(),
      src,
      x: 4,
      y: 4,
      w: 92,
      h: 92,
      z: i + 1,
    }));
    return autoArrangeFreeImages(created);
  }

  let maxZ = existing.reduce((acc, it) => Math.max(acc, it.z || 1), 1);
  const cascadeSlots = [
    { x: 52, y: 4, w: 45, h: 45 },
    { x: 4, y: 51, w: 45, h: 45 },
    { x: 52, y: 51, w: 45, h: 45 },
    { x: 26, y: 26, w: 48, h: 48 },
    { x: 14, y: 14, w: 45, h: 45 },
    { x: 40, y: 40, w: 45, h: 45 },
  ];

  const added: FreeImageItem[] = toAdd.map((src, idx) => {
    maxZ += 1;
    const slot = cascadeSlots[(existing.length + idx - 1) % cascadeSlots.length];
    return clampFreeImage({
      id: createImageItemId(),
      src,
      x: slot.x,
      y: slot.y,
      w: slot.w,
      h: slot.h,
      z: maxZ,
    });
  });

  return [...existing, ...added];
}

/**
 * Migrates legacy string[] image lists into FreeImageItem[] cleanly.
 */
export function normalizeFreeImageItems(
  rawItems: unknown,
  legacyStrings: string[]
): FreeImageItem[] {
  if (Array.isArray(rawItems) && rawItems.length > 0) {
    const valid: FreeImageItem[] = [];
    for (let i = 0; i < rawItems.length; i++) {
      const entry = rawItems[i] as Partial<FreeImageItem> | null;
      if (entry && typeof entry.src === 'string' && entry.src.length > 0) {
        valid.push(
          clampFreeImage({
            id: typeof entry.id === 'string' && entry.id ? entry.id : createImageItemId(),
            src: entry.src,
            x: typeof entry.x === 'number' ? entry.x : 4,
            y: typeof entry.y === 'number' ? entry.y : 4,
            w: typeof entry.w === 'number' ? entry.w : 92,
            h: typeof entry.h === 'number' ? entry.h : 92,
            z: typeof entry.z === 'number' ? entry.z : i + 1,
          })
        );
      }
    }
    if (valid.length > 0) return valid.slice(0, MAX_FREE_IMAGES);
  }

  if (legacyStrings.length > 0) {
    const created: FreeImageItem[] = legacyStrings
      .slice(0, MAX_FREE_IMAGES)
      .map((src, idx) => ({
        id: createImageItemId(),
        src,
        x: 4,
        y: 4,
        w: 92,
        h: 92,
        z: idx + 1,
      }));
    return autoArrangeFreeImages(created);
  }

  return [];
}

/**
 * Brings an image item to the top of the z-order stack.
 */
export function bringImageToFront(
  items: FreeImageItem[],
  id: string
): FreeImageItem[] {
  const maxZ = items.reduce((acc, it) => Math.max(acc, it.z || 1), 1);
  return items.map((it) => (it.id === id ? { ...it, z: maxZ + 1 } : it));
}
