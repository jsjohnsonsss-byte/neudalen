export type EventName =
  | 'app_open' | 'run_start' | 'run_end' | 'draft_offer' | 'card_pick'
  | 'boss_kill' | 'death_cause' | 'artifact_drop' | 'tree_buy' | 'wheel_spin'
  | 'lottery_ticket' | 'offer_create' | 'offer_accept' | 'mail_claim'
  | 'purchase' | 'ad_reward' | 'auction_bid' | 'season_claim';

export interface EventRow {
  name: EventName;
  at: number;
  props: Record<string, string | number | boolean>;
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

let buffer: EventRow[] = [];

function load(): EventRow[] {
  const store = ls();
  if (!store) return [];
  try {
    const raw = store.getItem(KEY);
    if (!raw) return [];
    return JSON.parse(raw) as EventRow[];
  } catch {
    return [];
  }
}

export function initAnalytics(): void {
  buffer = load();
}

export function track(name: EventName, props: Record<string, string | number | boolean> = {}): void {
  buffer.push({ name, at: Date.now(), props });
  if (buffer.length > CAP) buffer = buffer.slice(-CAP);
  try {
    ls()?.setItem(KEY, JSON.stringify(buffer));
  } catch {
    /* канал недоступен */
  }
}

export function rows(): EventRow[] {
  return buffer.slice();
}

export interface Summary {
  total: number;
  d1Proxy: number;
  avgRunSec: number;
  runsPerDay: number;
  deathCauses: Record<string, number>;
  modes: Record<string, number>;
}

export function summary(): Summary {
  const runs = buffer.filter((e) => e.name === 'run_end');
  const days = new Set(runs.map((e) => new Date(e.at).toISOString().slice(0, 10)));
  const secs = runs.map((e) => Number(e.props.seconds ?? 0)).filter((n) => n > 0);

  const deathCauses: Record<string, number> = {};
  for (const e of runs) {
    if (e.props.status === 'dead') {
      const c = String(e.props.cause ?? 'unknown');
      deathCauses[c] = (deathCauses[c] ?? 0) + 1;
    }
  }

  const modes: Record<string, number> = {};
  for (const e of runs) {
    const m = String(e.props.mode ?? 'unknown');
    modes[m] = (modes[m] ?? 0) + 1;
  }

  return {
    total: buffer.length,
    d1Proxy: days.size >= 2 ? 1 : 0,
    avgRunSec: secs.length ? Math.round(secs.reduce((a, b) => a + b, 0) / secs.length) : 0,
    runsPerDay: days.size ? Math.round((runs.length / days.size) * 10) / 10 : 0,
    deathCauses,
    modes,
  };
}

export function exportJson(): string {
  return JSON.stringify({ at: Date.now(), events: buffer }, null, 2);
}

export function clear(): void {
  buffer = [];
  try {
    ls()?.removeItem(KEY);
  } catch {
    /* канал недоступен */
  }
}
