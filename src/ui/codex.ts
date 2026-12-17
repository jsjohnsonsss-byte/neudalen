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

const FAMILY_COLOR: Record<Family, string> = {
  malware: '#FF2E88',
  garbage: '#8A7BFF',
  daemons: '#4C7DFF',
  threads: '#39FF88',
  bots: '#E8C46A',
  firewall: '#FF9F3D',
  glitch: '#3FD1C1',
  cryptid: '#9AA7B8',
  admin: '#E6EDF3',
};

function injectStyle(): void {
  if (document.getElementById('cdxStyle')) return;
  const st = document.createElement('style');
  st.id = 'cdxStyle';
  st.textContent = `
  .cdxRoot { position:absolute; inset:0; z-index:18; background:var(--bg-base,#0B0E14);
    color:var(--text-primary,#E6EDF3); font-family: ui-monospace, monospace;
    display:flex; flex-direction:column; }
  .cdxTop { padding:calc(10px + env(safe-area-inset-top)) 12px 10px;
    border-bottom:1px solid var(--stroke-soft,#1B2233); display:flex; gap:10px; align-items:center; }
  .cdxTop .grow { flex:1; font-size:13px; letter-spacing:.06em; }
  .cdxBtn { min-height:40px; padding:0 12px; border-radius:8px; border:1px solid var(--stroke-base,#2A3446);
    background:var(--bg-panel,#121826); color:var(--text-primary,#E6EDF3); font-family:inherit; font-size:12px; }
  .cdxBtn.on { border-color:rgba(57,255,136,.55); background:rgba(57,255,136,.1); }
  .cdxBtn.bad { border-color:rgba(255,46,136,.45); }
  .cdxBar { display:flex; gap:6px; padding:8px 12px; overflow-x:auto;
    border-bottom:1px solid var(--stroke-soft,#1B2233); }
  .cdxScroll { flex:1; overflow-y:auto; padding:12px; display:grid; gap:6px; align-content:start; }
  .cdxItem { display:flex; gap:10px; align-items:center; text-align:left; width:100%;
    border:1px solid var(--stroke-soft,#1B2233); border-radius:8px; padding:8px 10px;
    background:var(--bg-field,#0F1420); color:var(--text-primary,#E6EDF3);
    font-family:inherit; font-size:12px; }
  .cdxItem:active { background:#1A2334; }
  .cdxItem .num { font-size:10px; opacity:.5; width:46px; flex:0 0 auto; }
  .cdxItem .dot { width:8px; height:8px; border-radius:4px; flex:0 0 auto; }
  .cdxItem .grow { flex:1; min-width:0; }
  .cdxItem .ttl { font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .cdxItem .lbl { font-size:10px; opacity:.5; }
  .cdxItem.locked .ttl { opacity:.45; }
  .cdxNote { font-size:11px; color:var(--text-dim,#8C97A8); line-height:1.5; }
  .cdxOv { position:fixed; inset:0; z-index:28; background:rgba(11,14,20,.97); overflow-y:auto;
    display:flex; flex-direction:column; }
  .cdxOvBar { position:sticky; top:0; display:flex; gap:8px; align-items:center;
    padding:calc(10px + env(safe-area-inset-top)) 12px 10px;
    background:var(--bg-base,#0B0E14); border-bottom:1px solid var(--stroke-soft,#1B2233); }
  .cdxOvBar .grow { flex:1; font-size:13px; }
  .cdxDetail { padding:12px; display:grid; gap:10px; justify-items:center; }
  .cdxDetail .line { font-size:11px; color:var(--text-dim,#8C97A8); line-height:1.55; max-width:380px;
    text-align:left; }
  .cdxDetail .meta { font-size:10px; opacity:.55; letter-spacing:.08em; text-transform:uppercase; }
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
    return (stats[`kills.family.${e.family}`] ?? 0) >= Math.max(1, need);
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
    return `убить ${Math.max(1, need)} из семейства «${FAMILY_RU[e.family]}»`;
  }
  if (u.type === 'story') return `контур, глава ${chapterFrom(u.value)}`;
  if (u.type === 'mode') return `пройти режим «${String(u.value).replace('mode_', '')}»`;
  return `побывать в архиве`;
}

function drawForm(
  canvas: HTMLCanvasElement,
  e: CodexEntry,
  sil: boolean,
  tMs: number
): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const w = canvas.width;
  const h = canvas.height;
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#0F1420';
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
    return getRepo().state.stats;
  }

  function render(): void {
    const st = stats();
    const list = CODEX.filter((e) => (fam === 'all' ? true : e.family === fam));
    const opened = CODEX.filter((e) => unlockedNow(e, st)).length;

    const famBtns: (Family | 'all')[] = ['all', ...FAMILY_ORDER];
    const bar = famBtns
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
        return `<button class="cdxItem ${open ? '' : 'locked'}" data-open="${e.id}">
          <span class="num">${e.number}</span>
          <span class="dot" style="background:${open ? e.color : '#2A3446'}"></span>
          <span class="grow">
            <span class="ttl">${open ? e.title : '?'}</span>
            <span class="lbl">${open ? FAMILY_RU[e.family] : unlockLabel(e)}</span>
          </span>
        </button>`;
      })
      .join('');

    host.innerHTML = `
      <div class="cdxRoot">
        <div class="cdxTop">
          <div class="grow">Опись · открыто ${opened} из ${CODEX.length}</div>
          <button class="cdxBtn bad" id="cdxClose">Назад</button>
        </div>
        <div class="cdxBar">${bar}</div>
        <div class="cdxScroll">
          <div class="cdxNote">каждая запись открывается действием. запертые показывают условие.</div>
          ${rows}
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

    void list;
  }

  function showDetail(e: CodexEntry, open: boolean): void {
    const ov = document.createElement('div');
    ov.className = 'cdxOv';

    ov.innerHTML = `
      <div class="cdxOvBar">
        <div class="grow">${e.number} · ${open ? e.title : 'заперто'}</div>
        <button class="cdxBtn bad" id="cdxBack">Назад</button>
      </div>
      <div class="cdxDetail">
        <canvas id="cdxForm" width="220" height="220"
          style="background:#0F1420;border:1px solid #1B2233;border-radius:10px"></canvas>
        <div class="meta">${FAMILY_RU[e.family]} · ${e.kind === 'boss' ? 'надзиратель' : 'сущность'}</div>
        ${
          open
            ? `<div class="line">${e.lines[0]}</div><div class="line">${e.lines[1]}</div>`
            : `<div class="line">запись не открыта: ${unlockLabel(e)}</div><div class="line">силуэт указан без описания.</div>`
        }
      </div>`;

    host.appendChild(ov);
    ov.querySelector<HTMLButtonElement>('#cdxBack')?.addEventListener('click', () => {
      window.cancelAnimationFrame(raf);
      ov.remove();
    });

    const canvas = ov.querySelector<HTMLCanvasElement>('#cdxForm');
    if (!canvas) return;

    window.cancelAnimationFrame(raf);
    const loop = (now: number): void => {
      if (!canvas.isConnected) return;
      drawForm(canvas, e, !open, now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    void FAMILY_COLOR;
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
