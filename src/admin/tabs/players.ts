import {
  ACHIEVEMENTS, ARTIFACT_BY_ID, ARTIFACTS, HEROES, STATUSES,
} from '../../sim/content';
import { loadSeasonState, saveSeasonState } from '../../sim/seasonRuntime';
import { getRepo } from '../../store';
import { el, note, numInput, row, txtInput } from '../fields';

export interface PlayersDeps {
  rerender(): void;
}

const LOG_KEY = 'neudalen.adminlog';

interface LogRow {
  at: number;
  what: string;
  amount: string;
  reason: string;
  target: string;
}

interface PlayerRow {
  id: string;
  code: string;
  nick: string;
  bits: number;
  keys: number;
  impulse: number;
  runs: number;
  kills: number;
  best: number;
  chapter: number;
  nodes: number;
  lastAt: number;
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

function readLog(): LogRow[] {
  try {
    const raw = ls()?.getItem(LOG_KEY);
    if (!raw) return [];
    const p = JSON.parse(raw) as unknown;
    if (!Array.isArray(p)) return [];
    return (p as LogRow[]).slice(-120);
  } catch {
    return [];
  }
}

function writeLog(row: LogRow): void {
  const list = readLog();
  list.push(row);
  try {
    ls()?.setItem(LOG_KEY, JSON.stringify(list.slice(-120)));
  } catch {
    /* канал недоступен */
  }
}

type Grant =
  | 'bits' | 'keys' | 'impulse' | 'season'
  | 'item' | 'hero' | 'status' | 'achievement';

const GRANT_LABEL: Record<Grant, string> = {
  bits: 'биты',
  keys: 'ключи',
  impulse: 'импульсы',
  season: 'сезонная валюта',
  item: 'артефакт',
  hero: 'носитель',
  status: 'статус',
  achievement: 'достижение',
};

const REASON_LIST: [string, string][] = [
  ['compensation', 'компенсация'],
  ['reward-fail', 'сбой награждения'],
  ['auction-bug', 'баг аукциона'],
  ['lockout', 'блокировка'],
  ['leader-1', 'награда: топ 1%'],
  ['leader-5', 'награда: топ 5%'],
  ['leader-10', 'награда: топ 10%'],
  ['leader-25', 'награда: топ 25%'],
  ['leader-50', 'награда: топ 50%'],
  ['holiday', 'праздник'],
  ['contest', 'конкурс'],
  ['manual', 'вручную'],
];

const COMPENSATIONS: [string, string, number][] = [
  ['потеря среза', 'compensation', 800],
  ['сбой награждения', 'reward-fail', 2500],
  ['баг аукциона', 'auction-bug', 4000],
  ['блокировка', 'lockout', 6000],
];

const BANDS: [string, string, number][] = [
  ['топ 1%', 'leader-1', 5000],
  ['топ 5%', 'leader-5', 2500],
  ['топ 10%', 'leader-10', 1200],
  ['топ 25%', 'leader-25', 600],
  ['топ 50%', 'leader-50', 300],
];

function buildRows(): PlayerRow[] {
  const repo = getRepo();
  const me = repo.state.player;
  const st = repo.state.stats ?? {};
  const w = repo.wallet();
  const runs = repo.state.runs ?? [];
  const last = runs.length > 0 ? runs[runs.length - 1]!.at : me.createdAt;

  return [
    {
      id: me.id,
      code: me.code,
      nick: me.nick,
      bits: w.bits,
      keys: w.keys,
      impulse: w.impulse,
      runs: Math.round(st['runs.total'] ?? 0),
      kills: Math.round(st['kills.total'] ?? 0),
      best: Math.round(st['score.best'] ?? 0),
      chapter: repo.campaignGet().chapter,
      nodes: (repo.state.prog.nodes ?? []).length,
      lastAt: last,
    },
  ];
}

function section(title: string, hint?: string): HTMLElement {
  const box = el('div', 'admCheck');
  box.appendChild(el('div', 'admSect', title));
  if (hint) box.appendChild(note(hint));
  return box;
}

export function tabPlayers(deps: PlayersDeps): HTMLElement {
  injectLocalStyle();

  const wrap = el('div');

  let search = '';
  let topBand = 100;
  let chapterMin = 0;
  let nodesMin = 0;
  let runsMin = 0;
  let selected = new Set<string>();
  let amountMin = 100;
  let amountMax = 500;
  let reason = 'compensation';
  let grant: Grant = 'bits';
  let itemId = ARTIFACTS[0]?.id ?? '';
  let heroId = HEROES[0]?.id ?? '';
  let statusId = STATUSES[0]?.id ?? '';
  let out: HTMLElement | null = null;
  let tableBox: HTMLElement | null = null;

  const repo = getRepo();
  const me = repo.state.player;

  function flash(text: string, ok: boolean): void {
    if (!out) return;
    out.innerHTML = '';
    out.appendChild(el('div', ok ? 'admOk' : 'admBad', text));
  }

  function filtered(): PlayerRow[] {
    const rows = buildRows();
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (q && !(`${r.id}${r.code}${r.nick}`.toLowerCase().includes(q))) return false;
      if (topBand < 100 && r.best <= 0) return false;
      if (r.chapter < chapterMin) return false;
      if (r.nodes < nodesMin) return false;
      if (r.runs < runsMin) return false;
      return true;
    });
  }

  function applyAmount(row: PlayerRow): number {
    const span = Math.max(0, amountMax - amountMin);
    const t = row.best > 0 ? Math.min(1, row.runs / 60) : 0.5;
    return Math.round(amountMin + span * t);
  }

  function apply(g: Grant, reasonKey: string, target: PlayerRow): boolean {
    try {
      if (g === 'bits') repo.credit('bits', applyAmount(target), 'manual');
      else if (g === 'keys') repo.credit('keys', Math.max(1, Math.round(applyAmount(target) / 300)), 'manual');
      else if (g === 'impulse') repo.credit('impulse', Math.max(1, Math.round(applyAmount(target) / 100)), 'manual');
      else if (g === 'season') {
        const st = loadSeasonState();
        saveSeasonState({ ...st, currency: st.currency + applyAmount(target) });
      } else if (g === 'item') repo.grantItem(itemId, 'manual');
      else if (g === 'hero') repo.unlockHero(heroId);
      else if (g === 'status') repo.claimStatus(statusId);
      else {
        const first = ACHIEVEMENTS[0];
        if (!first) {
          flash('достижений нет в описи', false);
          return false;
        }
        repo.state.stats[first.stat] = Math.max(repo.state.stats[first.stat] ?? 0, first.gte);
        repo.claimAchievement(first.id);
      }
    } catch (e) {
      flash(e instanceof Error ? e.message : 'не вышло', false);
      return false;
    }

    writeLog({
      at: Date.now(),
      what: GRANT_LABEL[g],
      amount: String(applyAmount(target)),
      reason: reasonKey,
      target: `${target.nick} · ${target.code}`,
    });

    const label =
      g === 'bits' || g === 'keys' || g === 'impulse' || g === 'season'
        ? `${GRANT_LABEL[g]} · ${applyAmount(target)}`
        : GRANT_LABEL[g];
    flash(`выдано ${target.nick}: ${label} (${reasonKey})`, true);
    deps.rerender();
    return true;
  }

  /* ── 1. поиск и фильтры ── */
  const find = section('поиск и фильтр', 'ищи по нику, коду или id. фильтры сужают список; сумма считается от активности игрока в диапазоне.');
  find.appendChild(row('Ник / код / id', txtInput(search, (v) => {
    search = v;
    redrawTable();
  })));
  find.appendChild(row('Топ (%)', numInput(topBand, 1, 100, 10, (v) => {
    topBand = v;
    redrawTable();
  })));
  find.appendChild(row('Глава от', numInput(chapterMin, 0, 12, 1, (v) => {
    chapterMin = v;
    redrawTable();
  })));
  find.appendChild(row('Узлов от', numInput(nodesMin, 0, 1000, 10, (v) => {
    nodesMin = v;
    redrawTable();
  })));
  find.appendChild(row('Срезов от', numInput(runsMin, 0, 5000, 10, (v) => {
    runsMin = v;
    redrawTable();
  })));
  wrap.appendChild(find);

  /* ── 2. таблица ── */
  const table = section('список игроков', 'отметь игроков, затем выбери действие.');
  tableBox = el('div', 'admTableBox');
  table.appendChild(tableBox);
  const selectAll = el('button', 'admBtn', 'выделить всех');
  selectAll.addEventListener('click', () => {
    const rows = filtered();
    if (selected.size === rows.length) selected.clear();
    else for (const r of rows) selected.add(r.id);
    redrawTable();
  });
  table.appendChild(selectAll);
  wrap.appendChild(table);

  /* ── 3. выдача ── */
  const give = section('выдать награду', 'выбери что выдаёшь, диапазон суммы и причину. в локальном профиле есть только твой игрок.');

  const chips = el('div', 'admChips');
  (Object.keys(GRANT_LABEL) as Grant[]).forEach((g) => {
    const b = el('button', `admBtn ${grant === g ? 'primary' : ''}`, GRANT_LABEL[g]);
    b.addEventListener('click', () => {
      grant = g;
      deps.rerender();
    });
    chips.appendChild(b);
  });
  give.appendChild(chips);

  if (grant === 'bits' || grant === 'keys' || grant === 'impulse' || grant === 'season') {
    give.appendChild(row('От', numInput(amountMin, 1, 1000000, 10, (v) => { amountMin = v; })));
    give.appendChild(row('До', numInput(amountMax, 1, 1000000, 10, (v) => { amountMax = v; })));
    give.appendChild(note('сумма в диапазоне: активные игроки получают ближе к «до», новички — ближе к «от».'));
  } else if (grant === 'item') {
    give.appendChild(row('Артефакт', txtInput(itemId, (v) => { itemId = v; })));
    give.appendChild(note(`примеры: ${Object.keys(ARTIFACT_BY_ID).slice(0, 3).join(', ')}`));
  } else if (grant === 'hero') {
    give.appendChild(row('Носитель', txtInput(heroId, (v) => { heroId = v; })));
    give.appendChild(note(`примеры: ${HEROES.slice(0, 3).map((h) => h.id).join(', ')}`));
  } else if (grant === 'status') {
    give.appendChild(row('Статус', txtInput(statusId, (v) => { statusId = v; })));
    give.appendChild(note(`примеры: ${STATUSES.slice(0, 3).map((s) => s.id).join(', ')}`));
  }

  const reasons = el('div', 'admChips');
  for (const [key, label] of REASON_LIST) {
    const b = el('button', `admBtn ${reason === key ? 'primary' : ''}`, label);
    b.addEventListener('click', () => {
      reason = key;
      deps.rerender();
    });
    reasons.appendChild(b);
  }
  give.appendChild(el('div', 'admNote', 'причина'));
  give.appendChild(reasons);

  const giveBtn = el('button', 'admBtn primary', 'выдать отмеченным');
  giveBtn.addEventListener('click', () => {
    const rows = filtered().filter((r) => selected.has(r.id));
    if (rows.length === 0) {
      flash('никто не отмечен. нажми на карточку в списке или «выделить всех».', false);
      return;
    }
    for (const r of rows) apply(grant, reason, r);
  });
  give.appendChild(giveBtn);

  out = el('div', 'admOut');
  give.appendChild(out);
  wrap.appendChild(give);

  /* ── 4. компенсации ── */
  const comp = section('быстрые компенсации', 'типовые суммы под инциденты. применяются к отмеченным.');
  const compChips = el('div', 'admChips');
  for (const [label, key, sum] of COMPENSATIONS) {
    const b = el('button', 'admBtn', `${label} · ${sum}`);
    b.addEventListener('click', () => {
      amountMin = sum;
      amountMax = sum;
      reason = key;
      const rows = filtered().filter((r) => selected.has(r.id));
      if (rows.length === 0) {
        flash('никто не отмечен', false);
        return;
      }
      for (const r of rows) apply('bits', key, r);
    });
    compChips.appendChild(b);
  }
  comp.appendChild(compChips);
  wrap.appendChild(comp);

  /* ── 5. награды лидерам ── */
  const lead = section('награды лидерам', 'полоса отсечена фильтром «топ». сумма растёт к верхушке.');
  const leadChips = el('div', 'admChips');
  for (const [label, key, sum] of BANDS) {
    const b = el('button', 'admBtn', `${label} · ${sum}`);
    b.addEventListener('click', () => {
      amountMin = Math.round(sum * 0.6);
      amountMax = sum;
      reason = key;
      const rows = filtered().filter((r) => selected.has(r.id) || selected.size === 0);
      if (rows.length === 0) {
        flash('список пуст', false);
        return;
      }
      for (const r of rows) apply('bits', key, r);
    });
    leadChips.appendChild(b);
  }
  lead.appendChild(leadChips);
  wrap.appendChild(lead);

  /* ── 6. служебное ── */
  const service = section('служебное');
  const resetWheel = el('button', 'admBtn', 'сбросить лимит колеса');
  resetWheel.addEventListener('click', () => {
    try {
      repo.wheelReset();
      flash('лимит колеса сброшен', true);
    } catch {
      flash('сброс лимита недоступен', false);
    }
    deps.rerender();
  });
  service.appendChild(resetWheel);

  const resetCamp = el('button', 'admBtn bad', 'сбросить контур');
  resetCamp.addEventListener('click', () => {
    repo.campaignReset();
    flash('контур сброшен', true);
    deps.rerender();
  });
  service.appendChild(resetCamp);
  wrap.appendChild(service);

  /* ── 7. журнал ── */
  const log = section('журнал', 'последние 14 записей с целью и причиной.');
  const rows = readLog().slice(-14).reverse();
  if (rows.length === 0) log.appendChild(note('пока пусто'));
  for (const r of rows) {
    const when = new Date(r.at).toISOString().replace('T', ' ').slice(5, 16);
    log.appendChild(note(`${when} · ${r.target} · ${r.what} · ${r.amount} · ${r.reason}`));
  }
  wrap.appendChild(log);

  function redrawTable(): void {
    if (!tableBox) return;
    tableBox.innerHTML = '';

    const rows = filtered();
    if (rows.length === 0) {
      tableBox.appendChild(note('никого не найдено. ослабь фильтры или очисти строку поиска.'));
      return;
    }

    for (const r of rows) {
      const card = el('div', `admProw ${selected.has(r.id) ? 'on' : ''}`);
      card.appendChild(el('div', 'admPname', `${r.nick}`));
      card.appendChild(el('div', 'admPmeta', `${r.code} · срезов ${r.runs} · лучший ${r.best} · глава ${r.chapter}`));
      card.appendChild(el('div', 'admPmeta', `биты ${r.bits} · ключи ${r.keys} · импульсы ${r.impulse} · узлов ${r.nodes}`));
      card.addEventListener('click', () => {
        if (selected.has(r.id)) selected.delete(r.id);
        else selected.add(r.id);
        redrawTable();
      });
      tableBox.appendChild(card);
    }
  }

  redrawTable();

  void me;
  return wrap;
}

function injectLocalStyle(): void {
  if (document.getElementById('admPlayersS')) return;
  const st = document.createElement('style');
  st.id = 'admPlayersS';
  st.textContent = `
  .admSect{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--txt-mute);
    display:flex;align-items:center;gap:10px;margin-bottom:6px}
  .admSect::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
  .admChips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:4px}
  .admChips .admBtn{min-height:34px;font-size:11px;padding:0 10px}
  .admOut{min-height:20px}
  .admOk{font-size:11px;color:var(--ok);line-height:1.5}
  .admBad{font-size:11px;color:var(--bad);line-height:1.5}
  .admTableBox{display:grid;gap:6px;margin-bottom:6px}
  .admProw{padding:10px 12px;border-radius:12px;border:1px solid var(--line-soft);
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1));cursor:pointer}
  .admProw.on{border-color:rgba(70,240,144,.55);background:rgba(70,240,144,.08)}
  .admPname{font-size:13px}
  .admPmeta{font-size:10px;color:var(--txt-mute);line-height:1.45;margin-top:2px}
  `;
  document.head.appendChild(st);
}
