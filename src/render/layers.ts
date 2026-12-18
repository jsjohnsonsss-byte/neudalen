export type LayerId =
  | 'beam' | 'pool' | 'shadow' | 'backfx' | 'halo'
  | 'figure' | 'dim' | 'wash' | 'frontfx' | 'plate' | 'vignette';

export type LayerOrder = Record<LayerId, number>;

export const LAYER_IDS: LayerId[] = [
  'beam', 'pool', 'shadow', 'backfx', 'halo',
  'figure', 'dim', 'wash', 'frontfx', 'plate', 'vignette',
];

export const LAYER_LABEL: Record<LayerId, string> = {
  beam: 'луч света',
  pool: 'пятно на подиуме',
  shadow: 'тень под ногами',
  backfx: 'эффект за спиной',
  halo: 'ореол источника',
  figure: 'фигура героя',
  dim: 'затемнение вне луча',
  wash: 'засветка фигуры',
  frontfx: 'эффект перед героем',
  plate: 'плашка с ником',
  vignette: 'затемнение краёв',
};

export const LAYER_DEFAULT: LayerOrder = {
  beam: 10,
  pool: 20,
  shadow: 25,
  backfx: 30,
  halo: 35,
  figure: 40,
  dim: 42,
  wash: 45,
  frontfx: 50,
  plate: 60,
  vignette: 70,
};

const KEY = 'neudalen.layers.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export function loadLayerOrder(): LayerOrder {
  const store = ls();
  const out: LayerOrder = { ...LAYER_DEFAULT };
  if (!store) return out;
  try {
    const raw = store.getItem(KEY);
    if (!raw) return out;
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== 'object') return out;
    const src = p as Record<string, unknown>;
    for (const id of LAYER_IDS) {
      const v = src[id];
      if (typeof v === 'number' && Number.isFinite(v)) {
        out[id] = Math.max(0, Math.min(999, Math.round(v)));
      }
    }
    return out;
  } catch {
    return out;
  }
}

export function saveLayerOrder(order: LayerOrder): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(order));
  } catch {
    /* канал недоступен */
  }
}

export function sortedLayers(order: LayerOrder): LayerId[] {
  return LAYER_IDS.slice().sort((a, b) => (order[a] ?? 0) - (order[b] ?? 0));
}


export function validateLayers(order?: LayerOrder): string[] {
  const errs: string[] = [];
  const o = order ?? loadLayerOrder();
  for (const id of LAYER_IDS) {
    const v = o[id];
    if (typeof v !== 'number' || !Number.isFinite(v)) errs.push(`слой ${id} без номера`);
    if (v < 0 || v > 999) errs.push(`слой ${id} вне 0…999`);
  }
  const fig = o.figure;
  const shadow = o.shadow;
  const wash = o.wash;
  if (fig <= shadow) errs.push('фигура рисуется раньше тени — тень перекроет героя');
  if (wash <= fig) errs.push('засветка ниже фигуры — свет не попадёт на героя');
  return errs;
}



