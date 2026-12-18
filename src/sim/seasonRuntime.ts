import {
  SEASON_PACKS, seasonWindowAt, type SeasonPack, type SeasonReward, type SeasonWindow,
} from './seasonPacks';

export interface SeasonState {
  v: number;
  seasonId: string;
  startedAt: number;
  currency: number;
  claimed: string[];
}

export interface SeasonCurrency {
  id: string;
  name: string;
  icon: string;
  toBits: number;
}

export interface ActiveSeason {
  id: string;
  index: number;
  name: string;
  tagline: string;
  startedAt: number;
  endsAt: number;
  breakUntil: number;
  isBreak: boolean;
  slot: number;
  currency: SeasonCurrency;
  conditions: { durationMul: number; spawnMul: number; hpMul: number };
  modifiers: { stat: string; op: 'add' | 'mul'; value: number; when: string }[];
  reskin: { family: string; namePrefix: string; palette: string; spawnFx: string };
}

export interface SeasonProgress {
  currency: number;
  index: number;
  total: number;
  daysLeft: number;
  nextId: string | null;
  nextCost: number;
  pct: number;
  claimed: string[];
}

export interface SeasonListRow {
  id: string;
  name: string;
  index: number;
  family: string;
  currencyName: string;
}

export interface PackWindow {
  pack: SeasonPack;
  slot: number;
  elapsed: number;
  inside: number;
  isBreak: boolean;
  endAt: number;
  breakUntil: number;
  nextAt: number;
}

const KEY = 'neudalen.season.v1';
const DAY = 24 * 3600 * 1000;
const HOUR = 3600 * 1000;
const WEEK = 7 * DAY;
const SEASON_MS = 8 * WEEK;
const CYCLE_MS = 9 * WEEK;

export const SEASON_LIST: SeasonListRow[] = SEASON_PACKS.map((p) => ({
  id: p.id,
  name: p.name,
  index: p.index,
  family: p.reskin.family,
  currencyName: p.currency.name,
}));

const PALETTE_HEX: Record<string, string> = {
  void: '#8A7BFF',
  phosphor: '#46F090',
  signal: '#6C8CFF',
  ice: '#4FC3F7',
  volt: '#FFE066',
  bio: '#7BD66A',
  rust: '#FF9F3D',
  ash: '#9AA7B8',
  fire: '#FF3D5E',
  kinetic: '#E8C46A',
};

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

function firstStart(): number {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d.getTime() - SEASON_MS;
}

const FALLBACK_PACK: SeasonPack = SEASON_PACKS[0] ?? {
  id: 's01',
  index: 1,
  name: 'Тишина',
  tagline: '',
  weeks: 8,
  currency: { id: 'cur', name: 'Валюта', icon: '▤', toBits: 100, purchasable: false },
  reskin: { family: 'malware', namePrefix: '', palette: 'ash', spawnFx: 'fade', codexSkin: 'skin_ash' },
  modifiers: [],
  conditions: { durationMul: 1, spawnMul: 1, hpMul: 1 },
  rewards: [],
  artifacts: [],
  backgrounds: [],
};

export function defaultSeasonState(): SeasonState {
  return {
    v: 1,
    seasonId: FALLBACK_PACK.id,
    startedAt: firstStart(),
    currency: 0,
    claimed: [],
  };
}

export function loadSeasonState(): SeasonState {
  const store = ls();
  if (!store) return defaultSeasonState();
  try {
    const raw = store.getItem(KEY);
    if (!raw) return defaultSeasonState();
    const p = JSON.parse(raw) as Partial<SeasonState>;
    return {
      v: 1,
      seasonId: typeof p.seasonId === 'string' ? p.seasonId : FALLBACK_PACK.id,
      startedAt:
        typeof p.startedAt === 'number' && Number.isFinite(p.startedAt)
          ? p.startedAt
          : firstStart(),
      currency:
        typeof p.currency === 'number' && Number.isFinite(p.currency)
          ? Math.max(0, Math.round(p.currency))
          : 0,
      claimed: Array.isArray(p.claimed) ? p.claimed.filter((x) => typeof x === 'string') : [],
    };
  } catch {
    return defaultSeasonState();
  }
}

function windowFrom(startedAt: number, now: number): PackWindow {
  const packs = SEASON_PACKS;
  const elapsed = Math.max(0, now - startedAt);
  const slot = packs.length > 0 ? Math.floor(elapsed / CYCLE_MS) % packs.length : 0;
  const inside = elapsed % CYCLE_MS;
  const startOfSlot = now - inside;
  const pack = packs[slot] ?? FALLBACK_PACK;

  return {
    pack,
    slot,
    elapsed,
    inside,
    isBreak: inside >= SEASON_MS,
    endAt: startOfSlot + SEASON_MS,
    breakUntil: startOfSlot + CYCLE_MS,
    nextAt: startOfSlot + CYCLE_MS,
  };
}

