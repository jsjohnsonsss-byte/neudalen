import { SAVE_VERSION } from '../version';
import { fingerprint, formatCode, uuid } from './code';
import type {
  CampaignState, ItemInstance, LedgerEntry, LotteryDraw, LotteryState, LotteryTicket,
  Player, Progression, RunRecord, SaveState, ShopState, VipState, Wallet, WheelState,
} from './types';

const KEY = 'neudalen.save.v1';
const TMP = 'neudalen.save.tmp';
const BROKEN = 'neudalen.save.broken';

const LEDGER_CAP = 500;
const RUNS_CAP = 200;
const TICKETS_CAP = 60;
const DRAWS_CAP = 24;

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export function dayKey(at = Date.now()): string {
  const d = new Date(at);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate()
  ).padStart(2, '0')}`;
}

export function weekKey(at = Date.now()): string {
  const src = new Date(at);
  const d = new Date(Date.UTC(src.getUTCFullYear(), src.getUTCMonth(), src.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - day + 1);
  return dayKey(d.getTime());
}

export function freshWheel(at = Date.now()): WheelState {
  return { day: dayKey(at), used: 0, adUsed: 0, pity: 0, lastAt: 0 };
}

export function freshShop(at = Date.now()): ShopState {
  return { day: dayKey(at), bought: {}, dealId: '' };
}

export function freshLottery(at = Date.now()): LotteryState {
  return { week: weekKey(at), adMarks: 0, tickets: [], draws: [], lastClaimAt: 0 };
}

export function freshVip(): VipState {
  return { tierId: '', until: 0, purchasedAt: 0 };
}

export function freshSave(now = Date.now()): SaveState {
  const id = uuid();
  const player: Player = {
    id,
    code: formatCode(fingerprint(id)),
    nick: 'носитель',
    createdAt: now,
    ending: null,
  };
  const wallet: Wallet = { bits: 0, keys: 0, impulse: 0 };
  const prog: Progression = { nodes: [], nodeAt: {}, cards: [], heroes: [], statuses: [] };
  const campaign: CampaignState = { chapter: 1, node: 0, cleared: [], endings: [] };

  return {
    v: SAVE_VERSION,
    player,
    wallet,
    ledger: [],
    items: [],
    runs: [],
    prog,
    campaign,
    stats: {},
    achieved: [],
    wheel: freshWheel(now),
    shop: freshShop(now),
    lottery: freshLottery(now),
    vip: freshVip(),
    bossKills: 0,
    createdAt: now,
  };
}

function num(v: unknown, fallback = 0, lo = 0, hi = Number.MAX_SAFE_INTEGER): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(hi, Math.max(lo, v));
}

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function arr<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function walletOf(raw: unknown): Wallet {
  const w = (raw ?? {}) as Partial<Wallet>;
  return {
    bits: num(w.bits, 0, 0),
    keys: num(w.keys, 0, 0),
    impulse: num(w.impulse, 0, 0),
  };
}

function playerOf(raw: unknown, now: number): Player {
  const p = (raw ?? {}) as Partial<Player>;
  const id = str(p.id) || uuid();
  return {
    id,
    code: str(p.code) || formatCode(fingerprint(id)),
    nick: str(p.nick, 'носитель').slice(0, 24) || 'носитель',
    createdAt: num(p.createdAt, now),
    ending: typeof p.ending === 'string' ? p.ending : null,
  };
}

function progOf(raw: unknown): Progression {
  const p = (raw ?? {}) as Partial<Progression>;
  const nodeAt: Record<string, number> = {};
  if (p.nodeAt && typeof p.nodeAt === 'object') {
    for (const [k, v] of Object.entries(p.nodeAt as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) nodeAt[k] = v;
    }
  }
  return {
    nodes: strList(p.nodes),
    nodeAt,
    cards: strList(p.cards),
    heroes: strList(p.heroes),
    statuses: strList(p.statuses),
  };
}

function campaignOf(raw: unknown): CampaignState {
  const c = (raw ?? {}) as Partial<CampaignState>;
  return {
    chapter: num(c.chapter, 1, 1, 12),
    node: num(c.node, 0, 0, 8),
    cleared: strList(c.cleared),
    endings: strList(c.endings),
  };
}

function statsOf(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

function ledgerOf(raw: unknown): LedgerEntry[] {
  const list: LedgerEntry[] = [];
  for (const item of arr<unknown>(raw)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const cur = r.cur;
    if (cur !== 'bits' && cur !== 'keys' && cur !== 'impulse') continue;
    list.push({
      id: str(r.id) || uuid(),
      cur,
      delta: num(r.delta, 0, -1e12, 1e12),
      reason: str(r.reason, 'manual'),
      at: num(r.at, Date.now()),
    });
  }
  return list.slice(-LEDGER_CAP);
}

function itemsOf(raw: unknown): ItemInstance[] {
  const list: ItemInstance[] = [];
  for (const item of arr<unknown>(raw)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const defId = str(r.defId);
    if (!defId) continue;
    const rolls: Record<string, number | string> = {};
    if (r.rolls && typeof r.rolls === 'object') {
      for (const [k, v] of Object.entries(r.rolls as Record<string, unknown>)) {
        if (typeof v === 'number' || typeof v === 'string') rolls[k] = v;
      }
    }
    list.push({
      id: str(r.id) || uuid(),
      defId,
      serial: num(r.serial, 1, 1, 1e6),
      ownerId: str(r.ownerId),
      rolls,
      seals: num(r.seals, 0, 0),
      mintedAt: num(r.mintedAt, Date.now()),
      tradableAfter: num(r.tradableAfter, 0),
    });
  }
  return list;
}

function runsOf(raw: unknown): RunRecord[] {
  const list: RunRecord[] = [];
  for (const item of arr<unknown>(raw)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const status = r.status === 'won' ? 'won' : 'dead';
    list.push({
      id: str(r.id) || uuid(),
      mode: str(r.mode, 'flow'),
      seed: num(r.seed, 0),
      score: num(r.score, 0),
      bits: num(r.bits, 0),
      kills: num(r.kills, 0),
      level: num(r.level, 1, 1),
      seconds: num(r.seconds, 0),
      status,
      mutator: typeof r.mutator === 'string' ? r.mutator : null,
      heroId: str(r.heroId, 'hero_scan_01'),
      nodeId: typeof r.nodeId === 'string' ? r.nodeId : null,
      syn: strList(r.syn),
      at: num(r.at, Date.now()),
    });
  }
  return list.slice(-RUNS_CAP);
}

function wheelOf(raw: unknown, now: number): WheelState {
  const w = (raw ?? {}) as Partial<WheelState>;
  const day = str(w.day, dayKey(now));
  if (day !== dayKey(now)) return freshWheel(now);
  return {
    day,
    used: num(w.used, 0, 0),
    adUsed: num(w.adUsed, 0, 0),
    pity: num(w.pity, 0, 0),
    lastAt: num(w.lastAt, 0),
  };
}

function shopOf(raw: unknown, now: number): ShopState {
  const s = (raw ?? {}) as Partial<ShopState>;
  const day = str(s.day, dayKey(now));
  if (day !== dayKey(now)) return freshShop(now);
  const bought: Record<string, number> = {};
  if (s.bought && typeof s.bought === 'object') {
    for (const [k, v] of Object.entries(s.bought as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) bought[k] = Math.max(0, Math.round(v));
    }
  }
  return { day, bought, dealId: str(s.dealId) };
}

function ticketsOf(raw: unknown): LotteryTicket[] {
  const list: LotteryTicket[] = [];
  for (const item of arr<unknown>(raw)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const number = num(r.number, 0, 0, 99999);
    if (number < 11111) continue;
    list.push({
      number,
      at: num(r.at, Date.now()),
      verified: r.verified === true,
    });
  }
  return list.slice(-TICKETS_CAP);
}

function drawsOf(raw: unknown): LotteryDraw[] {
  const list: LotteryDraw[] = [];
  for (const item of arr<unknown>(raw)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    list.push({
      week: str(r.week),
      number: num(r.number, 0, 0, 99999),
      payout: num(r.payout, 0, 0),
      matched: num(r.matched, 0, 0, 5),
    });
  }
  return list.slice(-DRAWS_CAP);
}

function lotteryOf(raw: unknown, now: number): LotteryState {
  const l = (raw ?? {}) as Partial<LotteryState>;
  const week = str(l.week, weekKey(now));
  const fresh = week !== weekKey(now);
  return {
    week,
    adMarks: fresh ? 0 : num(l.adMarks, 0, 0, 3),
    tickets: fresh ? [] : ticketsOf(l.tickets),
    draws: drawsOf(l.draws),
    lastClaimAt: num(l.lastClaimAt, 0),
  };
}

function vipOf(raw: unknown, now: number): VipState {
  const v = (raw ?? {}) as Partial<VipState>;
  const until = num(v.until, 0);
  if (until <= now) return freshVip();
  return {
    tierId: str(v.tierId),
    until,
    purchasedAt: num(v.purchasedAt, 0),
  };
}

export function normalize(raw: unknown, now = Date.now()): SaveState {
  if (!raw || typeof raw !== 'object') return freshSave(now);
  const s = raw as Partial<SaveState>;
  if (s.v !== SAVE_VERSION) return freshSave(now);
  if (!s.player || !s.wallet || !Array.isArray(s.items)) return freshSave(now);

  return {
    v: SAVE_VERSION,
    player: playerOf(s.player, now),
    wallet: walletOf(s.wallet),
    ledger: ledgerOf(s.ledger),
    items: itemsOf(s.items),
    runs: runsOf(s.runs),
    prog: progOf(s.prog),
    campaign: campaignOf(s.campaign),
    stats: statsOf(s.stats),
    achieved: strList(s.achieved),
    wheel: wheelOf(s.wheel, now),
    shop: shopOf(s.shop, now),
    lottery: lotteryOf(s.lottery, now),
    vip: vipOf(s.vip, now),
    bossKills: num(s.bossKills, 0, 0),
    createdAt: num(s.createdAt, now),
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

export function wipeSave(): void {
  const store = ls();
  if (!store) return;
  try {
    store.removeItem(KEY);
    store.removeItem(TMP);
  } catch {
    /* канал недоступен */
  }
}

export function saveSize(): number {
  const store = ls();
  if (!store) return 0;
  try {
    return (store.getItem(KEY) ?? '').length;
  } catch {
    return 0;
  }
}
