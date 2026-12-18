export type ProvKind = 'mint' | 'sell' | 'buy' | 'seal' | 'grant' | 'archive';

export interface ProvEvent {
  at: number;
  kind: ProvKind;
  actor: string;
  bits: number;
  note: string;
}

export type ProvMap = Record<string, ProvEvent[]>;

const KEY = 'neudalen.prov.v1';
const CAP = 24;

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export function provKey(defId: string, serial: number): string {
  return `${defId}#${serial}`;
}

function sane(kind: unknown): kind is ProvKind {
  return (
    kind === 'mint' || kind === 'sell' || kind === 'buy' ||
    kind === 'seal' || kind === 'grant' || kind === 'archive'
  );
}

export function readProv(): ProvMap {
  const store = ls();
  if (!store) return {};
  try {
    const raw = store.getItem(KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== 'object') return {};
    const out: ProvMap = {};
    for (const [k, v] of Object.entries(p as Record<string, unknown>)) {
      if (!Array.isArray(v)) continue;
      const list: ProvEvent[] = [];
      for (const item of v) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        if (!sane(r.kind)) continue;
        list.push({
          at: typeof r.at === 'number' ? r.at : Date.now(),
          kind: r.kind,
          actor: typeof r.actor === 'string' ? r.actor : '—',
          bits: typeof r.bits === 'number' ? r.bits : 0,
          note: typeof r.note === 'string' ? r.note : '',
        });
      }
      if (list.length > 0) out[k] = list.slice(-CAP);
    }
    return out;
  } catch {
    return {};
  }
}

export function writeProv(map: ProvMap): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(map));
  } catch {
    /* канал переполнен */
  }
}

export function provEvents(defId: string, serial: number): ProvEvent[] {
  return (readProv()[provKey(defId, serial)] ?? []).slice().reverse();
}

export function addProv(defId: string, serial: number, ev: Omit<ProvEvent, 'at'>): void {
  const store = ls();
  if (!store) return;
  const all = readProv();
  const key = provKey(defId, serial);
  const list = all[key] ?? [];
  list.push({ ...ev, at: Date.now() });
  all[key] = list.slice(-CAP);
  writeProv(all);
}

export function provSummary(defId: string, serial: number): string {
  const list = provEvents(defId, serial);
  if (list.length === 0) return 'история не записана';
  const seals = list.filter((e) => e.kind === 'seal').length;
  const parts = [`записей ${list.length}`];
  if (seals > 0) parts.push(`печатей ${seals}`);
  parts.push(`последнее: ${labelOf(list[0]!.kind)}`);
  return parts.join(' · ');
}

export function labelOf(kind: ProvKind): string {
  if (kind === 'mint') return 'создан';
  if (kind === 'sell') return 'выставлен';
  if (kind === 'buy') return 'продан';
  if (kind === 'seal') return 'печать победителя';
  if (kind === 'grant') return 'выдан';
  return 'в архиве';
}

export function exportProv(): ProvMap {
  return readProv();
}

export function importProv(map: unknown): number {
  if (!map || typeof map !== 'object') return 0;
  const store = ls();
  if (!store) return 0;
  const clean: ProvMap = {};
  let count = 0;

  for (const [k, v] of Object.entries(map as Record<string, unknown>)) {
    if (!Array.isArray(v)) continue;
    const list: ProvEvent[] = [];
    for (const item of v) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      if (!sane(r.kind)) continue;
      list.push({
        at: typeof r.at === 'number' ? r.at : Date.now(),
        kind: r.kind,
        actor: typeof r.actor === 'string' ? r.actor : '—',
        bits: typeof r.bits === 'number' ? r.bits : 0,
        note: typeof r.note === 'string' ? r.note : '',
      });
      count += 1;
    }
    if (list.length > 0) clean[k] = list.slice(-CAP);
  }

  writeProv(clean);
  return count;
}

export function countProv(): number {
  const all = readProv();
  let n = 0;
  for (const [, v] of Object.entries(all)) n += v.length;
  return n;
}
