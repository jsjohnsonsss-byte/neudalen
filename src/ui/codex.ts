import { CODEX } from '../sim/content';
import { getRepo } from '../store';
import type { CodexEntry, Family } from '../sim/types';

export interface CodexDeps {
  onClose(): void;
}

const FAMILY_ORDER: Family[] = [
  'malware', 'garbage', 'daemons', 'threads', 'bots',
  'firewall', 'glitch', 'cryptid', 'admin',
];

const FAMILY_RU: Record<Family, string> = {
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
  if (document.getElementById('cdxStyle')) return;
  const st = document.createElement('style');
  st.id = 'cdxStyle';
  st.textContent = `
  .cdxRoot{position:absolute;inset:0;z-index:18;background:var(--bg-0);color:var(--txt);
    font-family:var(--font-ui);display:flex;flex-direction:column}
  .cdxTop{padding:calc(10px + env(safe-area-inset-top)) 14px 10px;
    border-bottom:1px solid var(--line-soft);display:flex;gap:10px;align-items:center;flex:0 0 auto}
  .cdxTop .grow{flex:1;min-width:0}
  .cdxTop .ttl{font-size:16px;letter-spacing:.14em}
  .cdxTop .sub{font-size:10px;color:var(--txt-mute)}
  .cdxBtn{min-height:38px;padding:0 13px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .cdxBtn.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12);color:#EAFBF1}
  .cdxBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .cdxBar{display:flex;gap:6px;padding:8px 14px;overflow-x:auto;flex:0 0 auto;
    border-bottom:1px solid var(--line-soft)}
  .cdxBar::-webkit-scrollbar{height:0}
  .cdxScroll{flex:1;overflow-y:auto;padding:14px;display:grid;gap:8px;align-content:start}
  .cdxCard{display:flex;gap:10px;align-items:center;text-align:left;width:100%;
    border:1px solid var(--line-soft);border-radius:14px;padding:10px 12px;
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1));color:var(--txt);
    font-family:inherit}
  .cdxCard:active{border-color:rgba(70,240,144,.45)}
  .cdxCard.locked{opacity:.55}
  .cdxCard .num{font-size:10px;color:var(--txt-mute);width:44px;flex:0 0 auto}
  .cdxCard .dot{width:8px;height:8px;border-radius:4px;flex:0 0 auto}
  .cdxCard .grow{flex:1;min-width:0}
  .cdxCard .nm{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .cdxCard .lb{font-size:10px;color:var(--txt-mute);white-space:nowrap;overflow:hidden;
    text-overflow:ellipsis}
  .cdxNote{font-size:11px;color:var(--txt-dim);line-height:1.55}
  .cdxOv{position:absolute;inset:0;z-index:24;background:rgba(6,8,13,.97);overflow-y:auto;
    padding:14px;display:grid;gap:10px;align-content:start}
  .cdxOvTop{display:flex;gap:10px;align-items:center}
  .cdxOvTop .grow{flex:1;min-width:0;font-size:14px}
  .cdxOvBody{display:grid;gap:10px;justify-items:center}
  .cdxOvBody canvas{background:#070A10;border:1px solid var(--line-soft);border-radius:14px}
  .cdxMeta{font-size:9px;letter-spacing:.16em;text-transform:uppercase;color:var(--txt-mute)}
  .cdxLine{font-size:12px;color:var(--txt-dim);line-height:1.6;max-width:380px;text-align:left}
  .cdxCond{font-size:11px;color:var(--warn);border:1px dashed rgba(255,198,92,.4);
    border-radius:12px;padding:8px 10px;background:rgba(255,198,92,.05);max-width:380px}
  `;
  document.head.appendChild(st);
}

function chapterFrom(value: string | number): number {
  const m = String(value).match(/(\d+)/);
  return m ? Number(m[1]) : 1;
}

function unlockedNow(e: CodexEntry, stats: Record<string, number>): boolean {
  const u = e.unlock;
  if (u.type === 'kills') {
    const need = typeof u.value === 'number' ? u.value : 1;
    return (stats[`kills.family.${e.family}`] ?? 0) >= Math.max(1, need) || (stats['kills.total'] ?? 0) >= 8 * Math.max(1, need);
  }
  if (u.type === 'story') {
    return (stats['campaign.chapter'] ?? 1) >= chapterFrom(u.value);
  }
  if (u.type === 'mode' || u.type === 'archive') {
    const id = String(u.value).replace('mode_', '');
    return (stats[`runs.${id}`] ?? 0) > 0;
  }
  return false;
}

function unlockLabel(e: CodexEntry): string {
  const u = e.unlock;
  if (u.type === 'kills') {
    const need = typeof u.value === 'number' ? u.value : 1;
    return `убить ${Math.max(1, need)} из «${FAMILY_RU[e.family]}»`;
  }
  if (u.type === 'story') return `контур, глава ${chapterFrom(u.value)}`;
  if (u.type === 'mode') return `пройти режим «${String(u.value).replace('mode_', '')}»`;
  return 'побывать в архиве';
}

