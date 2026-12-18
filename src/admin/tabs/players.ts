import { ACHIEVEMENTS, ARTIFACT_BY_ID, ARTIFACTS, HEROES, STATUSES } from '../../sim/content';
import { seasonCurrency, loadSeasonState, saveSeasonState } from '../../sim/seasonRuntime';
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
    return Array.isArray(p) ? (p as LogRow[]).slice(-60) : [];
  } catch {
    return [];
  }
}

function writeLog(row: LogRow): void {
  const list = readLog();
  list.push(row);
  try {
    ls()?.setItem(LOG_KEY, JSON.stringify(list.slice(-60)));
  } catch {
    /* канал недоступен */
  }
}

type Grant =
  | 'bits'
  | 'keys'
  | 'impulse'
  | 'season'
  | 'item'
  | 'hero'
  | 'status'
  | 'achievement';

const GRANT_LABEL: Record<Grant, string> = {
  bits: 'биты',
  keys: 'ключи',
  impulse: 'импульсы',
  season: 'валюта сезона',
  item: 'артефакт',
  hero: 'носитель',
  status: 'статус',
  achievement: 'засчитать достижение',
};

const COMPENSATIONS: [string, string, number][] = [
  ['потеря среза', 'incident', 800],
  ['сломанное награждение', 'reward-fail', 2500],
  ['баг аукциона', 'auction-bug', 4000],
  ['блокировка', 'lockout', 6000],
];

const BANDS: [string, number][] = [
  ['топ 1%', 5000],
  ['топ 5%', 2500],
  ['топ 10%', 1200],
  ['топ 25%', 600],
  ['топ 50%', 300],
];

function section(title: string, hint?: string): HTMLElement {
  const box = el('div', 'admCheck');
  box.appendChild(el('div', 'admSect', title));
  if (hint) box.appendChild(note(hint));
  return box;
}

