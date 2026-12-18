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

const KEY = 'neudalen.analytics.v1';
const CAP = 400;

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

function read(): EventRow[] {
  try {
    const raw = ls()?.getItem(KEY);
    if (!raw) return [];
    const p = JSON.parse(raw) as unknown;
    if (!Array.isArray(p)) return [];
    const out: EventRow[] = [];
    for (const item of p) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      if (typeof r.name !== 'string') continue;
      out.push({
        at: typeof r.at === 'number' ? r.at : Date.now(),
        name: r.name as EventName,
        value: typeof r.value === 'number' ? r.value : 0,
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
  const list = read();
  if (list.length === 0) write([]);
}

export function track(name: EventName, value = 0, note = ''): void {
  const list = read();
  list.push({ at: Date.now(), name, value, note });
  write(list);
}

export function events(): EventRow[] {
  return read().slice().reverse();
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

export function summary(): { name: EventName; total: number; value: number }[] {
  const map = new Map<EventName, { total: number; value: number }>();
  for (const e of read()) {
    const cur = map.get(e.name) ?? { total: 0, value: 0 };
    cur.total += 1;
    cur.value += e.value;
    map.set(e.name, cur);
  }
  return Array.from(map.entries()).map(([name, v]) => ({ name, ...v }));
}

export function clearAnalytics(): void {
  write([]);
}
