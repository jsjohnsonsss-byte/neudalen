export type EventName =
  | 'app_open' | 'run_start' | 'run_end' | 'draft_pick'
  | 'tree_buy' | 'wheel_spin' | 'season_claim' | 'auction_bid'
  | 'live_start' | 'backup_export' | 'backup_import' | 'admin_open';

export interface EventRow {
  at: number;
  name: EventName;
  value: number;
  note: string;
}

export interface SummaryRow {
  name: EventName;
  total: number;
  value: number;
}

export interface CauseRow {
  name: string;
  count: number;
  share: number;
}

export interface ModeRow {
  id: string;
  count: number;
  avgScore: number;
  avgSec: number;
}

export interface Aggregate {
  total: number;
  days: number;
  avgRunSec: number;
  runsPerDay: number;
  d1Proxy: number;
  deathCauses: CauseRow[];
  modes: ModeRow[];
  since: number;
  lastAt: number;
}

const KEY = 'neudalen.analytics.v1';
const CAP = 500;
const DAY = 24 * 3600 * 1000;

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

const NAMES: EventName[] = [
  'app_open', 'run_start', 'run_end', 'draft_pick',
  'tree_buy', 'wheel_spin', 'season_claim', 'auction_bid',
  'live_start', 'backup_export', 'backup_import', 'admin_open',
];

function sane(x: unknown): x is EventName {
  return typeof x === 'string' && (NAMES as string[]).includes(x);
}

function read(): EventRow[] {
  const store = ls();
  if (!store) return [];
  try {
    const raw = store.getItem(KEY);
    if (!raw) return [];
    const p = JSON.parse(raw) as unknown;
    if (!Array.isArray(p)) return [];
    const out: EventRow[] = [];
    for (const item of p) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      if (!sane(r.name)) continue;
      out.push({
        at: typeof r.at === 'number' && Number.isFinite(r.at) ? r.at : Date.now(),
        name: r.name,
        value: typeof r.value === 'number' && Number.isFinite(r.value) ? r.value : 0,
        note: typeof r.note === 'string' ? r.note : '',
      });
    }
    return out;
  } catch {
    return [];
  }
}

function write(list: EventRow[]): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(list.slice(-CAP)));
  } catch {
    /* канал недоступен */
  }
}

let started = false;

export function initAnalytics(): void {
  if (started) return;
  started = true;
  if (read().length === 0) write([]);
}

export function track(name: EventName, value = 0, note = ''): void {
  const list = read();
  list.push({ at: Date.now(), name, value, note });
  write(list);
}

/** сырые события, новые сверху */
export function rows(): EventRow[] {
  return read().slice().reverse();
}

/** то же, что rows(), но имя привычнее в старом коде */
export function events(): EventRow[] {
  return rows();
}

export function clear(): void {
  write([]);
}

export function clearAnalytics(): void {
  clear();
}

export function exportJson(): string {
  const payload = {
    exportedAt: Date.now(),
    total: read().length,
    events: read(),
    aggregate: aggregate(),
  };
  return JSON.stringify(payload, null, 2);
}

export function countBy(name: EventName): number {
  return read().filter((e) => e.name === name).length;
}

export function lastAt(name: EventName): number {
  const list = read();
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i]!.name === name) return list[i]!.at;
  }
  return 0;
}

export function summary(): SummaryRow[] {
  const map = new Map<EventName, { total: number; value: number }>();
  for (const e of read()) {
    const cur = map.get(e.name) ?? { total: 0, value: 0 };
    cur.total += 1;
    cur.value += e.value;
    map.set(e.name, cur);
  }
  return Array.from(map.entries())
    .map(([name, v]) => ({ name, total: v.total, value: v.value }))
    .sort((a, b) => b.total - a.total);
}

function dayKey(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function dayIndex(at: number): number {
  return Math.floor(at / DAY);
}

function parseMode(note: string): string {
  const i = note.indexOf(':');
  return i > 0 ? note.slice(0, i) : note || 'unknown';
}

export function aggregate(): Aggregate {
  const list = read();

  if (list.length === 0) {
    return {
      total: 0,
      days: 0,
      avgRunSec: 0,
      runsPerDay: 0,
      d1Proxy: 0,
      deathCauses: [],
      modes: [],
      since: 0,
      lastAt: 0,
    };
  }

  const ends = list.filter((e) => e.name === 'run_end');
  const totalSec = ends.reduce((s, e) => s + e.value, 0);
  const avgRunSec = ends.length > 0 ? Math.round(totalSec / ends.length) : 0;

  const daySet = new Set<number>();
  for (const e of list) daySet.add(dayIndex(e.at));
  const days = daySet.size;

  const daysSorted = Array.from(daySet).sort((a, b) => a - b);
  let chains = 0;
  for (let i = 0; i < daysSorted.length - 1; i++) {
    if (daysSorted[i + 1]! - daysSorted[i]! === 1) chains += 1;
  }
  const pairs = Math.max(1, daysSorted.length - 1);
  const d1Proxy = daysSorted.length <= 1 ? 0 : Number((chains / pairs).toFixed(2));

  const runsPerDay = days > 0 ? Number((ends.length / days).toFixed(2)) : 0;

  const causeMap = new Map<string, number>();
  for (const e of ends) {
    const cause = e.note.includes(':') ? (e.note.split(':')[1] ?? 'unknown') : 'unknown';
    causeMap.set(cause, (causeMap.get(cause) ?? 0) + 1);
  }
  const causeTotal = ends.length || 1;
  const deathCauses: CauseRow[] = Array.from(causeMap.entries())
    .map(([name, count]) => ({ name, count, share: Number((count / causeTotal).toFixed(2)) }))
    .sort((a, b) => b.count - a.count);

  const modeMap = new Map<string, { count: number; score: number; sec: number }>();
  for (const e of ends) {
    const id = parseMode(e.note);
    const cur = modeMap.get(id) ?? { count: 0, score: 0, sec: 0 };
    cur.count += 1;
    cur.score += e.value;
    cur.sec += 0;
    modeMap.set(id, cur);
  }
  for (const e of list.filter((x) => x.name === 'run_start')) {
    const id = e.note || 'unknown';
    const cur = modeMap.get(id) ?? { count: 0, score: 0, sec: 0 };
    if (cur.count === 0) modeMap.set(id, cur);
  }
  const modes: ModeRow[] = Array.from(modeMap.entries())
    .map(([id, v]) => ({
      id,
      count: v.count,
      avgScore: v.count > 0 ? Math.round(v.score / v.count) : 0,
      avgSec: v.count > 0 ? Math.round(v.sec / v.count) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const since = list[0]!.at;
  const last = list[list.length - 1]!.at;

  return {
    total: list.length,
    days,
    avgRunSec,
    runsPerDay,
    d1Proxy,
    deathCauses,
    modes,
    since,
    lastAt: last,
  };
}

export function activeDays(): { day: string; count: number }[] {
  const map = new Map<string, number>();
  for (const e of read()) {
    const k = dayKey(e.at);
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .map(([day, count]) => ({ day, count }))
    .sort((a, b) => (a.day < b.day ? 1 : -1));
}
