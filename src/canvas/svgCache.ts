import { PartCategory } from '../engine/types';

export type PartView = 'top' | 'side';

type CacheKey = `${PartCategory}:${PartView}`;

const SVG_PATHS: Partial<Record<CacheKey, string>> = {
  'motor:top': '/assets/parts/motor-top.svg',
  'motor:side': '/assets/parts/motor-side.svg',
  'fc:top': '/assets/parts/fc-top.svg',
  'fc:side': '/assets/parts/fc-side.svg',
  'battery:top': '/assets/parts/battery-top.svg',
  'battery:side': '/assets/parts/battery-side.svg',
  'esc:top': '/assets/parts/esc-top.svg',
  'servo:top': '/assets/parts/servo-top.svg',
};

const imageCache = new Map<CacheKey, HTMLImageElement>();
const loadedKeys = new Set<CacheKey>();
const listeners = new Set<() => void>();
let preloaded = false;

function notifyListeners(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore subscriber errors so other listeners still update
    }
  });
}

function ensurePreloaded(): void {
  if (preloaded || typeof Image === 'undefined') return;
  preloaded = true;

  (Object.entries(SVG_PATHS) as Array<[CacheKey, string]>).forEach(([key, src]) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      loadedKeys.add(key);
      notifyListeners();
    };
    img.onerror = () => {
      // Leave unloaded so getPartSvgImage returns null and falls back to rect
    };
    img.src = src;
    imageCache.set(key, img);

    if (img.complete && img.naturalWidth > 0) {
      loadedKeys.add(key);
    }
  });
}

// Kick off preloading immediately in browser environments
ensurePreloaded();

/**
 * Returns a loaded HTMLImageElement for the given part category and view,
 * or null if no dedicated SVG exists (e.g., esc/servo side, payload) or not yet loaded.
 */
export function getPartSvgImage(
  category: PartCategory,
  view: PartView
): HTMLImageElement | null {
  ensurePreloaded();
  const key: CacheKey = `${category}:${view}`;
  if (!SVG_PATHS[key]) return null;
  const img = imageCache.get(key);
  if (!img || !loadedKeys.has(key) || !img.complete || img.naturalWidth === 0) {
    return null;
  }
  return img;
}

/**
 * Subscribe to SVG cache load notifications so canvases can re-render when assets finish loading.
 */
export function subscribeSvgCache(cb: () => void): () => void {
  ensurePreloaded();
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/**
 * Resolves once all 8 part SVGs have finished loading (or errored) so exports
 * render crisp vector graphics immediately.
 */
export function loadPartSvgs(): Promise<void> {
  ensurePreloaded();
  const keys = Object.keys(SVG_PATHS) as CacheKey[];
  const pending: Promise<void>[] = [];

  for (const key of keys) {
    const img = imageCache.get(key);
    if (!img || loadedKeys.has(key) || img.complete) continue;
    pending.push(
      new Promise<void>((resolve) => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
      })
    );
  }

  return Promise.all(pending).then(() => undefined);
}
