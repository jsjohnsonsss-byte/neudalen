export interface LightFxParams {
  contact: number;
  contactWidth: number;
  halo: number;
  haloSize: number;
  dim: number;
  tint: string;
}

export const LIGHTFX_DEFAULT: LightFxParams = {
  contact: 0.34,
  contactWidth: 0.42,
  halo: 0.16,
  haloSize: 1.15,
  dim: 0.55,
  tint: '#E8EEF6',
};

const KEY = 'neudalen.lightfx.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export function loadLightFx(): LightFxParams {
  const store = ls();
  if (!store) return { ...LIGHTFX_DEFAULT };
  try {
    const raw = store.getItem(KEY);
    if (!raw) return { ...LIGHTFX_DEFAULT };
    const p = JSON.parse(raw) as Partial<LightFxParams>;
    return {
      contact:
        typeof p.contact === 'number' && Number.isFinite(p.contact)
          ? Math.max(0, Math.min(1, p.contact))
          : LIGHTFX_DEFAULT.contact,
      contactWidth:
        typeof p.contactWidth === 'number' && Number.isFinite(p.contactWidth)
          ? Math.max(0.1, Math.min(1.4, p.contactWidth))
          : LIGHTFX_DEFAULT.contactWidth,
      halo:
        typeof p.halo === 'number' && Number.isFinite(p.halo)
          ? Math.max(0, Math.min(0.8, p.halo))
          : LIGHTFX_DEFAULT.halo,
      haloSize:
        typeof p.haloSize === 'number' && Number.isFinite(p.haloSize)
          ? Math.max(0.3, Math.min(3, p.haloSize))
          : LIGHTFX_DEFAULT.haloSize,
      dim:
        typeof p.dim === 'number' && Number.isFinite(p.dim)
          ? Math.max(0, Math.min(0.95, p.dim))
          : LIGHTFX_DEFAULT.dim,
      tint: typeof p.tint === 'string' && p.tint.length > 0 ? p.tint : LIGHTFX_DEFAULT.tint,
    };
  } catch {
    return { ...LIGHTFX_DEFAULT };
  }
}

export function saveLightFx(p: LightFxParams): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(p));
  } catch {
    /* канал недоступен */
  }
}

export function lightFxLabel(key: keyof LightFxParams): string {
  const map: Record<keyof LightFxParams, string> = {
    contact: 'плотность тени',
    contactWidth: 'ширина тени',
    halo: 'ореол источника',
    haloSize: 'размер ореола',
    dim: 'затемнение вне луча',
    tint: 'цвет источника',
  };
  return map[key] ?? key;
}
