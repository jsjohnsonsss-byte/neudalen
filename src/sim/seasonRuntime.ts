import indexJson from '../content/seasons/index.json';
import s01 from '../content/seasons/s01_rust_tide/season.json';
import s02 from '../content/seasons/s02_silent_signal/season.json';
import s03 from '../content/seasons/s03_null_quiet/season.json';
import { PALETTES } from './content';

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
  modifiers: { stat: string; op: string; value: number; whenTag?: string; whenFamily?: string }[];
  conditions: Record<string, { durationSec?: number; spawnMul?: number; arenaShrink?: number }>;
  rewards: SeasonRewardRow[];
  strings: string;
  backgrounds: string[];
}

export interface SeasonState {
  v: number;
  seasonId: string;
  startedAt: number;
  currency: number;
  claimed: string[];
}

interface SeasonIndex {
  active: string;
  list: { id: string; name: string; file: string; index: number }[];
}

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const KEY = 'neudalen.season.v1';

const DEFS: Record<string, SeasonDef> = {
  s01: s01 as unknown as SeasonDef,
  s02: s02 as unknown as SeasonDef,
  s03: s03 as unknown as SeasonDef,
};

const INDEX = indexJson as unknown as SeasonIndex;

export const SEASON_LIST = INDEX.list;
export const ACTIVE_SEASON: SeasonDef | null = DEFS[INDEX.active] ?? DEFS.s01 ?? null;

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

function fresh(seasonId: string, now = Date.now()): SeasonState {
  return { v: 1, seasonId, startedAt: now, currency: 0, claimed: [] };
}

export function loadSeasonState(now = Date.now()): SeasonState {
  const id = ACTIVE_SEASON?.id ?? '';
  if (!id) return fresh('', now);

  const store = ls();
  if (!store) return fresh(id, now);

  try {
    const raw = store.getItem(KEY);
    if (!raw) return fresh(id, now);
    const parsed = JSON.parse(raw) as Partial<SeasonState>;
    if (!parsed || parsed.v !== 1) return fresh(id, now);
    if (parsed.seasonId !== id) return fresh(id, now);
    return {
      v: 1,
      seasonId: id,
      startedAt: typeof parsed.startedAt === 'number' ? parsed.startedAt : now,
      currency: Math.max(0, Number(parsed.currency) || 0),
      claimed: Array.isArray(parsed.claimed) ? parsed.claimed.filter((x) => typeof x === 'string') : [],
    };
  } catch {
    return fresh(id, now);
  }
}

export function saveSeasonState(s: SeasonState): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(s));
  } catch {
    /* канал недоступен */
  }
}

export function seasonEndAt(s: SeasonState, def: SeasonDef | null = ACTIVE_SEASON): number {
  if (!def) return 0;
  return s.startedAt + def.durationDays * 24 * 3600 * 1000;
}

export function seasonDaysLeft(s: SeasonState, now = Date.now()): number {
  const end = seasonEndAt(s);
  if (end <= 0) return 0;
  return Math.max(0, Math.ceil((end - now) / (24 * 3600 * 1000)));
}

export function seasonProgress(s: SeasonState, now = Date.now()): number {
  const end = seasonEndAt(s);
  if (end <= 0) return 0;
  const span = end - s.startedAt;
  if (span <= 0) return 1;
  return Math.max(0, Math.min(1, (now - s.startedAt) / span));
}

export function earnSeason(runs: number, bosses: number): number {
  const def = ACTIVE_SEASON;
  if (!def) return 0;
  const gain =
    Math.max(0, Math.round(runs)) * def.seasonCurrency.earnPerRun +
    Math.max(0, Math.round(bosses)) * def.seasonCurrency.earnPerBoss;
  if (gain <= 0) return 0;

  const s = loadSeasonState();
  saveSeasonState({ ...s, currency: s.currency + gain });
  return gain;
}

export function seasonCurrency(): number {
  return loadSeasonState().currency;
}

export function isSeasonClaimed(itemId: string): boolean {
  return loadSeasonState().claimed.includes(itemId);
}

export function spendSeason(cost: number): boolean {
  const s = loadSeasonState();
  const need = Math.max(0, Math.round(cost));
  if (s.currency < need) return false;
  saveSeasonState({ ...s, currency: s.currency - need, claimed: s.claimed });
  return true;
}

export function markSeasonClaimed(itemId: string): void {
  const s = loadSeasonState();
  if (s.claimed.includes(itemId)) return;
  saveSeasonState({ ...s, claimed: [...s.claimed, itemId] });
}

export function convertSeasonRest(): number {
  const def = ACTIVE_SEASON;
  if (!def) return 0;
  const s = loadSeasonState();
  const bits = Math.floor(s.currency * def.seasonCurrency.convertAtEnd);
  if (bits <= 0) return 0;
  saveSeasonState({ ...s, currency: 0 });
  return bits;
}

export function reskinFamilies(): string[] {
  return ACTIVE_SEASON?.reskin.families ?? [];
}

export function reskinActive(family: string): boolean {
  const fams = reskinFamilies();
  return fams.length > 0 && fams.includes(family);
}

export function reskinColor(family: string): string | null {
  const def = ACTIVE_SEASON;
  if (!def) return null;
  if (!def.reskin.families.includes(family)) return null;

  const pal = PALETTES.find((p) => p.id === def.reskin.paletteId);
  return pal ? pal.main : null;
}

export function reskinName(family: string, base: string): string {
  const def = ACTIVE_SEASON;
  if (!def) return base;
  if (!def.reskin.families.includes(family)) return base;
  return `${def.reskin.namePrefix}${base}`;
}

export function seasonName(): string {
  return ACTIVE_SEASON?.name ?? 'сезон не назначен';
}

export function seasonCurrencyName(): string {
  return ACTIVE_SEASON?.seasonCurrency.name ?? '—';
}

export function seasonReskinLabel(): string {
  const def = ACTIVE_SEASON;
  if (!def) return '—';
  return def.reskin.families.join(', ');
}
