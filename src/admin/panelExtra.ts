import {
  activeDays, aggregate, clear, exportJson, rows,
  type Aggregate, type CauseRow, type EventName, type EventRow, type ModeRow,
} from '../sim/analytics';
import { el, note } from './fields';

export interface PanelExtraDeps {
  rerender(): void;
}

const EVENT_LABEL: Record<EventName, string> = {
  app_open: 'запуск',
  run_start: 'старт среза',
  run_end: 'конец среза',
  draft_pick: 'взята карта',
  tree_buy: 'узел тракта',
  wheel_spin: 'спин колеса',
  season_claim: 'награда сезона',
  auction_bid: 'ставка',
  live_start: 'канал',
  backup_export: 'копия создана',
  backup_import: 'копия принята',
  admin_open: 'вход в опись',
};

function injectStyle(): void {
  if (document.getElementById('admExtraS')) return;
  const st = document.createElement('style');
  st.id = 'admExtraS';
  st.textContent = `
  .evGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px}
  .evCell{border:1px solid var(--line-soft);border-radius:12px;padding:10px 12px;
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1))}
  .evCell .k{font-size:10px;color:var(--txt-mute);letter-spacing:.05em}
  .evCell .v{font-size:18px;color:var(--ok);line-height:1.1;margin-top:2px}
  .evBar{height:5px;border-radius:3px;background:#101827;border:1px solid var(--line-soft);
    overflow:hidden;margin-top:4px}
  .evBar i{display:block;height:100%;background:linear-gradient(90deg,#25B96E,#46F090)}
  .evRow{display:flex;gap:10px;align-items:center;border:1px solid var(--line-soft);
    border-radius:12px;padding:8px 11px;background:var(--bg-1);font-size:11px}
  .evRow .grow{flex:1;min-width:0}
  .evTable{display:grid;gap:4px;max-height:260px;overflow-y:auto}
  .evLine{display:flex;gap:8px;align-items:baseline;font-size:10px;
    padding:5px 9px;border-radius:8px;background:rgba(12,17,25,.6);
    border:1px solid var(--line-soft)}
  .evLine .t{color:var(--txt-mute);min-width:96px}
  .evLine .n{color:var(--txt);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;
    white-space:nowrap}
  .evLine .v{color:var(--ok)}
  .evText{width:100%;min-height:120px;font-size:10px;font-family:var(--font-ui);
    padding:8px;border-radius:8px;border:1px solid var(--line);background:var(--bg-2);
    color:var(--txt);word-break:break-all}
  `;
  document.head.appendChild(st);
}

function cell(k: string, v: string): HTMLElement {
  const box = el('div', 'evCell');
  box.appendChild(el('div', 'k', k));
  box.appendChild(el('div', 'v', v));
  return box;
}

function barRow(label: string, value: string, pct: number): HTMLElement {
  const row = el('div', 'evRow');
  const g = el('div', 'grow');
  g.appendChild(el('div', '', `${label} · ${value}`));
  const bar = el('div', 'evBar');
  const fill = el('i');
  fill.style.width = `${Math.max(0, Math.min(100, Math.round(pct)))}%`;
  bar.appendChild(fill);
  g.appendChild(bar);
  row.appendChild(g);
  return row;
}

function timeOf(at: number): string {
  if (!at) return '—';
  return new Date(at).toISOString().replace('T', ' ').slice(5, 16);
}

export function tabExtra(deps: PanelExtraDeps): HTMLElement {
  injectStyle();

  const wrap = el('div');
  const a: Aggregate = aggregate();
  const list: EventRow[] = rows();
  const days = activeDays();

  wrap.appendChild(
    note(
      'сводка по событиям на этом устройстве. копится локально; после очистки начинается заново. цифры нужны, чтобы видеть, где игрок тормозит, а не для отчёта в стор.'
    )
  );

  const grid = el('div', 'evGrid');
  grid.appendChild(cell('событий', String(a.total)));
  grid.appendChild(cell('дней активности', String(a.days)));
  grid.appendChild(cell('срезов в день', a.runsPerDay.toFixed(2)));
  grid.appendChild(cell('средний срез', `${a.avgRunSec} с`));
  grid.appendChild(cell('возврат (оценка)', `${Math.round(a.d1Proxy * 100)}%`));
  wrap.appendChild(grid);

  wrap.appendChild(el('div', 'admSect', 'причины конца среза'));
  if (a.deathCauses.length === 0) {
    wrap.appendChild(note('срезов пока не было'));
  } else {
    const max = Math.max(...a.deathCauses.map((r: CauseRow) => r.count), 1);
    for (const r of a.deathCauses) {
      wrap.appendChild(
        barRow(r.name, `${r.count} · ${Math.round(r.share * 100)}%`, (r.count / max) * 100)
      );
    }
  }

  wrap.appendChild(el('div', 'admSect', 'по режимам'));
  if (a.modes.length === 0) {
    wrap.appendChild(note('данных нет'));
  } else {
    const maxMode = Math.max(...a.modes.map((r: ModeRow) => r.count), 1);
    for (const m of a.modes) {
      wrap.appendChild(
        barRow(
          m.id,
          `${m.count} срезов · средний счёт ${m.avgScore}`,
          (m.count / maxMode) * 100
        )
      );
    }
  }

  wrap.appendChild(el('div', 'admSect', 'дни активности'));
  if (days.length === 0) {
    wrap.appendChild(note('пусто'));
  } else {
    for (const d of days.slice(0, 10)) {
      wrap.appendChild(el('div', 'evRow grow', `${d.day} · событий ${d.count}`));
    }
  }

  wrap.appendChild(el('div', 'admSect', 'последние события'));
  if (list.length === 0) {
    wrap.appendChild(note('журнал пуст'));
  } else {
    const table = el('div', 'evTable');
    for (const e of list.slice(0, 60)) {
      const line = el('div', 'evLine');
      line.appendChild(el('span', 't', timeOf(e.at)));
      line.appendChild(el('span', 'n', `${EVENT_LABEL[e.name] ?? e.name}${e.note ? ' · ' + e.note : ''}`));
      if (e.value !== 0) line.appendChild(el('span', 'v', String(Math.round(e.value))));
      table.appendChild(line);
    }
    wrap.appendChild(table);
  }

  wrap.appendChild(el('div', 'admSect', 'выгрузка'));

  const area = el('textarea', 'evText');
  area.readOnly = true;
  area.value = exportJson();
  wrap.appendChild(area);

  const row = el('div', 'admBar');
  row.style.position = 'static';

  const copy = el('button', 'admBtn', 'Скопировать выгрузку');
  copy.addEventListener('click', () => {
    const nav = globalThis as unknown as {
      navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } };
    };
    const clip = nav.navigator?.clipboard?.writeText;
    if (!clip) return;
    void clip.call(nav.navigator?.clipboard, area.value).catch(() => {
      /* браузер отказал */
    });
  });
  row.appendChild(copy);

  const refresh = el('button', 'admBtn primary', 'Обновить');
  refresh.addEventListener('click', () => deps.rerender());
  row.appendChild(refresh);

  const wipe = el('button', 'admBtn bad', 'Очистить журнал');
  wipe.addEventListener('click', () => {
    clear();
    deps.rerender();
  });
  row.appendChild(wipe);

  wrap.appendChild(row);

  wrap.appendChild(
    note(
      `сводка с ${timeOf(a.since)} по ${timeOf(a.lastAt)} · оценка возврата считается по подряд идущим дням активности на одном устройстве, это не серверный D1`
    )
  );

  return wrap;
}
