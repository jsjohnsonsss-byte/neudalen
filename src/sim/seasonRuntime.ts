import {
  SEASON_PACKS, seasonWindowAt, type SeasonPack, type SeasonWindow,
} from './seasonPacks';

export interface SeasonState {
  v: number;
  seasonId: string;
  startedAt: number;
  currency: number;
  claimed: string[];
}

export interface SeasonListRow {
  id: string;
  name: string;
  index: number;
  family: string;
  currencyName: string;
}

const KEY = 'neudalen.season.v1';
const DAY = 24 * 3600 * 1000;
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
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 7) % 7));
  d.setUTCHours(0, 0, 0, 0);
  return d.getTime() - SEASON_MS;
}

export function defaultSeasonState(): SeasonState {
  return {
    v: 1,
    seasonId: SEASON_PACKS[0]?.id ?? 's01',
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
      seasonId: typeof p.seasonId === 'string' ? p.seasonId : (SEASON_PACKS[0]?.id ?? 's01'),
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

export function saveSeasonState(s: SeasonState): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(s));
  } catch {
    /* канал недоступен */
  }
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

function windowFrom(startedAt: number, now: number): PackWindow {
  const packs = SEASON_PACKS;
  const elapsed = Math.max(0, now - startedAt);
  const slot = packs.length > 0 ? Math.floor(elapsed / CYCLE_MS) % packs.length : 0;
  const inside = elapsed % CYCLE_MS;
  const startOfSlot = now - inside;
  const pack = packs[slot] ?? packs[0]!;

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

export function currentPack(now = Date.now()): SeasonPack {
  const st = loadSeasonState();
  return windowFrom(st.startedAt, now).pack;
}

export function currentWindow(now = Date.now()): PackWindow {
  const st = loadSeasonState();
  return windowFrom(st.startedAt, now);
}

export function seasonName(now = Date.now()): string {
  const w = currentWindow(now);
  return w.isBreak ? 'Тишина' : w.pack.name;
}

export function seasonTagline(now = Date.now()): string {
  const w = currentWindow(now);
  return w.isBreak ? 'между сезонами: архив открыт, награды выданы' : w.pack.tagline;
}

export function seasonCurrency(): number {
  return loadSeasonState().currency;
}

export function seasonCurrencyName(now = Date.now()): string {
  return currentWindow(now).pack.currency.name;
}

export function addSeasonCurrency(amount: number): SeasonState {
  const st = loadSeasonState();
  const next: SeasonState = {
    ...st,
    currency: Math.max(0, st.currency + Math.round(amount)),
  };
  saveSeasonState(next);
  return next;
}

export function seasonDaysLeft(
  state: SeasonState = loadSeasonState(),
  now = Date.now()
): number {
  const w = windowFrom(state.startedAt, now);
  const target = w.isBreak ? w.breakUntil : w.endAt;
  return Math.max(0, Math.ceil((target - now) / DAY));
}

export function seasonHoursLeft(
  state: SeasonState = loadSeasonState(),
  now = Date.now()
): number {
  const w = windowFrom(state.startedAt, now);
  const target = w.isBreak ? w.breakUntil : w.endAt;
  return Math.max(0, Math.ceil((target - now) / 3600000));
}

export function seasonSlot(now = Date.now()): number {
  return currentWindow(now).slot;
}

export function nextPack(now = Date.now()): SeasonPack {
  const w = currentWindow(now);
  const idx = (w.slot + 1) % Math.max(1, SEASON_PACKS.length);
  return SEASON_PACKS[idx] ?? SEASON_PACKS[0]!;
}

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

export interface Modifier {
  stat: string;
  op: 'add' | 'mul';
  value: number;
  when: string;
}

export function seasonModifiers(now = Date.now()): Modifier[] {
  const w = currentWindow(now);
  if (w.isBreak) return [];
  return w.pack.modifiers;
}

export function seasonConditions(now = Date.now()): {
  durationMul: number;
  spawnMul: number;
  hpMul: number;
} {
  const w = currentWindow(now);
  if (w.isBreak) return { durationMul: 1, spawnMul: 1, hpMul: 1 };
  return { ...w.pack.conditions };
}

export function seasonRewards(now = Date.now()) {
  const w = currentWindow(now);
  return w.isBreak ? [] : w.pack.rewards;
}

export function claimSeasonReward(itemId: string): { ok: boolean; reason?: string } {
  const st = loadSeasonState();
  if (st.claimed.includes(itemId)) {
    return { ok: false, reason: 'уже получено' };
  }

  const w = windowFrom(st.startedAt, Date.now());
  if (w.isBreak) return { ok: false, reason: 'сейчас тишина между сезонами' };

  const reward = w.pack.rewards.find((r) => r.itemId === itemId);
  if (!reward) return { ok: false, reason: 'нет такой награды в сезоне' };
  if (st.currency < reward.bits) {
    return { ok: false, reason: `не хватает валюты: ${st.currency} из ${reward.bits}` };
  }

  const next: SeasonState = {
    ...st,
    currency: st.currency - reward.bits,
    claimed: [...st.claimed, itemId],
  };
  saveSeasonState(next);
  return { ok: true };
}

export function seasonSummary(now = Date.now()): string {
  const w = currentWindow(now);
  if (w.isBreak) {
    return `тишина · следующий сезон через ${Math.max(0, Math.ceil((w.nextAt - now) / DAY))} дн.`;
  }
  return `${w.pack.name} · ${w.pack.currency.name} ${loadSeasonState().currency} · осталось ${seasonDaysLeft(loadSeasonState(), now)} дн.`;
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
  if (SEASON_LIST.length !== 30) errs.push(`строк в списке сезонов: ${SEASON_LIST.length} из 30`);

  const st = loadSeasonState();
  if (st.currency < 0) errs.push('валюта сезона отрицательная');
  if (!Number.isFinite(st.startedAt)) errs.push('дата старта сезона битая');

  const w = seasonWindowAt(st.startedAt);
  if (!w.pack.id) errs.push('текущий пак сезона без id');

  for (const row of SEASON_LIST) {
    if (!row.name || row.name.length < 3) errs.push(`сезон ${row.id}: пустое имя`);
    if (!row.currencyName || row.currencyName.length < 3) {
      errs.push(`сезон ${row.id}: пустое имя валюты`);
    }
  }

  return errs;
}
