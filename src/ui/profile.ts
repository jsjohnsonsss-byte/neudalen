import { HEROES, PALETTES, STATUS_BY_ID, PACK } from '../sim/content';
import {
  COSMETICS, COSMETIC_BY_ID, RARITY_COLOR, RARITY_LABEL, SHOWCASE_MAX,
  SLOT_HINT, SLOT_LABEL, SLOT_ORDER, colorOf, equippedDef, labelOf,
  type CosmeticDef, type CosmeticSlot, type Equipped,
} from '../sim/cosmetics';
import { drawAura, drawPose, drawPet, drawTrail } from '../render/cosmetics';
import { drawRig } from '../render/rig';
import { getSprite } from '../render/sprites';
import { LIGHTING, drawStage } from '../render/stage';
import { CosmeticStore } from '../store/cosmeticStore';
import { getRepo } from '../store';
import type { HeroDef, PaletteDef, StatusDef } from '../sim/types';

export interface ProfileDeps {
  heroId: string;
  onClose(): void;
}

const FALLBACK: PaletteDef = { id: 'ash', main: '#8494A9', accent: '#E8EEF6', dark: '#121A26' };

const RANK_COLOR: string[] = [
  '#8494A9', '#8494A9', '#46F090', '#6C8CFF', '#3FD1C1',
  '#FFE066', '#7BD66A', '#FF9F3D', '#FF4D7E', '#FFC65C', '#E8EEF6',
];

function rankColor(rank: number): string {
  return RANK_COLOR[Math.max(1, Math.min(10, rank))] ?? '#8494A9';
}

function paletteOf(id: string): PaletteDef {
  return PALETTES.find((p) => p.id === id) ?? FALLBACK;
}

function spriteFor(id: string): HTMLImageElement | null {
  const mode = PACK?.spriteMode?.[id];
  const url = PACK?.sprites?.[id];
  if (mode !== 'uploaded' || !url) return null;
  return getSprite(url);
}

function injectStyle(): void {
  if (document.getElementById('profStyle')) return;
  const st = document.createElement('style');
  st.id = 'profStyle';
  st.textContent = `
  .profRoot{position:absolute;inset:0;z-index:19;background:var(--bg-0);color:var(--txt);
    font-family:var(--font-ui);display:flex;flex-direction:column;overflow:hidden}
  .profTop{padding:calc(10px + env(safe-area-inset-top)) 14px 10px;
    border-bottom:1px solid var(--line-soft);display:flex;gap:10px;align-items:center;flex:0 0 auto}
  .profTop .grow{flex:1;min-width:0}
  .profTop .ttl{font-size:15px;letter-spacing:.12em}
  .profTop .sub{font-size:10px;color:var(--txt-mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .profBtn{min-height:38px;padding:0 13px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .profBtn.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12);color:#EAFBF1}
  .profBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .profBtn[disabled]{opacity:.35}
  .profStage{position:relative;height:236px;flex:0 0 auto;overflow:hidden;
    border-bottom:1px solid var(--line-soft);background:#070A10}
  .profStage canvas{width:100%;height:100%;display:block}
  .profMark{position:absolute;left:14px;top:10px;font-size:9px;letter-spacing:.18em;
    text-transform:uppercase;color:var(--txt-mute);pointer-events:none}
  .profChips{display:flex;gap:6px;flex-wrap:wrap;padding:8px 14px 0;flex:0 0 auto}
  .profChip{font-size:10px;padding:4px 9px;border-radius:10px;border:1px solid var(--line-soft);
    background:rgba(12,17,25,.8);color:var(--txt-mute)}
  .profChip.act{color:var(--ok);border-color:rgba(70,240,144,.4)}
  .profSlots{display:flex;gap:6px;padding:8px 14px;overflow-x:auto;flex:0 0 auto;
    border-bottom:1px solid var(--line-soft)}
  .profSlots::-webkit-scrollbar{height:0}
  .profScroll{flex:1 1 auto;min-height:0;overflow-y:auto;padding:14px;display:grid;gap:10px;
    align-content:start}
  .profSec{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--txt-mute);
    display:flex;align-items:center;gap:10px;margin-top:4px}
  .profSec::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
  .profNote{font-size:11px;color:var(--txt-dim);line-height:1.55}
  .profRow{display:flex;gap:10px;align-items:center;border:1px solid var(--line-soft);
    border-radius:14px;padding:10px 12px;background:linear-gradient(180deg,var(--bg-2),var(--bg-1))}
  .profRow .grow{flex:1;min-width:0}
  .profRow .nm{font-size:13px}
  .profRow .ds{font-size:10px;color:var(--txt-mute);line-height:1.4}
  .profRow .rar{font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:var(--txt-mute)}
  .profRow .sw{width:10px;height:10px;border-radius:5px;flex:0 0 auto}
  .profToast{position:fixed;left:14px;right:14px;bottom:16px;z-index:26;padding:10px 12px;
    border-radius:14px;font-size:12px;background:var(--bg-1);border:1px solid var(--line)}
  .profToast.bad{border-color:rgba(255,77,126,.55);color:var(--bad)}
  `;
  document.head.appendChild(st);
}

