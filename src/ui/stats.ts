import { HEROES, MODES } from '../sim/content';
import { getRepo } from '../store';

const FAMILY_RU: Record<string, string> = {
  malware: 'вирусы',
  garbage: 'мусор',
  daemons: 'демоны',
  threads: 'потоки',
  bots: 'боты',
  firewall: 'фаерволы',
  glitch: 'глюки',
  cryptid: 'архивные',
  admin: 'админы',
};

function injectStyle(): void {
  if (document.getElementById('sttS')) return;
  const st = document.createElement('style');
  st.id = 'sttS';
  st.textContent = `
  .sttWrap{display:grid;gap:10px}
  .sttGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px}
  .sttCell{border:1px solid var(--line-soft);border-radius:12px;padding:10px 12px;
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1))}
  .sttCell .k{font-size:10px;color:var(--txt-mute);letter-spacing:.05em}
  .sttCell .v{font-size:18px;color:var(--ok);line-height:1.1;margin-top:2px}
  .sttSec{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--txt-mute);
    display:flex;align-items:center;gap:10px;margin-top:6px}
  .sttSec::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
  .sttRow{display:flex;gap:10px;align-items:center;border:1px solid var(--line-soft);
    border-radius:12px;padding:8px 11px;background:var(--bg-1);font-size:11px}
  .sttRow .grow{flex:1;min-width:0}
  .sttBar{height:5px;border-radius:3px;background:#101827;border:1px solid var(--line-soft);
    overflow:hidden;margin-top:4px}
  .sttBar i{display:block;height:100%;background:linear-gradient(90deg,#25B96E,#46F090)}
  .sttNote{font-size:11px;color:var(--txt-dim);line-height:1.55}
  `;
  document.head.appendChild(st);
}

function node<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  text?: string
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function bar(pct: number): HTMLElement {
  const wrap = node('div', 'sttBar');
  const fill = node('i');
  fill.style.width = `${Math.max(0, Math.min(100, Math.round(pct)))}%`;
  wrap.appendChild(fill);
  return wrap;
}

export function buildStatsPanel(): HTMLElement {
  injectStyle();

  const repo = getRepo();
  const st = repo.state.stats ?? {};
  const runs = repo.state.runs ?? [];
  const wallet = repo.wallet();

  const wrap = node('div', 'sttWrap');

  const cell = (k: string, v: string): HTMLElement => {
    const box = node('div', 'sttCell');
    box.appendChild(node('div', 'k', k));
    box.appendChild(node('div', 'v', v));
    return box;
  };

  const grid = node('div', 'sttGrid');
  grid.appendChild(cell('срезов', String(Math.round(st['runs.total'] ?? 0))));
  grid.appendChild(cell('вынесено', String(Math.round(st['runs.won'] ?? 0))));
  grid.appendChild(cell('убито', String(Math.round(st['kills.total'] ?? 0))));
  grid.appendChild(cell('лучший счёт', String(Math.round(st['score.best'] ?? 0))));
  grid.appendChild(cell('биты', String(wallet.bits)));
  grid.appendChild(cell('импульсы', String(wallet.impulse)));
  wrap.appendChild(grid);

  wrap.appendChild(node('div', 'sttSec', 'по режимам'));

  const modeRows = MODES.map((m) => ({
    id: m.id,
    name: m.name,
    count: Math.round(st[`runs.${m.id}`] ?? 0),
  })).sort((a, b) => b.count - a.count);

  const maxMode = Math.max(1, ...modeRows.map((r) => r.count));

  for (const r of modeRows) {
    if (r.count === 0) continue;
    const row = node('div', 'sttRow');
    const g = node('div', 'grow');
    g.appendChild(node('div', '', `${r.name} · ${r.count}`));
    g.appendChild(bar((r.count / maxMode) * 100));
    row.appendChild(g);
    wrap.appendChild(row);
  }

  if (modeRows.every((r) => r.count === 0)) {
    wrap.appendChild(node('div', 'sttNote', 'срезов ещё не было'));
  }

  wrap.appendChild(node('div', 'sttSec', 'по семействам'));

  const famCounts = Object.entries(FAMILY_RU).map(([id, name]) => ({
    id,
    name,
    count: Math.round(st[`kills.family.${id}`] ?? 0),
  }));

  const maxFam = Math.max(1, ...famCounts.map((f) => f.count));

  for (const f of famCounts) {
    const row = node('div', 'sttRow');
    const g = node('div', 'grow');
    g.appendChild(node('div', '', `${f.name} · ${f.count}`));
    g.appendChild(bar((f.count / maxFam) * 100));
    row.appendChild(g);
    wrap.appendChild(row);
  }

  wrap.appendChild(node('div', 'sttSec', 'по носителям'));

  const heroRows = HEROES.map((hh) => ({
    name: hh.name,
    count: Math.round(st[`hero.${hh.id}.runs`] ?? 0),
  }))
    .filter((h) => h.count > 0)
    .sort((a, b) => b.count - a.count);

  if (heroRows.length === 0) {
    wrap.appendChild(node('div', 'sttNote', 'носители ещё не входили в срез'));
  } else {
    for (const h of heroRows.slice(0, 10)) {
      wrap.appendChild(node('div', 'sttRow grow', `${h.name} · ${h.count}`));
    }
  }

  wrap.appendChild(node('div', 'sttSec', 'последние срезы'));

  const last = runs.slice(-8).reverse();
  if (last.length === 0) {
    wrap.appendChild(node('div', 'sttNote', 'история пуста'));
  } else {
    for (const r of last) {
      const when = new Date(r.at).toISOString().replace('T', ' ').slice(5, 16);
      wrap.appendChild(
        node(
          'div',
          'sttRow grow',
          `${when} · ${r.mode} · ${r.score} · ${r.status === 'won' ? 'вынесен' : 'прерван'}`
        )
      );
    }
  }

  wrap.appendChild(
    node(
      'div',
      'sttNote',
      `в режимах: ${MODES.length} · носителей: ${HEROES.length} · записей в истории: ${runs.length}`
    )
  );

  return wrap;
}
