const cache = new Map<string, HTMLImageElement>();
const failed = new Set<string>();

export function getSprite(dataUrl: string): HTMLImageElement | null {
  const G = globalThis as unknown as { Image?: new () => HTMLImageElement };
  if (!G.Image) return null;
  if (failed.has(dataUrl)) return null;
  const hit = cache.get(dataUrl);
  if (hit) return hit.complete && hit.naturalWidth > 0 ? hit : null;

  const img = new G.Image();
  img.onload = () => {
    cache.set(dataUrl, img);
  };
  img.onerror = () => {
    failed.add(dataUrl);
  };
  img.src = dataUrl;
  cache.set(dataUrl, img);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function clearSpriteCache(): void {
  cache.clear();
  failed.clear();
}
