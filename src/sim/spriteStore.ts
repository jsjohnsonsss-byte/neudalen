const KEY = 'neudalen.sprites.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export type SpriteMap = Record<string, string>;

export function loadSprites(): SpriteMap {
  const store = ls();
  if (!store) return {};
  try {
    const raw = store.getItem(KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== 'object') return {};
    const out: SpriteMap = {};
    for (const [k, v] of Object.entries(p as Record<string, unknown>)) {
      if (typeof v === 'string' && v.startsWith('data:image')) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveSprites(map: SpriteMap): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(map));
  } catch {
    /* канал переполнен — спрайт слишком тяжёлый */
  }
}

export function setSprite(id: string, url: string | null): SpriteMap {
  const cur = loadSprites();
  if (url) cur[id] = url;
  else delete cur[id];
  saveSprites(cur);
  return cur;
}

export function spriteCount(): number {
  return Object.keys(loadSprites()).length;
}