function drawForm(canvas: HTMLCanvasElement, e: CodexEntry, sil: boolean, tMs: number): void {
  const g = canvas.getContext('2d');
  if (!g) return;

  const w = canvas.clientWidth || 220;
  const h = canvas.clientHeight || 220;
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#070A10';
  g.fillRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.3;
  const n = Math.max(3, Math.round(e.form.symmetry));
  const color = sil ? '#2A3446' : e.color;

  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (e.form.spin * tMs) / 2000;
    const j = 1 + Math.sin(e.id.length * 31 + i * 7) * 0.5 * (e.form.jitter / 100);
    const px = cx + Math.cos(a) * r * j;
    const py = cy + Math.sin(a) * r * j;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.strokeStyle = color;
  g.lineWidth = sil ? 2 : 3;
  g.stroke();

  if (!sil && e.form.spikes > 0) {
    for (let i = 0; i < e.form.spikes; i++) {
      const a = (i / e.form.spikes) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      g.lineTo(cx + Math.cos(a) * r * 1.45, cy + Math.sin(a) * r * 1.45);
      g.stroke();
    }
  }

  if (!sil) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(cx, cy, 6, 0, Math.PI * 2);
    g.fill();
  }
}

export function mountCodex(host: HTMLElement, deps: CodexDeps): { open(): void; close(): void } {
  injectStyle();

  let fam: Family | 'all' = 'all';
  let raf = 0;

  function stats(): Record<string, number> {
    return getRepo().state.stats ?? {};
  }

  function render(): void {
    const st = stats();
    const list = CODEX.filter((e) => (fam === 'all' ? true : e.family === fam));
    const opened = CODEX.filter((e) => unlockedNow(e, st)).length;

    const chips: (Family | 'all')[] = ['all', ...FAMILY_ORDER];
    const bar = chips
      .map((f) => {
        const label =
          f === 'all'
            ? `все · ${CODEX.length}`
            : `${FAMILY_RU[f]} · ${CODEX.filter((e) => e.family === f).length}`;
        return `<button class="cdxBtn ${fam === f ? 'on' : ''}" data-fam="${f}">${label}</button>`;
      })
      .join('');

    const rows = list
      .map((e) => {
        const open = unlockedNow(e, st);
        const sub = open ? FAMILY_RU[e.family] : unlockLabel(e);
        return `<button class="cdxCard ${open ? '' : 'locked'}" data-open="${e.id}">
          <span class="num">${e.number}</span>
          <span class="dot" style="background:${open ? e.color : '#2A3446'}"></span>
          <span class="grow">
            <span class="nm">${open ? e.title : 'заперто'}</span>
            <span class="lb">${sub}</span>
          </span>
          <span class="lb">›</span>
        </button>`;
      })
      .join('');

    host.innerHTML = `
      <div class="cdxRoot">
        <div class="cdxTop">
          <div class="grow">
            <div class="ttl">Опись</div>
            <div class="sub">открыто ${opened} из ${CODEX.length}</div>
          </div>
          <button class="cdxBtn bad" id="cdxClose">Назад</button>
        </div>
        <div class="cdxBar">${bar}</div>
        <div class="cdxScroll">
          <div class="cdxNote">каждая запись открывается действием. у запертой видно только условие и силуэт.</div>
          ${rows || '<div class="cdxNote">записей нет</div>'}
        </div>
      </div>`;

    host.querySelector<HTMLButtonElement>('#cdxClose')?.addEventListener('click', () => deps.onClose());

    host.querySelectorAll<HTMLButtonElement>('[data-fam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        fam = (btn.dataset.fam ?? 'all') as Family | 'all';
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.open ?? '';
        const entry = CODEX.find((e) => e.id === id);
        if (!entry) return;
        showDetail(entry, unlockedNow(entry, st));
      });
    });
  }

  function showDetail(e: CodexEntry, open: boolean): void {
    const ov = document.createElement('div');
    ov.className = 'cdxOv';

    ov.innerHTML = `
      <div class="cdxOvTop">
        <div class="grow">${e.number} · ${open ? e.title : 'заперто'}</div>
        <button class="cdxBtn bad" id="cdxBack">Назад</button>
      </div>
      <div class="cdxOvBody">
        <canvas id="cdxForm" width="220" height="220" style="width:220px;height:220px"></canvas>
        <div class="cdxMeta">${FAMILY_RU[e.family]} · ${
      e.kind === 'boss' ? 'надзиратель' : 'сущность'
    }</div>
        ${
          open
            ? `<div class="cdxLine">${e.lines[0]}</div><div class="cdxLine">${e.lines[1]}</div>`
            : `<div class="cdxCond">${unlockLabel(e)}</div>
               <div class="cdxLine">силуэт указан без описания: так задумано.</div>`
        }
      </div>`;

    host.appendChild(ov);

    ov.querySelector<HTMLButtonElement>('#cdxBack')?.addEventListener('click', () => {
      window.cancelAnimationFrame(raf);
      ov.remove();
    });

    const canvas = ov.querySelector<HTMLCanvasElement>('#cdxForm');
    if (!canvas) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(220 * dpr);
    canvas.height = Math.floor(220 * dpr);
    canvas.style.width = '220px';
    canvas.style.height = '220px';
    const g = canvas.getContext('2d');
    if (g) g.setTransform(dpr, 0, 0, dpr, 0, 0);

    window.cancelAnimationFrame(raf);
    const loop = (now: number): void => {
      if (!canvas.isConnected) return;
      drawForm(canvas, e, !open, now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }

  return {
    open(): void {
      host.hidden = false;
      render();
    },
    close(): void {
      window.cancelAnimationFrame(raf);
      host.hidden = true;
      host.innerHTML = '';
    },
  };
}
