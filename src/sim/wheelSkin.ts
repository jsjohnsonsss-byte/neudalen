export interface WheelSkinRow {
  label: string;
  color: string;
}

export type WheelSkin = Record<string, WheelSkinRow>;

const KEY = 'neudalen.wheelskin.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export function loadWheelSkin(): WheelSkin {
  const store = ls();
  if (!store) return {};
  try {
    const raw = store.getItem(KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== 'object') return {};
    const out: WheelSkin = {};
    for (const [id, v] of Object.entries(p as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const r = v as { label?: unknown; color?: unknown };
      out[id] = {
        label: typeof r.label === 'string' ? r.label : '',
        color: typeof r.color === 'string' ? r.color : '',
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function saveWheelSkin(skin: WheelSkin): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(skin));
  } catch {
    /* канал недоступен */
  }
}

export const SLOT_COLORS: string[] = [
  '#1FBF66',
  '#2E7BD6',
  '#C21E54',
  '#8A5A2B',
  '#46F090',
  '#6C8CFF',
  '#FFC65C',
  '#3FD1C1',
  '#FF4D7E',
  '#E8EEF6',
];

export function slotColor(skin: WheelSkin, id: string, index: number): string {
  const custom = skin[id]?.color;
  if (custom) return custom;
  return SLOT_COLORS[index % SLOT_COLORS.length] ?? '#46F090';
}

export function slotLabel(skin: WheelSkin, id: string, fallback: string): string {
  const custom = skin[id]?.label;
  return custom && custom.length > 0 ? custom : fallback;
}
