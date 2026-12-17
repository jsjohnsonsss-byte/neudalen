import type { ShopDef, ShopEntry } from './types';

function h(s: string): number {
  let x = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    x ^= s.charCodeAt(i);
    x = Math.imul(x, 16777619) >>> 0;
  }
  return x >>> 0;
}

export interface ShopState {
  date: string;
  bought: Record<string, number>;
}

export function freshShop(now = Date.now()): ShopState {
  return { date: new Date(now).toISOString().slice(0, 10), bought: {} };
}

export function normalizeShop(state: ShopState | undefined, now = Date.now()): ShopState {
  const today = new Date(now).toISOString().slice(0, 10);
  if (!state || state.date !== today) return freshShop(now);
  return { date: state.date, bought: { ...state.bought } };
}

export function dayIndex(now = Date.now()): number {
  return Math.floor(now / (24 * 3600 * 1000));
}

export function rotated(entry: ShopEntry, now = Date.now()): boolean {
  if (entry.rotateEveryDays <= 0) return true;
  return h(`${entry.id}:${Math.floor(dayIndex(now) / entry.rotateEveryDays)}`) % 2 === 0;
}

export function dailyOf(shop: ShopDef, now = Date.now()): ShopEntry | null {
  const list = shop.entries.filter((e) => e.section === 'день');
  if (list.length === 0) return null;
  return list[h(`day:${dayIndex(now)}`) % list.length] ?? null;
}

export function priceOf(entry: ShopEntry, shop: ShopDef, isDaily: boolean): { bits: number; keys: number } {
  const disc = isDaily ? 1 - shop.dailyDiscount : 1;
  return {
    bits: Math.round(entry.priceBits * disc),
    keys: entry.priceKeys,
  };
}

export function canBuy(entry: ShopEntry, state: ShopState): boolean {
  const used = state.bought[entry.id] ?? 0;
  return used < entry.limitPerDay;
}

export function sectionRows(shop: ShopDef, section: string, now = Date.now()): ShopEntry[] {
  if (section === 'день') {
    const d = dailyOf(shop, now);
    return d ? [d] : [];
  }
  return shop.entries.filter((e) => e.section === section && rotated(e, now));
}

export function sections(): string[] {
  return ['склад', 'магазин', 'день', 'витрина'];
}
