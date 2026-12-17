import { SAVE_VERSION } from '../version';
import { fingerprint, formatCode, uuid } from './code';
import { freshLottery, normalizeLottery } from '../sim/lottery';
import { freshShop, normalizeShop } from '../sim/shop';
import { freshWheel, normalizeWheel } from '../sim/wheel';
import type { SaveState } from './types';

const KEY = 'neudalen.save.v1';
const TMP = 'neudalen.save.tmp';
const BROKEN = 'neudalen.save.broken';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export function freshSave(now = Date.now()): SaveState {
  const id = uuid();
  return {
    v: SAVE_VERSION,
    player: { id, code: formatCode(fingerprint(id)), nick: 'носитель', createdAt: now, ending: null },
    wallet: { bits: 0, keys: 0, impulse: 0 },
    ledger: [],
    items: [],
    runs: [],
    prog: { nodes: [], nodeAt: {}, cards: [], heroes: [], statuses: [] },
    campaign: { chapter: 1, node: 0, cleared: [], endings: [] },
    achieved: [],
    wheel: freshWheel(now),
    shop: freshShop(now),
    lottery: freshLottery(now),
    vip: { until: 0, tierId: null, adFree: false },
    bossKills: 0,
    bossDry: 0,
    tickets: [],
    stats: {},
    createdAt: now,
  };
}

export function normalize(raw: unknown): SaveState {
  if (!raw || typeof raw !== 'object') return freshSave();
  const s = raw as Partial<SaveState>;
  if (s.v !== SAVE_VERSION) return freshSave();
  if (!s.player || !s.wallet || !Array.isArray(s.items)) return freshSave();
  const now = Date.now();
  return {
    v: SAVE_VERSION,
    player: s.player,
    wallet: {
      bits: Math.max(0, s.wallet.bits ?? 0),
      keys: Math.max(0, s.wallet.keys ?? 0),
      impulse: Math.max(0, s.wallet.impulse ?? 0),
    },
    ledger: Array.isArray(s.ledger) ? s.ledger.slice(-500) : [],
    items: s.items,
    runs: Array.isArray(s.runs) ? s.runs.slice(-200) : [],
    prog: {
      nodes: s.prog?.nodes ?? [],
      nodeAt: s.prog?.nodeAt ?? {},
      cards: s.prog?.cards ?? [],
      heroes: s.prog?.heroes ?? [],
      statuses: s.prog?.statuses ?? [],
    },
    campaign: {
      chapter: s.campaign?.chapter ?? 1,
      node: s.campaign?.node ?? 0,
      cleared: s.campaign?.cleared ?? [],
      endings: s.campaign?.endings ?? [],
    },
    achieved: s.achieved ?? [],
    wheel: normalizeWheel(s.wheel, now),
    shop: normalizeShop(s.shop, now),
    lottery: normalizeLottery(s.lottery, now),
    vip: {
      until: s.vip?.until ?? 0,
      tierId: s.vip?.tierId ?? null,
      adFree: s.vip?.adFree ?? false,
    },
    bossKills: s.bossKills ?? 0,
    bossDry: s.bossDry ?? 0,
    tickets: s.tickets ?? [],
    stats: s.stats ?? {},
    createdAt: s.createdAt ?? now,
  };
}

export function loadSave(): SaveState {
  const store = ls();
  if (!store) return freshSave();
  try {
    const raw = store.getItem(KEY);
    if (!raw) return freshSave();
    return normalize(JSON.parse(raw) as unknown);
  } catch {
    try {
      store.setItem(BROKEN, store.getItem(KEY) ?? '');
      store.removeItem(KEY);
    } catch {
      /* канал недоступен */
    }
    return freshSave();
  }
}

export function writeSave(s: SaveState): boolean {
  const store = ls();
  if (!store) return false;
  try {
    store.setItem(TMP, JSON.stringify(s));
    store.setItem(KEY, store.getItem(TMP) ?? '');
    store.removeItem(TMP);
    return true;
  } catch {
    return false;
  }
}
