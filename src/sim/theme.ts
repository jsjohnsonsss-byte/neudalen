import themeJson from '../content/themes/theme_default.json';

export interface ThemeTokens {
  [key: string]: string;
}

export interface ThemeOverride {
  target: string;
  mode: 'image' | 'text';
  slice9?: [number, number, number, number];
  label?: { show: boolean; size: number; color: string; offsetY: number };
  hit?: { w: number; h: number };
  hidden?: boolean;
}

export interface ThemeDef {
  id: string;
  tokens: ThemeTokens;
  overrides: ThemeOverride[];
}

const KEY = 'neudalen.theme.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export const DEFAULT_THEME = themeJson as unknown as ThemeDef;

export function loadTheme(): ThemeDef {
  const store = ls();
  if (!store) return DEFAULT_THEME;
  try {
    const raw = store.getItem(KEY);
    if (!raw) return DEFAULT_THEME;
    const parsed = JSON.parse(raw) as ThemeDef;
    if (!parsed || !parsed.tokens) return DEFAULT_THEME;
    return parsed;
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveTheme(def: ThemeDef): boolean {
  const store = ls();
  if (!store) return false;
  try {
    store.setItem(KEY, JSON.stringify(def));
    return true;
  } catch {
    return false;
  }
}

export function applyTheme(def: ThemeDef): void {
  const G = globalThis as unknown as { document?: { documentElement: { style: { setProperty(k: string, v: string): void } } } };
  const root = G.document?.documentElement;
  if (!root) return;
  for (const [k, v] of Object.entries(def.tokens)) {
    root.style.setProperty(`--${k.replace(/\./g, '-')}`, v);
  }
}

export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string): number => {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const r = parseInt(full.slice(0, 2), 16) / 255;
    const g = parseInt(full.slice(2, 4), 16) / 255;
    const bl = parseInt(full.slice(4, 6), 16) / 255;
    const f = (c: number): number => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl);
  };
  const l1 = lum(a);
  const l2 = lum(b);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export function validateTheme(def: ThemeDef): string[] {
  const errs: string[] = [];
  const bg = def.tokens['bg.base'];
  const txt = def.tokens['text.primary'];
  if (!bg || !txt) {
    errs.push('нет базовых токенов bg.base или text.primary');
    return errs;
  }
  const ratio = contrastRatio(bg, txt);
  if (ratio < 4.5) errs.push(`контраст текста ${ratio.toFixed(2)}, нужно не меньше 4.5`);
  for (const o of def.overrides) {
    if (o.hit && (o.hit.w < 48 || o.hit.h < 48)) {
      errs.push(`элемент ${o.target}: хитбокс меньше 48 dp`);
    }
  }
  return errs;
}
