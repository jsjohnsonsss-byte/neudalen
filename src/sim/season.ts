export interface SeasonCurrencyDef {
  id: string;
  name: string;
  earnPerRun: number;
  earnPerBoss: number;
  convertAtEnd: number;
  purchasable: boolean;
}

export interface SeasonReskin {
  families: string[];
  paletteId: string;
  namePrefix: string;
  spawnFx: string;
}

export interface SeasonModifier {
  stat: string;
  op: 'add' | 'mul' | 'set';
  value: number;
  whenTag?: string;
  whenFamily?: string;
}

export interface SeasonRewardRow {
  tier: string;
  item: string;
  cost: number;
}

export interface SeasonDef {
  id: string;
  name: string;
  index: number;
  durationDays: number;
  seasonCurrency: SeasonCurrencyDef;
  reskin: SeasonReskin;
  modifiers: SeasonModifier[];
  conditions: Record<string, { durationSec?: number; spawnMul?: number; arenaShrink?: number }>;
  rewards: SeasonRewardRow[];
  strings: string;
  backgrounds: string[];
}

export interface SeasonState {
  v: number;
  seasonId: string | null;
  startedAt: number;
  currency: number;
  claimed: string[];
  archived: string[];
}

const KEY = 'neudalen.season.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export function freshSeason(seasonId: string | null, now = Date.now()): SeasonState {
  return { v: 1, seasonId, startedAt: now, currency: 0, claimed: [], archived: [] };
}

export function normalizeSeason(raw: unknown): SeasonState | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<SeasonState>;
  if (s.v !== 1) return null;
  return {
    v: 1,
    seasonId: s.seasonId ?? null,
    startedAt: s.startedAt ?? Date.now(),
    currency: Math.max(0, s.currency ?? 0),
    claimed: s.claimed ?? [],
    archived: s.archived ?? [],
  };
}

export function loadSeason(seasonId: string | null): SeasonState {
  const store = ls();
  if (!store) return freshSeason(seasonId);
  try {
    const raw = store.getItem(KEY);
    if (!raw) return freshSeason(seasonId);
    const parsed = normalizeSeason(JSON.parse(raw) as unknown);
    if (!parsed) return freshSeason(seasonId);
    if (seasonId && parsed.seasonId !== seasonId) return freshSeason(seasonId);
    return parsed;
  } catch {
    return freshSeason(seasonId);
  }
}

export function saveSeason(s: SeasonState): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(s));
  } catch {
    /* канал недоступен */
  }
}

export function endAt(def: SeasonDef, state: SeasonState): number {
  return state.startedAt + def.durationDays * 24 * 3600 * 1000;
}

export function daysLeft(def: SeasonDef, state: SeasonState, now = Date.now()): number {
  return Math.max(0, Math.ceil((endAt(def, state) - now) / (24 * 3600 * 1000)));
}

export function expired(def: SeasonDef, state: SeasonState, now = Date.now()): boolean {
  return now >= endAt(def, state);
}

export function earn(def: SeasonDef, state: SeasonState, runs: number, bosses: number): SeasonState {
  const gain = runs * def.seasonCurrency.earnPerRun + bosses * def.seasonCurrency.earnPerBoss;
  return { ...state, currency: state.currency + gain };
}

export function canClaim(def: SeasonDef, state: SeasonState, itemId: string): boolean {
  const row = def.rewards.find((r) => r.item === itemId);
  if (!row) return false;
  if (state.claimed.includes(itemId)) return false;
  return state.currency >= row.cost;
}

export function claim(def: SeasonDef, state: SeasonState, itemId: string): SeasonState | null {
  if (!canClaim(def, state, itemId)) return null;
  const row = def.rewards.find((r) => r.item === itemId)!;
  return {
    ...state,
    currency: state.currency - row.cost,
    claimed: [...state.claimed, itemId],
  };
}

export function convertLeft(def: SeasonDef, state: SeasonState): number {
  return Math.floor(state.currency * def.seasonCurrency.convertAtEnd);
}

export function closeSeason(def: SeasonDef, state: SeasonState): { state: SeasonState; bits: number } {
  const bits = convertLeft(def, state);
  return {
    state: { ...state, currency: 0, archived: [...state.archived, def.id] },
    bits,
  };
}

export function seasonSpawnMul(def: SeasonDef | null, modeId: string): number {
  if (!def) return 1;
  const c = def.conditions[modeId];
  return c?.spawnMul ?? 1;
}

export function seasonDuration(def: SeasonDef | null, modeId: string, base: number): number {
  if (!def) return base;
  const c = def.conditions[modeId];
  return c?.durationSec ? Math.round(base * (c.durationSec / Math.max(1, base)) * 0 + c.durationSec) : base;
}

export function reskinFamily(def: SeasonDef | null, family: string): boolean {
  if (!def) return false;
  return def.reskin.families.includes(family);
}

export function reskinName(def: SeasonDef | null, family: string, base: string): string {
  if (!def || !reskinFamily(def, family)) return base;
  return `${def.reskin.namePrefix}${base}`;
}