export function currentWindow(now = Date.now()): PackWindow {
  return windowFrom(loadSeasonState().startedAt, now);
}

export function currentPack(now = Date.now()): SeasonPack {
  return currentWindow(now).pack;
}

function buildActive(now: number): ActiveSeason {
  const st = loadSeasonState();
  const w = windowFrom(st.startedAt, now);
  const p = w.pack;

  return {
    id: p.id,
    index: p.index,
    name: w.isBreak ? 'Тишина' : p.name,
    tagline: w.isBreak ? 'между сезонами: архив открыт, награды выданы' : p.tagline,
    startedAt: now - w.inside,
    endsAt: w.endAt,
    breakUntil: w.breakUntil,
    isBreak: w.isBreak,
    slot: w.slot,
    currency: { ...p.currency },
    conditions: { ...p.conditions },
    modifiers: w.isBreak ? [] : p.modifiers.map((m) => ({ ...m })),
    reskin: { ...p.reskin },
  };
}

export const ACTIVE_SEASON: ActiveSeason = buildActive(Date.now());

export function refreshActiveSeason(now = Date.now()): ActiveSeason {
  Object.assign(ACTIVE_SEASON, buildActive(now));
  return ACTIVE_SEASON;
}

export function saveSeasonState(s: SeasonState): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(s));
  } catch {
    /* канал недоступен */
  }
  refreshActiveSeason();
}

export function seasonName(now = Date.now()): string {
  return buildActive(now).name;
}

export function seasonTagline(now = Date.now()): string {
  return buildActive(now).tagline;
}

export function seasonCurrency(): number {
  return loadSeasonState().currency;
}

export function seasonCurrencyName(now = Date.now()): string {
  return buildActive(now).currency.name;
}

export function seasonCurrencyIcon(now = Date.now()): string {
  return buildActive(now).currency.icon;
}

export function seasonDaysLeft(state: SeasonState = loadSeasonState(), now = Date.now()): number {
  const w = windowFrom(state.startedAt, now);
  const target = w.isBreak ? w.breakUntil : w.endAt;
  return Math.max(0, Math.ceil((target - now) / DAY));
}

export function seasonHoursLeft(state: SeasonState = loadSeasonState(), now = Date.now()): number {
  const w = windowFrom(state.startedAt, now);
  const target = w.isBreak ? w.breakUntil : w.endAt;
  return Math.max(0, Math.ceil((target - now) / HOUR));
}

export function seasonSlot(now = Date.now()): number {
  return currentWindow(now).slot;
}

export function nextPack(now = Date.now()): SeasonPack {
  const w = currentWindow(now);
  const idx = (w.slot + 1) % Math.max(1, SEASON_PACKS.length);
  return SEASON_PACKS[idx] ?? FALLBACK_PACK;
}

export function addSeasonCurrency(amount: number): SeasonState {
  const st = loadSeasonState();
  const next: SeasonState = { ...st, currency: Math.max(0, st.currency + Math.round(amount)) };
  saveSeasonState(next);
  return next;
}

export function earnSeason(runs: number, bossKills: number): number {
  const perRun = 2;
  const perBoss = 25;
  const gain = Math.max(0, Math.round(runs * perRun + bossKills * perBoss));
  if (gain <= 0) return 0;
  const w = currentWindow();
  if (w.isBreak) return 0;
  addSeasonCurrency(gain);
  return gain;
}

export function spendSeason(amount: number): boolean {
  const cost = Math.max(0, Math.round(amount));
  const st = loadSeasonState();
  if (cost > st.currency) return false;
  saveSeasonState({ ...st, currency: st.currency - cost });
  return true;
}

export function convertSeasonRest(): number {
  const st = loadSeasonState();
  if (st.currency <= 0) return 0;
  const pack = currentWindow().pack;
  const rate = pack.currency.toBits > 0 ? pack.currency.toBits : 100;
  const bits = Math.floor(st.currency / rate) * 10;
  saveSeasonState({ ...st, currency: 0 });
  return bits;
}

export function isSeasonClaimed(id: string): boolean {
  return loadSeasonState().claimed.includes(id);
}

export function markSeasonClaimed(id: string): boolean {
  const st = loadSeasonState();
  if (st.claimed.includes(id)) return false;
  saveSeasonState({ ...st, claimed: [...st.claimed, id] });
  return true;
}

export function seasonRewards(now = Date.now()): SeasonReward[] {
  const w = currentWindow(now);
  return w.isBreak ? [] : w.pack.rewards.map((r) => ({ ...r }));
}