export function mountProfile(host: HTMLElement, deps: ProfileDeps): { open(): void; close(): void } {
  injectStyle();

  const store = new CosmeticStore();
  let slot: CosmeticSlot = 'aura';
  let pickIndex: number | null = null;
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

  function claimedStatuses(): StatusDef[] {
    const ids = getRepo().state.prog.statuses ?? [];
    const out: StatusDef[] = [];
    for (const id of ids) {
      const def = STATUS_BY_ID.get(id);
      if (def) out.push(def);
    }
    return out.sort((a, b) => a.rank - b.rank || a.index - b.index);
  }

  function letter(name: string): string {
    const t = name.trim();
    return t.length > 0 ? t.charAt(0).toUpperCase() : '·';
  }

  function emblem(g: CanvasRenderingContext2D, x: number, y: number, size: number, ch: string, color: string, on: boolean): void {
    g.globalAlpha = on ? 0.95 : 0.26;
    g.fillStyle = 'rgba(12,17,25,.92)';
    g.fillRect(x - size / 2, y - size / 2, size, size);
    g.globalAlpha = on ? 0.9 : 0.24;
    g.strokeStyle = color;
    g.lineWidth = 1.4;
    g.strokeRect(x - size / 2 + 0.5, y - size / 2 + 0.5, size - 1, size - 1);
    g.globalAlpha = on ? 1 : 0.32;
    g.fillStyle = color;
    g.font = `700 ${Math.round(size * 0.46)}px ui-monospace, monospace`;
    g.textAlign = 'center';
    g.fillText(ch, x, y + size * 0.17);
    g.textAlign = 'start';
    g.globalAlpha = 1;
  }

  function paintStage(canvas: HTMLCanvasElement, tMs: number): void {
    const g = canvas.getContext('2d');
    if (!g) return;

    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || 236;
    g.clearRect(0, 0, w, h);

    const L = LIGHTING.profile;
    const eq: Equipped = store.equipped();
    const hh = hero();
    const pal = paletteOf(hh?.rig.palette ?? 'void');

    const floorY = Math.round(h * L.floorY);
    const figureH = h * L.figureH;

    drawStage(g, {
      w,
      h,
      light: L,
      floorY,
      figureH,
      nick: eq.nameplate ? getRepo().state.player.nick : '',
      drawBackFx: (ctx, cx, fy) => {
        drawTrail(ctx, equippedDef(eq, 'trail'), cx, fy + 12, 0.8, 0.6, tMs, 1);
        drawAura(ctx, equippedDef(eq, 'aura'), cx, fy - figureH * 0.55, tMs, 1);
      },
      drawFigure: (ctx, cx, fy, scale) => {
        const img = hh ? spriteFor(hh.id) : null;
        if (img) {
          const size = 62 * scale;
          ctx.drawImage(img, cx - size / 2, fy - size, size, size);
          return;
        }
        if (hh) {
          drawRig(ctx, hh.rig, pal, {
            x: cx,
            y: fy,
            scale,
            tMs,
            moving: false,
            alpha: 1,
            flash: 0,
          });
        }
      },
      drawFrontFx: (ctx, cx, fy) => {
        drawPet(ctx, equippedDef(eq, 'pet'), cx, fy - figureH * 0.6, tMs, 1);
        drawPose(ctx, equippedDef(eq, 'pose'), cx, fy - figureH * 0.35, tMs);
      },
    });

    const show = store.showcase();
    const step = 38;
    const startX = w / 2 - ((SHOWCASE_MAX - 1) * step) / 2;
    const ey = h - 14;
    for (let i = 0; i < SHOWCASE_MAX; i++) {
      const s = show[i];
      const x = startX + i * step;
      if (!s || !s.id) {
        emblem(g, x, ey, 22, '·', '#1E2A3A', false);
        continue;
      }
      if (s.kind === 'status') {
        const def = STATUS_BY_ID.get(s.id);
        emblem(g, x, ey, 22, def ? letter(def.name) : '?', def ? rankColor(def.rank) : '#1E2A3A', true);
      } else {
        const def = COSMETIC_BY_ID.get(s.id) ?? null;
        emblem(g, x, ey, 22, labelOf(def), colorOf(def), true);
      }
    }
  }

  function showcaseHtml(): string {
    const show = store.showcase();
    const statuses = claimedStatuses();
    const owned = store.owned();

    if (pickIndex !== null) {
      const statusList = statuses
        .map(
          (s) => `<button class="profRow" data-pick-status="${s.id}">
            <span class="sw" style="background:${rankColor(s.rank)}"></span>
            <span class="grow"><span class="nm">${s.name}</span><span class="ds">статус · ранг ${s.rank}</span></span>
          </button>`
        )
        .join('');

      const cosList = owned
        .map((id) => COSMETIC_BY_ID.get(id))
        .filter((d): d is CosmeticDef => !!d)
        .map(
          (d) => `<button class="profRow" data-pick-cos="${d.id}">
            <span class="sw" style="background:${colorOf(d)}"></span>
            <span class="grow"><span class="nm">${d.name}</span>
            <span class="ds">${SLOT_LABEL[d.slot]} · ${RARITY_LABEL[d.rarity]}</span></span>
          </button>`
        )
        .join('');

      return `
        <div class="profSec">экспонат в слот ${pickIndex + 1}</div>
        <button class="profBtn bad" id="pickCancel">Отмена</button>
        ${statuses.length ? '<div class="profNote">статусы из заслуг</div>' : ''}
        ${statusList}
        ${owned.length ? '<div class="profNote">косметика из описи</div>' : ''}
        ${cosList}
        ${statuses.length === 0 && owned.length === 0 ? '<div class="profNote">пока нечего показывать</div>' : ''}`;
    }

    const rows = show
      .map((s, i) => {
        let title = 'пусто';
        let sub = 'статус или предмет из описи';
        let color = '#1E2A3A';
        if (s.id) {
          if (s.kind === 'status') {
            const def = STATUS_BY_ID.get(s.id);
            title = def ? def.name : s.id;
            sub = def ? `статус · ранг ${def.rank}` : 'статус утерян';
            color = def ? rankColor(def.rank) : '#1E2A3A';
          } else {
            const def = COSMETIC_BY_ID.get(s.id) ?? null;
            title = def ? def.name : s.id;
            sub = def ? `${SLOT_LABEL[def.slot]} · ${RARITY_LABEL[def.rarity]}` : 'предмет утерян';
            color = colorOf(def);
          }
        }
        return `<div class="profRow">
          <span class="sw" style="background:${color}"></span>
          <span class="grow"><span class="nm">${i + 1}. ${title}</span><span class="ds">${sub}</span></span>
          ${
            s.id
              ? `<button class="profBtn bad" data-clear="${i}">Убрать</button>`
              : `<button class="profBtn on" data-pick="${i}">Выбрать</button>`
          }
        </div>`;
      })
      .join('');

    return `<div class="profSec">витрина · ${store.showcaseCount()} из ${SHOWCASE_MAX}</div>
      <div class="profNote">три слота видят другие.</div>${rows}`;
  }

  function render(): void {
    const repo = getRepo();
    const me = repo.state.player;
    const eq = store.equipped();
    const owned = store.owned();
    const hh = hero();

    const showChips = store
      .showcase()
      .map((s, i) => {
        if (!s.id) return `<span class="profChip">${i + 1}: пусто</span>`;
        if (s.kind === 'status') {
          const def = STATUS_BY_ID.get(s.id);
          return `<span class="profChip act">${i + 1}: ${def ? def.name : '?'}</span>`;
        }
        const def = COSMETIC_BY_ID.get(s.id);
        return `<span class="profChip act">${i + 1}: ${def ? def.name : '?'}</span>`;
      })
      .join('');

    const slotBtns = SLOT_ORDER.map((s) => {
      const def = equippedDef(eq, s);
      return `<button class="profBtn ${slot === s ? 'on' : ''}" data-slot="${s}">${SLOT_LABEL[s]}${
        def ? ' •' : ''
      }</button>`;
    }).join('');

    const list = pickIndex === null ? COSMETICS.filter((c) => c.slot === slot) : [];
    const rows = list
      .map((c: CosmeticDef) => {
        const have = owned.includes(c.id);
        const on = eq[slot] === c.id;
        return `<div class="profRow">
          <span class="sw" style="background:${colorOf(c)}"></span>
          <span class="grow">
            <span class="rar">${RARITY_LABEL[c.rarity]}${c.maxSupply !== null ? ` · тираж ${c.maxSupply}` : ''}</span>
            <span class="nm">${c.name}</span>
            <span class="ds">${c.lore[0]}<br>${c.lore[1]}</span>
          </span>
          ${
            on
              ? `<button class="profBtn bad" data-off="1">Снять</button>`
              : `<button class="profBtn ${have ? 'on' : ''}" data-on="${c.id}" ${have ? '' : 'disabled'}>${
                  have ? 'Надеть' : 'нет'
                }</button>`
          }
        </div>`;
      })
      .join('');

    host.innerHTML = `
      <div class="profRoot">
        <div class="profTop">
          <div class="grow">
            <div class="ttl">Профиль</div>
            <div class="sub">${me.nick} · ${me.code} · надето ${store.count()}/${SLOT_ORDER.length}</div>
          </div>
          <button class="profBtn bad" id="profClose">Назад</button>
        </div>

        <div class="profStage">
          <div class="profMark">под светом</div>
          <canvas id="stage"></canvas>
        </div>

        <div class="profChips">${showChips}</div>
        ${pickIndex === null ? `<div class="profSlots">${slotBtns}</div>` : ''}

        <div class="profScroll">
          ${
            pickIndex === null
              ? `<div class="profSec">слот «${SLOT_LABEL[slot]}»</div>
                 <div class="profNote">${SLOT_HINT[slot]} · открыто ${owned.length} из ${COSMETICS.length} · ${
                  hh ? hh.name : 'носитель'
                }</div>`
              : ''
          }
          ${showcaseHtml()}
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
        pickIndex = null;
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-on]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = store.equip(slot, btn.dataset.on ?? '');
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

    host.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pickIndex = Number(btn.dataset.pick ?? '0');
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-clear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.setShowcase(Number(btn.dataset.clear ?? '0'), null);
        render();
      });
    });

    host.querySelector<HTMLButtonElement>('#pickCancel')?.addEventListener('click', () => {
      pickIndex = null;
      render();
    });

    host.querySelectorAll<HTMLButtonElement>('[data-pick-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (pickIndex === null) return;
        const res = store.setShowcase(pickIndex, { kind: 'status', id: btn.dataset.pickStatus ?? '' });
        if (!res.ok) flash(res.reason ?? 'не вышло');
        pickIndex = null;
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-pick-cos]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (pickIndex === null) return;
        const res = store.setShowcase(pickIndex, { kind: 'cosmetic', id: btn.dataset.pickCos ?? '' });
        if (!res.ok) flash(res.reason ?? 'не вышло');
        pickIndex = null;
        render();
      });
    });

    void RARITY_COLOR;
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
