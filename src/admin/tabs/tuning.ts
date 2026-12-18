import { ARTIFACTS, BOSSES, MODES, SHOP, WHEEL } from '../../sim/content';
import { wheelEv } from '../../sim/wheel';
import { el, note, numInput, row } from '../fields';

export interface TuningDeps {
  rerender(): void;
}

const KEY = 'neudalen.tuning.v1';

export interface ShopPrice {
  bits: number;
  keys: number;
  limit: number;
}

export interface TuningState {
  shop: Record<string, ShopPrice>;
  wheel: Record<string, number>;
  spawn: Record<string, number>;
  drops: Record<string, number>;
}

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export function loadTuning(): TuningState {
  const base: TuningState = { shop: {}, wheel: {}, spawn: {}, drops: {} };
  const store = ls();
  if (!store) return base;
  try {
    const raw = store.getItem(KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<TuningState>;
    return {
      shop: p.shop ?? {},
      wheel: p.wheel ?? {},
      spawn: p.spawn ?? {},
      drops: p.drops ?? {},
    };
  } catch {
    return base;
  }
}

export function saveTuning(t: TuningState): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(t));
  } catch {
    /* канал недоступен */
  }
}

export function shopPriceOf(id: string): ShopPrice | null {
  const t = loadTuning().shop[id];
  if (t) return t;
  const e = SHOP.entries.find((x) => x.id === id);
  return e ? { bits: e.priceBits, keys: e.priceKeys, limit: e.limitPerDay } : null;
}

export function wheelWeightOf(id: string): number {
  const t = loadTuning().wheel[id];
  if (typeof t === 'number' && Number.isFinite(t)) return t;
  const slot = WHEEL.slots.find((s) => s.id === id);
  return slot ? slot.weight : 0;
}

export function spawnMulOf(modeId: string): number {
  const t = loadTuning().spawn[modeId];
  return typeof t === 'number' && Number.isFinite(t) ? Math.max(0.2, Math.min(3, t)) : 1;
}

export function dropMulOf(bossId: string): number {
  const t = loadTuning().drops[bossId];
  return typeof t === 'number' && Number.isFinite(t) ? Math.max(0, Math.min(3, t)) : 1;
}

export function tabTuning(deps: TuningDeps): HTMLElement {
  const wrap = el('div');
  let st = loadTuning();

  const commit = (next: TuningState): void => {
    st = next;
    saveTuning(st);
    deps.rerender();
  };

  wrap.appendChild(note('цены, веса и множители. значения применяются к следующему забегу и к экрану оборота.'));

  wrap.appendChild(note('склад и магазин'));
  for (const e of SHOP.entries) {
    const cur = st.shop[e.id] ?? { bits: e.priceBits, keys: e.priceKeys, limit: e.limitPerDay };
    const card = el('div', 'admCheck');
    card.appendChild(note(`${e.id} · ${e.name} · раздел «${e.section}»`));
    card.appendChild(row('Биты', numInput(cur.bits, 0, 1000000, 10, (v) => {
      commit({ ...st, shop: { ...st.shop, [e.id]: { ...cur, bits: v } } });
    })));
    card.appendChild(row('Ключи', numInput(cur.keys, 0, 100, 1, (v) => {
      commit({ ...st, shop: { ...st.shop, [e.id]: { ...cur, keys: v } } });
    })));
    card.appendChild(row('В сутки', numInput(cur.limit, 0, 99, 1, (v) => {
      commit({ ...st, shop: { ...st.shop, [e.id]: { ...cur, limit: v } } });
    })));
    wrap.appendChild(card);
  }

  wrap.appendChild(note('колесо · веса секторов'));
  const total = WHEEL.slots.reduce((s, slot) => s + wheelWeightOf(slot.id), 0);
  wrap.appendChild(note(`сумма весов ${total} · EV ${wheelEv(WHEEL).toFixed(1)} бит на спин (предел 40)`));

  for (const s of WHEEL.slots) {
    const w = wheelWeightOf(s.id);
    const card = el('div', 'admCheck');
    card.appendChild(note(`${s.id} · ${s.label} · ${s.type} · доля ${total > 0 ? ((w / total) * 100).toFixed(1) : '0'}%`));
    card.appendChild(row('Вес', numInput(w, 0, 20000, 10, (v) => {
      commit({ ...st, wheel: { ...st.wheel, [s.id]: v } });
    })));
    wrap.appendChild(card);
  }

  wrap.appendChild(note('режимы · плотность спавна'));
  for (const m of MODES) {
    const mul = spawnMulOf(m.id);
    const card = el('div', 'admCheck');
    card.appendChild(note(`${m.id} · ${m.name} · базово ${m.spawnCurve.map((c) => c[1]).join('/')} в секунду`));
    card.appendChild(row('Множитель', numInput(mul, 0.2, 3, 0.05, (v) => {
      commit({ ...st, spawn: { ...st.spawn, [m.id]: v } });
    })));
    wrap.appendChild(card);
  }

  wrap.appendChild(note('надзиратели · таблица дропа'));
  for (const b of BOSSES) {
    const mul = dropMulOf(b.id);
    const pool = ARTIFACTS.filter((a) => b.reward.items.includes(a.id)).length;
    const card = el('div', 'admCheck');
    card.appendChild(note(`${b.id} · ${b.name} · глава ${b.chapter} · привязанных артефактов ${pool}`));
    card.appendChild(row('Множитель', numInput(mul, 0, 3, 0.05, (v) => {
      commit({ ...st, drops: { ...st.drops, [b.id]: v } });
    })));
    wrap.appendChild(card);
  }

  const reset = el('button', 'admBtn bad', 'Сбросить все правки баланса');
  reset.addEventListener('click', () => {
    commit({ shop: {}, wheel: {}, spawn: {}, drops: {} });
  });
  wrap.appendChild(reset);

  return wrap;
}
