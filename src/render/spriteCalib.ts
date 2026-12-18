export interface SpriteCalib {
  dx: number;
  dy: number;
  scale: number;
  rot: number;
}

export const CALIB_DEFAULT: SpriteCalib = { dx: 0, dy: 0, scale: 1, rot: 0 };

const KEY = 'neudalen.spritecalib.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function one(src: unknown): SpriteCalib {
  if (!src || typeof src !== 'object') return { ...CALIB_DEFAULT };
  const p = src as Record<string, unknown>;
  const num = (k: string, lo: number, hi: number): number => {
    const v = p[k];
    return typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : 0;
  };
  return {
    dx: num('dx', -0.5, 0.5),
    dy: num('dy', -0.5, 0.5),
    scale: typeof p.scale === 'number' && Number.isFinite(p.scale) ? clamp(p.scale, 0.4, 2.4) : 1,
    rot: num('rot', -180, 180),
  };
}

export type CalibMap = Record<string, SpriteCalib>;

export function loadCalibMap(): CalibMap {
  const store = ls();
  if (!store) return {};
  try {
    const raw = store.getItem(KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== 'object') return {};
    const out: CalibMap = {};
    for (const [k, v] of Object.entries(p as Record<string, unknown>)) out[k] = one(v);
    return out;
  } catch {
    return {};
  }
}

export function saveCalibMap(map: CalibMap): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(map));
  } catch {
    /* канал недоступен */
  }
}

export function calibOf(id: string): SpriteCalib {
  return loadCalibMap()[id] ?? { ...CALIB_DEFAULT };
}

export function setCalib(id: string, c: SpriteCalib): CalibMap {
  const map = loadCalibMap();
  map[id] = one(c);
  saveCalibMap(map);
  return map;
}

export function resetCalib(id: string): CalibMap {
  const map = loadCalibMap();
  delete map[id];
  saveCalibMap(map);
  return map;
}

/**
 * Рисует спрайт с поправкой калибровки.
 * cx, cy — точка, куда должна попасть середина подошвы персонажа.
 * size — желаемый размер по большей стороне.
 */
export function drawCalibrated(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  id: string,
  cx: number,
  cy: number,
  size: number,
  alpha = 1
): void {
  const c = calibOf(id);
  const w = size * c.scale;
  const h = size * c.scale;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx + c.dx * size, cy + c.dy * size);
  if (Math.abs(c.rot) > 0.01) ctx.rotate((c.rot * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.restore();
}

export function validateCalib(): string[] {
  const errs: string[] = [];
  for (const [id, c] of Object.entries(loadCalibMap())) {
    if (c.scale < 0.4 || c.scale > 2.4) errs.push(`калибровка ${id}: масштаб вне 0.4…2.4`);
    if (Math.abs(c.dx) > 0.5 || Math.abs(c.dy) > 0.5) {
      errs.push(`калибровка ${id}: сдвиг вне ±0.5`);
    }
    if (Math.abs(c.rot) > 180) errs.push(`калибровка ${id}: поворот вне ±180`);
  }
  return errs;
}
