import { ACHIEVEMENTS, ARTIFACT_BY_ID, HEROES, STATUSES } from '../../sim/content';
import { getRepo } from '../../store';
import { el, note, numInput, row, txtInput } from '../fields';

export interface PlayersDeps {
  rerender(): void;
}

const LOG_KEY = 'neudalen.adminlog';

interface LogRow {
  at: number;
  who: string;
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
    return Array.isArray(p) ? (p as LogRow[]).slice(-40) : [];
  } catch {
    return [];
  }
}

function writeLog(row: LogRow): void {
  const list = readLog();
  list.push(row);
  try {
    ls()?.setItem(LOG_KEY, JSON.stringify(list.slice(-40)));
  } catch {
    /* канал недоступен */
  }
}

export function tabPlayers(deps: PlayersDeps): HTMLElement {
  const wrap = el('div');
  let query = getRepo().state.player.id;
  let amount = 500;
  let reason = 'compensation';
  let artifactId = 'art_warden_veil';
  let heroId = HEROES[0]?.id ?? '';
  let statusId = STATUSES[0]?.id ?? '';

  function apply(kind: string, target: string): string {
    const repo = getRepo();
    const me = repo.state.player;

    if (target.trim() !== me.id && target.trim() !== me.code) {
      return 'в локальном профиле есть только твой игрок. выдай себе или войди в облачный профиль';
    }

    try {
      if (kind === 'bits') repo.credit('bits', amount, 'manual');
      else if (kind === 'keys') repo.credit('keys', amount, 'manual');
      else if (kind === 'impulse') repo.credit('impulse', amount, 'manual');
      else if (kind === 'season') {
        const raw = ls()?.getItem('neudalen.season.v1');
        const cur = raw ? (JSON.parse(raw) as { currency?: number }) : { currency: 0 };
        const next = { v: 1, seasonId: 's01', startedAt: Date.now(), currency: (cur.currency ?? 0) + amount, claimed: [] };
        ls()?.setItem('neudalen.season.v1', JSON.stringify(next));
      } else if (kind === 'item') {
        repo.grantItem(artifactId, 'manual');
      } else if (kind === 'hero') {
        repo.unlockHero(heroId);
      } else if (kind === 'status') {
        repo.claimStatus(statusId);
      } else if (kind === 'achievement') {
        const first = ACHIEVEMENTS[0];
        if (!first) return 'достижений нет';
        repo.state.stats[first.stat] = Math.max(repo.state.stats[first.stat] ?? 0, first.gte);
        repo.claimAchievement(first.id);
      } else if (kind === 'reset-wheel') {
        repo.wheelReset();
      } else if (kind === 'reset-campaign') {
        repo.campaignReset();
      } else {
        return 'неизвестное действие';
      }
    } catch (e) {
      return e instanceof Error ? e.message : 'не вышло';
    }

    writeLog({ at: Date.now(), who: target, what: kind, amount: String(amount), reason });
    deps.rerender();
    return 'выдано';
  }

  const repo = getRepo();
  const me = repo.state.player;
  const stat = repo.state.stats ?? {};
  const runs = repo.state.runs ?? [];

  wrap.appendChild(
    note(
      'поиск строго по id или короткому коду. в локальном профиле существует только твой игрок; в облачном поиск работает по любому id.'
    )
  );

  wrap.appendChild(row('игрок', txtInput(query, (v) => { query = v; })));

  const find = el('button', 'admBtn primary', 'Найти');
  find.addEventListener('click', () => {
    const target = query.trim();
    const ok = target === me.id || target === me.code;
    const box = el('div', 'admCheck');
    box.appendChild(note(ok ? 'найден: ' + me.nick : 'не найден в локальном профиле'));
    box.appendChild(note(`id ${me.id}`));
    box.appendChild(note(`код ${me.code}`));
    box.appendChild(note(`срезов ${Math.round(stat['runs.total'] ?? 0)} · лучший ${Math.round(stat['score.best'] ?? 0)}`));
    wrap.appendChild(box);
  });
  wrap.appendChild(find);

  wrap.appendChild(note('твоя карточка:'));
  wrap.appendChild(note(`${me.nick} · ${me.code} · id ${me.id}`));
  wrap.appendChild(note(`биты ${repo.wallet().bits} · ключи ${repo.wallet().keys} · импульсы ${repo.wallet().impulse}`));
  wrap.appendChild(note(`срезов ${Math.round(stat['runs.total'] ?? 0)} · последний ${runs.length > 0 ? new Date(runs[runs.length - 1]!.at).toISOString().slice(0, 16) : '—'}`));

  wrap.appendChild(row('Сумма', numInput(amount, 1, 1000000, 10, (v) => { amount = v; })));
  wrap.appendChild(row('Причина', txtInput(reason, (v) => { reason = v; })));
  wrap.appendChild(row('Артефакт', txtInput(artifactId, (v) => { artifactId = v; })));
  wrap.appendChild(row('Носитель', txtInput(heroId, (v) => { heroId = v; })));
  wrap.appendChild(row('Статус', txtInput(statusId, (v) => { statusId = v; })));

  const actions: [string, string][] = [
    ['bits', 'выдать биты'],
    ['keys', 'выдать ключи'],
    ['impulse', 'выдать импульсы'],
    ['season', 'выдать валюту сезона'],
    ['item', 'выдать артефакт'],
    ['hero', 'открыть носителя'],
    ['status', 'выдать статус'],
    ['achievement', 'засчитать первое достижение'],
    ['reset-wheel', 'сбросить лимит колеса'],
    ['reset-campaign', 'сбросить контур'],
  ];

  const out = el('div');
  for (const [kind, label] of actions) {
    const b = el('button', 'admBtn', label);
    b.addEventListener('click', () => {
      const res = apply(kind, query);
      out.innerHTML = '';
      out.appendChild(note(res));
    });
    wrap.appendChild(b);
  }
  wrap.appendChild(out);

  wrap.appendChild(note('быстрые компенсации:'));
  const comp: [string, number][] = [
    ['за потерю среза', 800],
    ['за сломанное награждение', 2500],
    ['за баг аукциона', 4000],
    ['за блокировку', 6000],
  ];
  for (const [label, sum] of comp) {
    const b = el('button', 'admBtn', `${label} · ${sum}`);
    b.addEventListener('click', () => {
      amount = sum;
      reason = label;
      const res = apply('bits', query);
      out.innerHTML = '';
      out.appendChild(note(res + ' (' + label + ')'));
    });
    wrap.appendChild(b);
  }

  wrap.appendChild(note('награды лидерам (по полосам рейтинга):'));
  const bands: [string, number, number][] = [
    ['топ 1%', 1, 5000],
    ['топ 5%', 5, 2500],
    ['топ 10%', 10, 1200],
    ['топ 25%', 25, 600],
    ['топ 50%', 50, 300],
  ];
  for (const [label, , sum] of bands) {
    const b = el('button', 'admBtn', `${label} · ${sum}`);
    b.addEventListener('click', () => {
      amount = sum;
      reason = 'leader-reward';
      const res = apply('bits', query);
      out.innerHTML = '';
      out.appendChild(note(res + ' (' + label + ')'));
    });
    wrap.appendChild(b);
  }
  wrap.appendChild(
    note('в облачном профиле эти кнопки применяются к списку id из полосы рейтинга. в локальном — только к своему id.')
  );

  wrap.appendChild(note('журнал действий (последние 40):'));
  const log = readLog().slice(-12).reverse();
  for (const r of log) {
    wrap.appendChild(
      note(`${new Date(r.at).toISOString().slice(11, 19)} · ${r.what} · ${r.amount} · ${r.reason}`)
    );
  }
  if (log.length === 0) wrap.appendChild(note('пока пусто'));

  wrap.appendChild(note(`артефактов в описи: ${Object.keys(ARTIFACT_BY_ID).length}`));

  return wrap;
}
