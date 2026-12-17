import { HEROES, PALETTES } from '../sim/content';
import {
  COSMETICS, COSMETIC_BY_ID, SLOT_HINT, SLOT_LABEL, SLOT_ORDER,
  bySlot, equippedDef,
  type CosmeticDef, type CosmeticSlot, type Equipped,
} from '../sim/cosmetics';
import { drawAura, drawPose, drawPet, drawTrail } from '../render/cosmetics';
import { drawRig } from '../render/rig';
import { CosmeticStore } from '../store/cosmeticStore';
import { getRepo } from '../store';
import type { HeroDef, PaletteDef } from '../sim/types';

export interface ProfileDeps {
  heroId: string;
  onClose(): void;
}

const FALLBACK: PaletteDef = { id: 'ash', main: '#9AA7B8', accent: '#E6EDF3', dark: '#1B2233' };

function paletteOf(id: string): PaletteDef {
  return PALETTES.find((p) => p.id === id) ?? FALLBACK;
}

function injectStyle(): void {
  if (document.getElementById('profStyle')) return;
  const st = document.createElement('style');
  st.id = 'profStyle';
  st.textContent = `
  .profRoot { position:absolute; inset:0; z-index:19; background:var(--bg-base,#0B0E14);
    color:var(--text-primary,#E6EDF3); font-family: ui-monospace, monospace;
    display:flex; flex-direction:column; overflow:hidden; }
  .profTop { padding:calc(10px + env(safe-area-inset-top)) 12px 10px;
    border-bottom:1px solid var(--stroke-soft,#1B2233); display:flex; gap:10px; align-items:center; }
  .profTop .grow { flex:1; font-size:13px; letter-spacing:.06em; }
  .profBtn { min-height:40px; padding:0 12px; border-radius:8px; border:1px solid var(--stroke-base,#2A3446);
    background:var(--bg-panel,#121826); color:var(--text-primary,#E6EDF3); font-family:inherit; font-size:12px; }
  .profBtn.on { border-color:rgba(57,255,136,.55); background:rgba(57,255,136,.1); }
  .profBtn.bad { border-color:rgba(255,46,136,.45); }
  .profBtn[disabled] { opacity:.35; }
  .profStage { position:relative; height:250px; flex:0 0 auto;
    background: radial-gradient(120% 80% at 50% 0%, #16202F 0%, rgba(11,14,20,0) 65%); }
  .profStage canvas { width:100%; height:100%; display:block; }
  .profChips { display:flex; gap:6px; justify-content:center; flex-wrap:wrap; padding:8px 12px; }
  .profChip { font-size:10px; padding:4px 8px; border-radius:5px; border:1px solid var(--stroke-soft,#1B2233);
    background:rgba(18,24,38,.8); color:var(--text-dim,#8C97A8); }
  .profChip.act { color:#39FF88; border-color:rgba(57,255,136,.4); }
  .profSlots { display:flex; gap:6px; padding:8px 12px; overflow-x:auto; border-bottom:1px solid var(--stroke-soft,#1B2233); }
  .profScroll { flex:1; overflow-y:auto; padding:12px; display:grid; gap:8px; align-content:start; }
  .profRow { display:flex; gap:8px; align-items:center; border:1px solid var(--stroke-soft,#1B2233);
    border-radius:8px; padding:8px 10px; background:var(--bg-field,#0F1420); }
  .profRow .grow { flex:1; }
  .profRow .nm { font-size:12px; }
  .profRow .ds { font-size:10px; color:var(--text-dim,#8C97A8); line-height:1.4; }
  .profRow .rar { font-size:9px; letter-spacing:.12em; text-transform:uppercase; color:var(--text-dim,#8C97A8); }
  .profNote { font-size:11px; color:var(--text-dim,#8C97A8); line-height:1.5; }
  .profToast { position:fixed; left:12px; right:12px; bottom:14px; z-index:26; padding:10px 12px;
    border-radius:8px; font-size:12px; background:var(--bg-panel,#121826); border:1px solid var(--stroke-base,#2A3446); }
  .profToast.bad { border-color:rgba(255,46,136,.55); color:#FF2E88; }
  `;
  document.head.appendChild(st);
}

