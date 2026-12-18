import { loadSprites } from '../sim/spriteStore';
import { PACK } from '../sim/content';

const cache = new Map<string, HTMLImageElement>();
const failed = new Set<string>();

export function resolveSprite(id: string): string | null {
  const local = loadSprites()[id];
  if (local) return local;
  if (PACK?.spriteMode?.[id] === 'uploaded') return PACK.sprites?.[id] ?? null;
  return null;
}

export function getSprite(url: string): HTMLImageElement | null {
  const G = globalThis as unknown as { Image?: new () => HTMLImageElement };
  if (!G.Image) return null;
  if (failed.has(url)) return null;

  const hit = cache.get(url);
  if (hit) return hit.complete && hit.naturalWidth > 0 ? hit : null;

  const img = new G.Image();
  img.onerror = () => failed.add(url);
  img.src = url;
  cache.set(url, img);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function spriteFor(id: string): HTMLImageElement | null {
  const url = resolveSprite(id);
  return url ? getSprite(url) : null;
}

export function clearSpriteCache(): void {
  cache.clear();
  failed.clear();
}
