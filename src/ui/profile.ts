import { HEROES, PALETTES, PACK, STATUS_BY_ID } from '../sim/content';
import {
  COSMETICS, COSMETIC_BY_ID, RARITY_LABEL, SHOWCASE_MAX,
  SLOT_HINT, SLOT_LABEL, SLOT_ORDER, colorOf, equippedDef, labelOf,
  type CosmeticDef, type CosmeticSlot, type Equipped,
} from '../sim/cosmetics';
import { drawAura, drawPose, drawPet, drawTrail } from '../render/cosmetics';
import { drawRig } from '../render/rig';
import { getSprite } from '../render/sprites';
import {
  LIGHTING, drawStage, loadStageTransform, type StageTransform,
} from '../render/stage';
import { loadLayerOrder, type LayerOrder } from '../render/layers';
import { loadLightFx, type LightFxParams } from '../render/lightFx';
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
  .profStage{position:relative;height:240px;flex:0 0 auto;overflow:hidden;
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
  .profCard{border:1px solid var(--line);border-radius:18px;padding:12px;
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1));display:grid;gap:10px}
  .profCardHead{display:flex;gap:10px;align-items:center}
  .profAvatar{width:56px;height:56px;border-radius:16px;overflow:hidden;flex:0 0 auto;
    background:#0A1018;border:1px solid var(--line-soft)}
  .profAvatar canvas{width:56px;height:56px;display:block}
  .profCardHead .grow{flex:1;min-width:0}
  .profCardHead .nm{font-size:15px}
  .profCardHead .cd{font-size:10px;color:var(--txt-mute)}
  .profModal{position:absolute;inset:0;z-index:24;background:rgba(6,8,13,.97);
    overflow-y:auto;padding:14px;display:grid;gap:10px;align-content:start}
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
  let view: 'edit' | 'card' = 'edit';
  let modalOpen = false;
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

  function topStatus(): StatusDef | null {
    const list = claimedStatuses();
    return list.length > 0 ? list[list.length - 1]! : null;
  }

  function paintStage(canvas: HTMLCanvasElement, tMs: number): void {
    const g = canvas.getContext('2d');
    if (!g) return;

    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || 240;
    g.clearRect(0, 0, w, h);

    const L = LIGHTING.profile;
    const tr: StageTransform = loadStageTransform();
    const layers: LayerOrder = loadLayerOrder();
    const fx: LightFxParams = loadLightFx();
    const eq: Equipped = store.equipped();
    const hh = hero();
    const pal = paletteOf(hh?.rig.palette ?? 'void');

    const floorY = Math.round(h * L.floorY);
    const figureH = h * L.figureH * tr.scale;

    drawStage(g, {
      w,
      h,
      light: L,
      floorY,
      figureH,
      transform: tr,
      layers,
      lightFx: fx,
      nick: equippedDef(eq, 'nameplate') ? getRepo().state.player.nick : '',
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

      g.globalAlpha = 0.28;
      g.fillStyle = '#0C1119';
      g.fillRect(x - 11, ey - 11, 22, 22);
      g.globalAlpha = 0.35;
      g.strokeStyle = '#1E2A3A';
      g.lineWidth = 1.4;
      g.strokeRect(x - 10.5, ey - 10.5, 21, 21);

      if (s && s.id) {
        let col = '#46F090';
        let ch = '·';
        if (s.kind === 'status') {
          const def = STATUS_BY_ID.get(s.id);
          col = def ? rankColor(def.rank) : '#8494A9';
          ch = def ? def.name.charAt(0).toUpperCase() : '?';
        } else {
          const def = COSMETIC_BY_ID.get(s.id) ?? null;
          col = colorOf(def);
          ch = labelOf(def);
        }
        g.globalAlpha = 1;
        g.fillStyle = col;
        g.font = '700 11px ui-monospace, monospace';
        g.textAlign = 'center';
        g.fillText(ch, x, ey + 4);
        g.textAlign = 'start';
      }
      g.globalAlpha = 1;
    }
  }

  function paintAvatar(canvas: HTMLCanvasElement, hh: HeroDef | null, tMs: number): void {
    const g = canvas.getContext('2d');
    if (!g) return;
    const w = 56;
    const h = 56;
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#0A1018';
    g.fillRect(0, 0, w, h);
    if (!hh) return;

    const img = spriteFor(hh.id);
    if (img) {
      g.drawImage(img, 2, 2, w - 4, h - 4);
      return;
    }
    drawRig(g, hh.rig, paletteOf(hh.rig.palette), {
      x: w / 2,
      y: h * 0.82,
      scale: 0.72,
      tMs,
      moving: false,
      alpha: 1,
      flash: 0,
    });
  }

  function cardHtml(): string {
    const repo = getRepo();
    const me = repo.state.player;
    const hh = hero();
    const st = topStatus();
    const show = store.showcase();
    const stats = repo.state.stats ?? {};

    const chips = show
      .filter((s) => s.id)
      .map((s) => {
        if (s.kind === 'status') {
          const def = STATUS_BY_ID.get(s.id);
          return `<span class="profChip act">${def ? def.name : '?'}</span>`;
        }
        const def = COSMETIC_BY_ID.get(s.id);
        return `<span class="profChip act">${def ? def.name : '?'}</span>`;
      })
      .join('');

    return `<div class="profCard">
      <div class="profCardHead">
        <div class="profAvatar"><canvas data-av="${hh ? hh.id : ''}"></canvas></div>
        <div class="grow">
          <div class="nm">${me.nick}</div>
          <div class="cd">${me.code} · ${hh ? hh.name : 'носитель'}</div>
          <div class="cd">${st ? 'статус: ' + st.name : 'статус не выбран'}</div>
        </div>
      </div>
      <div class="profChips">${chips || '<span class="profChip">витрина пуста</span>'}</div>
      <div class="profChips">
        <span class="profChip">срезов <b>${Math.round(stats['runs.total'] ?? 0)}</b></span>
        <span class="profChip">лучший <b>${Math.round(stats['score.best'] ?? 0)}</b></span>
      </div>
      <div class="profChips">
        <button class="profBtn on" id="profFull">Показать полностью</button>
        <button class="profBtn" id="profEdit">Оформление</button>
      </div>
    </div>`;
  }

  function fullModalHtml(): string {
    const repo = getRepo();
    const me = repo.state.player;
    const hh = hero();
    const eq = store.equipped();
    const show = store.showcase();
    const stats = repo.state.stats ?? {};
    const wallet = repo.wallet();

    const eqRows = SLOT_ORDER.map((s) => {
      const def = equippedDef(eq, s);
      return `<div class="profRow">
        <span class="sw" style="background:${def ? colorOf(def) : '#1E2A3A'}"></span>
        <span class="grow"><span class="nm">${SLOT_LABEL[s]}</span>
        <span class="ds">${def ? def.name : 'не надето'}</span></span>
      </div>`;
    }).join('');

    const showRows = show
      .map((s, i) => {
        if (!s.id) {
          return `<div class="profRow"><span class="grow"><span class="nm">${i + 1}. пусто</span>
            <span class="ds">слот витрины</span></span></div>`;
        }
        if (s.kind === 'status') {
          const def = STATUS_BY_ID.get(s.id);
          return `<div class="profRow"><span class="sw" style="background:${
            def ? rankColor(def.rank) : '#1E2A3A'
          }"></span><span class="grow"><span class="nm">${i + 1}. ${def ? def.name : '?'}</span>
            <span class="ds">статус · ранг ${def ? def.rank : '—'}</span></span></div>`;
        }
        const def = COSMETIC_BY_ID.get(s.id);
        return `<div class="profRow"><span class="sw" style="background:${colorOf(def ?? null)}"></span>
          <span class="grow"><span class="nm">${i + 1}. ${def ? def.name : '?'}</span>
          <span class="ds">${def ? SLOT_LABEL[def.slot] : 'предмет'}</span></span></div>`;
      })
      .join('');

    return `<div class="profSec">профиль игрока</div>
      <div class="profNote">${me.nick} · ${me.code} · создан ${new Date(me.createdAt)
        .toISOString()
        .slice(0, 10)}</div>
      <div class="profSec">носитель</div>
      <div class="profRow"><span class="sw" style="background:${
        hh ? paletteOf(hh.rig.palette).main : '#1E2A3A'
      }"></span><span class="grow"><span class="nm">${hh ? hh.name : '—'}</span>
      <span class="ds">${hh ? hh.archetype + ' · ' + hh.rarity : 'не выбран'}</span></span></div>
      ${hh ? `<div class="profNote">${hh.lore[0]}<br>${hh.lore[1]}</div>` : ''}
      <div class="profSec">опись</div>
      <div class="profChips">
        <span class="profChip">биты ${wallet.bits}</span>
        <span class="profChip">ключи ${wallet.keys}</span>
        <span class="profChip">импульсы ${wallet.impulse}</span>
        <span class="profChip">срезов ${Math.round(stats['runs.total'] ?? 0)}</span>
        <span class="profChip">убито ${Math.round(stats['kills.total'] ?? 0)}</span>
        <span class="profChip">лучший ${Math.round(stats['score.best'] ?? 0)}</span>
      </div>
      <div class="profSec">надето</div>
      ${eqRows}
      <div class="profSec">витрина</div>
      ${showRows}
      <button class="profBtn bad" id="profBack">Закрыть</button>`;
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

      return `<div class="profSec">экспонат в слот ${pickIndex + 1}</div>
        <button class="profBtn bad" id="pickCancel">Отмена</button>
        ${statusList}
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
      <div class="profNote">три слота видят другие. больше — уже свалка.</div>${rows}`;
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

    const body =
      view === 'card'
        ? cardHtml()
        : `<div class="profChips">${showChips}</div>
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
           </div>`;

    host.innerHTML = `
      <div class="profRoot">
        <div class="profTop">
          <div class="grow">
            <div class="ttl">Профиль</div>
            <div class="sub">${me.nick} · ${me.code} · надето ${store.count()}/${SLOT_ORDER.length}</div>
          </div>
          <button class="profBtn ${view === 'card' ? 'on' : ''}" id="profCardView">Карточка</button>
          <button class="profBtn bad" id="profClose">Назад</button>
        </div>

        <div class="profStage">
          <div class="profMark">под светом</div>
          <canvas id="stage"></canvas>
        </div>

        ${body}

        ${toast ? `<div class="profToast bad">${toast}</div>` : ''}
      </div>

      ${modalOpen ? `<div class="profModal" id="profModal">${fullModalHtml()}</div>` : ''}`;

    const canvas = host.querySelector<HTMLCanvasElement>('#stage');
    if (canvas) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(canvas.clientWidth * dpr);
      canvas.height = Math.floor(canvas.clientHeight * dpr);
      const g = canvas.getContext('2d');
      if (g) g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const avCanvas = host.querySelector<HTMLCanvasElement>('[data-av]');
    if (avCanvas) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      avCanvas.width = 56 * dpr;
      avCanvas.height = 56 * dpr;
      avCanvas.style.width = '56px';
      avCanvas.style.height = '56px';
      const g = avCanvas.getContext('2d');
      if (g) g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    host.querySelector<HTMLButtonElement>('#profClose')?.addEventListener('click', () => deps.onClose());

    host.querySelector<HTMLButtonElement>('#profCardView')?.addEventListener('click', () => {
      view = view === 'card' ? 'edit' : 'card';
      pickIndex = null;
      render();
    });

    host.querySelector<HTMLButtonElement>('#profFull')?.addEventListener('click', () => {
      modalOpen = true;
      render();
    });

    host.querySelector<HTMLButtonElement>('#profEdit')?.addEventListener('click', () => {
      view = 'edit';
      modalOpen = false;
      render();
    });

    host.querySelector<HTMLButtonElement>('#profBack')?.addEventListener('click', () => {
      modalOpen = false;
      render();
    });

    host.querySelector<HTMLButtonElement>('#profModal')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        modalOpen = false;
        render();
      }
    });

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
  }

  function loop(now: number): void {
    const canvas = host.querySelector<HTMLCanvasElement>('#stage');
    if (canvas) paintStage(canvas, now);
    const av = host.querySelector<HTMLCanvasElement>('[data-av]');
    if (av) paintAvatar(av, hero(), now);
    raf = requestAnimationFrame(loop);
  }

  return {
    open(): void {
      host.hidden = false;
      view = 'edit';
      modalOpen = false;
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