export function tabPlayers(deps: PlayersDeps): HTMLElement {
  injectLocalStyle();

  const wrap = el('div');
  const repo = getRepo();
  const me = repo.state.player;

  let query = me.code;
  let amount = 500;
  let reason = 'compensation';
  let grant: Grant = 'bits';
  let itemId = ARTIFACTS[0]?.id ?? '';
  let heroId = HEROES[0]?.id ?? '';
  let statusId = STATUSES[0]?.id ?? '';
  let out: HTMLElement | null = null;
  let found: HTMLElement | null = null;

  const stat = (): Record<string, number> => repo.state.stats ?? {};

  function showResult(text: string, ok: boolean): void {
    if (!out) return;
    out.innerHTML = '';
    const line = el('div', ok ? 'admOk' : 'admBad', text);
    out.appendChild(line);
  }

  function resolveTarget(): string {
    const t = query.trim();
    if (t === me.id || t === me.code) return me.id;
    return '';
  }

  function apply(g: Grant, reasonText: string): boolean {
    const target = resolveTarget();
    if (!target) {
      showResult('игрок не найден. в локальном профиле есть только ты: введи свой код из карточки.', false);
      return false;
    }

    try {
      if (g === 'bits') repo.credit('bits', amount, 'manual');
      else if (g === 'keys') repo.credit('keys', amount, 'manual');
      else if (g === 'impulse') repo.credit('impulse', amount, 'manual');
      else if (g === 'season') {
        const st = loadSeasonState();
        saveSeasonState({ ...st, currency: st.currency + amount });
      } else if (g === 'item') {
        repo.grantItem(itemId, 'manual');
      } else if (g === 'hero') {
        repo.unlockHero(heroId);
      } else if (g === 'status') {
        repo.claimStatus(statusId);
      } else {
        const first = ACHIEVEMENTS[0];
        if (!first) {
          showResult('достижений нет в описи', false);
          return false;
        }
        repo.state.stats[first.stat] = Math.max(repo.state.stats[first.stat] ?? 0, first.gte);
        repo.claimAchievement(first.id);
      }
    } catch (e) {
      showResult(e instanceof Error ? e.message : 'не вышло', false);
      return false;
    }

    writeLog({ at: Date.now(), what: GRANT_LABEL[g], amount: String(amount), reason: reasonText });
    showResult(`выдано: ${GRANT_LABEL[g]}${g === 'bits' || g === 'keys' || g === 'impulse' || g === 'season' ? ` · ${amount}` : ''}`, true);
    deps.rerender();
    return true;
  }

  /* ── 1. поиск ── */
  const search = section('поиск игрока', 'строго по id или короткому коду. в локальном профиле существует только твой игрок.');
  search.appendChild(row('id или код', txtInput(query, (v) => { query = v; })));
  const findBtn = el('button', 'admBtn primary', 'Найти');
  findBtn.addEventListener('click', () => {
    found?.remove();
    const box = el('div', 'admFound');
    const ok = resolveTarget() !== '';
    box.appendChild(el('div', ok ? 'admOk' : 'admBad', ok ? 'найден' : 'не найден'));
    box.appendChild(note(`id ${me.id}`));
    box.appendChild(note(`код ${me.code}`));
    box.appendChild(note(`срезов ${Math.round(stat()['runs.total'] ?? 0)} · лучший ${Math.round(stat()['score.best'] ?? 0)}`));
    search.appendChild(box);
    found = box;
  });
  search.appendChild(findBtn);
  wrap.appendChild(search);

  /* ── 2. карточка ── */
  const card = section('карточка игрока');
  card.appendChild(note(`ник · ${me.nick}`));
  card.appendChild(note(`код · ${me.code}`));
  card.appendChild(note(`id · ${me.id}`));
  card.appendChild(note(`биты ${repo.wallet().bits} · ключи ${repo.wallet().keys} · импульсы ${repo.wallet().impulse}`));
  card.appendChild(note(`сезон ${seasonCurrency()} · срезов ${Math.round(stat()['runs.total'] ?? 0)} · убито ${Math.round(stat()['kills.total'] ?? 0)}`));
  wrap.appendChild(card);

  /* ── 3. выдача ── */
  const give = section('выдать награду', 'выбери, что выдаёшь, укажи сумму или предмет, нажми «выдать».');

  const chips = el('div', 'admChips');
  const grantList = Object.keys(GRANT_LABEL) as Grant[];
  for (const g of grantList) {
    const b = el('button', `admBtn ${grant === g ? 'primary' : ''}`, GRANT_LABEL[g]);
    b.addEventListener('click', () => {
      grant = g;
      deps.rerender();
    });
    chips.appendChild(b);
  }
  give.appendChild(chips);

  if (grant === 'bits' || grant === 'keys' || grant === 'impulse' || grant === 'season') {
    give.appendChild(row('Сумма', numInput(amount, 1, 1000000, 10, (v) => { amount = v; })));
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

  give.appendChild(row('Причина', txtInput(reason, (v) => { reason = v; })));

  const giveBtn = el('button', 'admBtn primary', 'Выдать');
  giveBtn.addEventListener('click', () => {
    apply(grant, reason);
  });
  give.appendChild(giveBtn);

  out = el('div', 'admOut');
  give.appendChild(out);
  wrap.appendChild(give);

  /* ── 4. компенсации ── */
  const comp = section('компенсации', 'быстрые суммы под типовые инциденты. пишутся в журнал.');
  const compGrid = el('div', 'admChips');
  for (const [label, why, sum] of COMPENSATIONS) {
    const b = el('button', 'admBtn', `${label} · ${sum}`);
    b.addEventListener('click', () => {
      amount = sum;
      reason = why;
      apply('bits', why);
    });
    compGrid.appendChild(b);
  }
  comp.appendChild(compGrid);
  wrap.appendChild(comp);

  /* ── 5. награды лидерам ── */
  const lead = section('награды лидерам', 'в облачном профиле применяется к списку id из полосы рейтинга. локально — только к тебе.');
  const leadGrid = el('div', 'admChips');
  for (const [label, sum] of BANDS) {
    const b = el('button', 'admBtn', `${label} · ${sum}`);
    b.addEventListener('click', () => {
      amount = sum;
      reason = 'leader-reward';
      apply('bits', 'leader-reward');
    });
    leadGrid.appendChild(b);
  }
  lead.appendChild(leadGrid);
  wrap.appendChild(lead);

  /* ── 6. служебное ── */
  const service = section('служебное');
  const resetWheel = el('button', 'admBtn', 'сбросить лимит колеса');
  resetWheel.addEventListener('click', () => {
    try {
      repo.wheelReset();
      showResult('лимит колеса сброшен', true);
    } catch {
      showResult('в хранилище нет сброса лимита', false);
    }
    deps.rerender();
  });
  service.appendChild(resetWheel);

  const resetCamp = el('button', 'admBtn bad', 'сбросить контур');
  resetCamp.addEventListener('click', () => {
    repo.campaignReset();
    showResult('контур сброшен', true);
    deps.rerender();
  });
  service.appendChild(resetCamp);
  wrap.appendChild(service);

  /* ── 7. журнал ── */
  const log = section('журнал действий', 'последние 12 записей. каждое действие пишется с причиной.');
  const rows = readLog().slice(-12).reverse();
  if (rows.length === 0) log.appendChild(note('пока пусто'));
  for (const r of rows) {
    const when = new Date(r.at).toISOString().replace('T', ' ').slice(5, 16);
    log.appendChild(note(`${when} · ${r.what}${r.amount !== '0' ? ' · ' + r.amount : ''} · ${r.reason}`));
  }
  wrap.appendChild(log);

  return wrap;
}

function injectLocalStyle(): void {
  if (document.getElementById('admPlayersS')) return;
  const st = document.createElement('style');
  st.id = 'admPlayersS';
  st.textContent = `
  .admSect{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--txt-mute);
    display:flex;align-items:center;gap:10px;margin-bottom:4px}
  .admSect::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
  .admChips{display:flex;flex-wrap:wrap;gap:6px}
  .admChips .admBtn{min-height:36px;font-size:11px;padding:0 10px}
  .admFound{margin-top:6px;display:grid;gap:2px;padding:8px 10px;border-radius:10px;
    border:1px dashed var(--line);background:rgba(255,255,255,.02)}
  .admOut{min-height:20px}
  .admOk{font-size:11px;color:var(--ok);line-height:1.5}
  .admBad{font-size:11px;color:var(--bad);line-height:1.5}
  `;
  document.head.appendChild(st);
}