export function claimSeasonReward(itemId: string): { ok: boolean; reason?: string; reward?: SeasonReward } {
  const st = loadSeasonState();
  if (st.claimed.includes(itemId)) return { ok: false, reason: 'уже получено' };

  const w = currentWindow();
  if (w.isBreak) return { ok: false, reason: 'сейчас тишина между сезонами' };

  const reward = w.pack.rewards.find((r) => r.itemId === itemId);
  if (!reward) return { ok: false, reason: 'нет такой награды в сезоне' };
  if (st.currency < reward.bits) {
    return { ok: false, reason: `не хватает: ${st.currency} из ${reward.bits}` };
  }

  saveSeasonState({
    ...st,
    currency: st.currency - reward.bits,
    claimed: [...st.claimed, itemId],
  });
  return { ok: true, reward: { ...reward } };
}

export function seasonProgress(now = Date.now()): SeasonProgress {
  const st = loadSeasonState();
  const w = currentWindow(now);
  const rewards = w.isBreak ? [] : w.pack.rewards;
  const next = rewards.find((r) => !st.claimed.includes(r.itemId)) ?? null;
  const cost = next ? next.bits : 0;

  return {
    currency: st.currency,
    index: w.slot + 1,
    total: Math.max(1, SEASON_PACKS.length),
    daysLeft: seasonDaysLeft(st, now),
    nextId: next ? next.itemId : null,
    nextCost: cost,
    pct: cost > 0 ? Math.min(100, Math.round((st.currency / cost) * 100)) : 100,
    claimed: [...st.claimed],
  };
}

export function reskinColor(family: string, now = Date.now()): string | null {
  const w = currentWindow(now);
  if (w.isBreak) return null;
  if (w.pack.reskin.family !== family) return null;
  return PALETTE_HEX[w.pack.reskin.palette] ?? null;
}

export function reskinPrefix(family: string, now = Date.now()): string | null {
  const w = currentWindow(now);
  if (w.isBreak) return null;
  if (w.pack.reskin.family !== family) return null;
  return w.pack.reskin.namePrefix;
}

export function reskinFamilies(now = Date.now()): Record<string, { color: string; prefix: string }> {
  const w = currentWindow(now);
  if (w.isBreak) return {};
  const color = PALETTE_HEX[w.pack.reskin.palette] ?? '#9AA7B8';
  return { [w.pack.reskin.family]: { color, prefix: w.pack.reskin.namePrefix } };
}

export function seasonModifiers(now = Date.now()): { stat: string; op: 'add' | 'mul'; value: number; when: string }[] {
  const w = currentWindow(now);
  return w.isBreak ? [] : w.pack.modifiers.map((m) => ({ ...m }));
}

export function seasonConditions(now = Date.now()): { durationMul: number; spawnMul: number; hpMul: number } {
  const w = currentWindow(now);
  return w.isBreak ? { durationMul: 1, spawnMul: 1, hpMul: 1 } : { ...w.pack.conditions };
}

export function seasonSummary(now = Date.now()): string {
  const a = buildActive(now);
  if (a.isBreak) {
    const days = Math.max(0, Math.ceil((a.breakUntil - now) / DAY));
    return `тишина · следующий сезон через ${days} дн.`;
  }
  const st = loadSeasonState();
  return `${a.name} · ${a.currency.name} ${st.currency} · осталось ${seasonDaysLeft(st, now)} дн.`;
}

export function seasonWindowInfo(startedAt: number, now = Date.now()): SeasonWindow {
  const base = windowFrom(startedAt, now);
  return {
    pack: base.pack,
    startAt: now - base.inside,
    endAt: base.endAt,
    breakUntil: base.breakUntil,
    isBreak: base.isBreak,
  };
}

export function validateSeasonRuntime(): string[] {
  const errs: string[] = [];
  if (SEASON_PACKS.length !== 30) errs.push(`сезонов в рантайме: ${SEASON_PACKS.length} из 30`);
  if (SEASON_LIST.length !== 30) errs.push(`строк в списке: ${SEASON_LIST.length} из 30`);

  const st = loadSeasonState();
  if (st.currency < 0) errs.push('валюта сезона отрицательная');
  if (!Number.isFinite(st.startedAt)) errs.push('дата старта сезона битая');

  const w = seasonWindowAt(st.startedAt);
  if (!w.pack.id) errs.push('текущий пак без id');

  for (const row of SEASON_LIST) {
    if (row.name.length < 3) errs.push(`сезон ${row.id}: пустое имя`);
    if (row.currencyName.length < 3) errs.push(`сезон ${row.id}: пустое имя валюты`);
  }

  return errs;
}