export function mountProfile(
  host: HTMLElement,
  deps: ProfileDeps
): { open(): void; close(): void } {
  injectStyle();

  const store = new CosmeticStore();
  let slot: CosmeticSlot = 'aura';
  let toast: string | null = null;
  let timer = 0;
  let raf = 0;

  function flash(text: string): void {
    toast = text;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      toast = null;
      render();
    }, 2400);
  }

  function hero(): HeroDef | null {
    return HEROES.find((hh) => hh.id === deps.heroId) ?? null;
  }

  function paintStage(canvas: HTMLCanvasElement, tMs: number): void {
    const g = canvas.getContext('2d');
    if (!g) return;
    const w = canvas.width;
    const h = canvas.height;
    g.clearRect(0, 0, w, h);

    const eq: Equipped = store.equipped();
    const cx = w / 2;
    const floorY = h * 0.82;

    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(57,255,136,0.06)');
    grad.addColorStop(1, 'rgba(11,14,20,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    g.globalAlpha = 0.10;
    const beam = g.createLinearGradient(cx, 0, cx, floorY);
    beam.addColorStop(0, 'rgba(230,237,243,0.9)');
    beam.addColorStop(1, 'rgba(230,237,243,0)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(cx - 26, 0);
    g.lineTo(cx + 26, 0);
    g.lineTo(cx + 92, floorY);
    g.lineTo(cx - 92, floorY);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;

    g.strokeStyle = 'rgba(42,52,70,0.9)';
    g.lineWidth = 1;
    g.beginPath();
    g.ellipse(cx, floorY, 96, 22, 0, 0, Math.PI * 2);
    g.stroke();

    g.fillStyle = 'rgba(57,255,136,0.05)';
    g.beginPath();
    g.ellipse(cx, floorY, 78, 17, 0, 0, Math.PI * 2);
    g.fill();

    const hh = hero();
    const pal = paletteOf(hh?.rig.palette ?? 'void');
    const scale = 3.4;

    drawTrail(g, equippedDef(eq, 'trail'), cx, floorY + 40, 0.8, 0.6, tMs, 1);
    drawAura(g, equippedDef(eq, 'aura'), cx, floorY - 70, tMs, 1);

    if (hh) {
      drawRig(g, hh.rig, pal, {
        x: cx,
        y: floorY - 24,
        scale,
        tMs,
        moving: false,
        alpha: 1,
        flash: 0,
      });
    }

    drawPet(g, equippedDef(eq, 'pet'), cx, floorY - 70, tMs, 1);
    drawPose(g, equippedDef(eq, 'pose'), cx, floorY - 40, tMs);

    const plate = equippedDef(eq, 'nameplate');
    if (plate) {
      const color = typeof plate.params.color === 'string' ? plate.params.color : '#9AA7B8';
      g.globalAlpha = 0.95;
      g.fillStyle = color;
      g.font = '600 12px ui-monospace, monospace';
      g.textAlign = 'center';
      const nick = getRepo().state.player.nick;
      g.fillText(nick, cx, floorY + 34);
      g.globalAlpha = 0.4;
      g.strokeStyle = color;
      g.strokeRect(cx - 52, floorY + 22, 104, 18);
      g.globalAlpha = 1;
      g.textAlign = 'start';
    }
  }

  function render(): void {
    const repo = getRepo();
    const me = repo.state.player;
    const eq = store.equipped();
    const owned = store.owned();
    const hh = hero();

    const chips = SLOT_ORDER.map((s) => {
      const def = equippedDef(eq, s);
      return `<span class="profChip ${def ? 'act' : ''}">${SLOT_LABEL[s]}: ${def ? def.name : '—'}</span>`;
    }).join('');

    const slotBtns = SLOT_ORDER.map(
      (s) => `<button class="profBtn ${slot === s ? 'on' : ''}" data-slot="${s}">${SLOT_LABEL[s]}</button>`
    ).join('');

    const list = bySlot(slot);
    const rows = list
      .map((c: CosmeticDef) => {
        const have = owned.includes(c.id);
        const on = eq[slot] === c.id;
        return `<div class="profRow">
          <div class="grow">
            <div class="rar">${c.rarity}${c.maxSupply !== null ? ` · тираж ${c.maxSupply}` : ''}</div>
            <div class="nm">${c.name}</div>
            <div class="ds">${c.lore[0]}</div>
          </div>
          ${
            on
              ? `<button class="profBtn bad" data-off="1">Снять</button>`
              : `<button class="profBtn ${have ? 'on' : ''}" data-on="${c.id}" ${
                  have ? '' : 'disabled'
                }>${have ? 'Надеть' : 'нет'}</button>`
          }
        </div>`;
      })
      .join('');

    host.innerHTML = `
      <div class="profRoot">
        <div class="profTop">
          <div class="grow">Профиль · ${me.nick} · ${me.code} · надето ${store.count()}/${SLOT_ORDER.length}</div>
          <button class="profBtn bad" id="profClose">Назад</button>
        </div>
        <div class="profStage"><canvas id="stage"></canvas></div>
        <div class="profChips">${chips}</div>
        <div class="profSlots">${slotBtns}</div>
        <div class="profScroll">
          <div class="profNote">${SLOT_HINT[slot]} · открыто предметов: ${owned.length} из ${COSMETICS.length} · ${
            hh ? hh.name : 'носитель'
          }</div>
          ${rows}
        </div>
        ${toast ? `<div class="profToast bad">${toast}</div>` : ''}
      </div>`;

    const canvas = host.querySelector<HTMLCanvasElement>('#stage');
    if (canvas) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(canvas.clientWidth * dpr);
      canvas.height = Math.floor(canvas.clientHeight * dpr);
      const g = canvas.getContext('2d');
      if (g) g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    host.querySelector<HTMLButtonElement>('#profClose')?.addEventListener('click', () => deps.onClose());

    host.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        slot = (btn.dataset.slot ?? 'aura') as CosmeticSlot;
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-on]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.on ?? '';
        const res = store.equip(slot, id);
        if (!res.ok) flash(res.reason ?? 'не вышло');
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-off]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.unequip(slot);
        render();
      });
    });

    void COSMETIC_BY_ID;
    void repo;
  }

  function loop(now: number): void {
    const canvas = host.querySelector<HTMLCanvasElement>('#stage');
    if (canvas) paintStage(canvas, now);
    raf = requestAnimationFrame(loop);
  }

  return {
    open(): void {
      host.hidden = false;
      render();
      window.cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    },
    close(): void {
      window.cancelAnimationFrame(raf);
      host.hidden = true;
      host.innerHTML = '';
    },
  };
}
