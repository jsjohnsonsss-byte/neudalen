import { HEROES, PALETTES, STATUS_BY_ID } from '../sim/content';
import {
  COSMETICS, COSMETIC_BY_ID, RARITY_COLOR, RARITY_LABEL, SHOWCASE_MAX,
  SLOT_HINT, SLOT_LABEL, SLOT_ORDER, colorOf, equippedDef, labelOf,
  type CosmeticDef, type CosmeticSlot, type Equipped, type ShowcaseSlot,
} from '../sim/cosmetics';
import { drawAura, drawPose, drawPet, drawTrail } from '../render/cosmetics';
import { drawRig } from '../render/rig';
import { CosmeticStore } from '../store/cosmeticStore';
import { getRepo } from '../store';
import type { HeroDef, PaletteDef, StatusDef } from '../sim/types';

export interface ProfileDeps {
  heroId: string;
  onClose(): void;
}

const FALLBACK: PaletteDef = { id: 'ash', main: '#9AA7B8', accent: '#E6EDF3', dark: '#1B2233' };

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

function injectStyle(): void {
  if (document.getElementById('profStyle')) return;
  const st = document.createElement('style');
  st.id = 'profStyle';
  st.textContent = `
  .profRoot{position:absolute;inset:0;z-index:19;background:var(--bg-0);color:var(--txt);
    font-family:var(--font-ui);display:flex;flex-direction:column;overflow:hidden}
  .profTop{padding:calc(10px + env(safe-area-inset-top)) 14px 10px;
    border-bottom:1px solid var(--line-soft);display:flex;gap:10px;align-items:center;
    background:linear-gradient(180deg,rgba(18,26,38,.7),transparent)}
  .profTop .grow{flex:1;font-size:12px;letter-spacing:.06em;color:var(--txt-dim)}
  .profBtn{min-height:40px;padding:0 14px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .profBtn.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12);color:#EAFBF1}
  .profBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .profBtn[disabled]{opacity:.35}
  .profStage{position:relative;height:300px;flex:0 0 auto;overflow:hidden;
    background:radial-gradient(110% 70% at 50% 0%, #101B2C 0%, rgba(6,8,13,0) 62%)}
  .profStage canvas{width:100%;height:100%;display:block}
  .profChips{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;padding:6px 14px}
  .profChip{font-size:10px;padding:5px 9px;border-radius:10px;
    border:1px solid var(--line-soft);background:rgba(12,17,25,.8);color:var(--txt-mute)}
  .profChip.act{color:var(--ok);border-color:rgba(70,240,144,.4)}
  .profSlots{display:flex;gap:6px;padding:8px 14px;overflow-x:auto;
    border-bottom:1px solid var(--line-soft)}
  .profSlots::-webkit-scrollbar{height:0}
  .profScroll{flex:1;overflow-y:auto;padding:14px;display:grid;gap:8px;align-content:start}
  .profRow{display:flex;gap:10px;align-items:center;border:1px solid var(--line-soft);
    border-radius:14px;padding:10px 12px;background:linear-gradient(180deg,var(--bg-2),var(--bg-1))}
  .profRow .grow{flex:1;min-width:0}
  .profRow .nm{font-size:13px}
  .profRow .ds{font-size:10px;color:var(--txt-mute);line-height:1.4}
  .profRow .rar{font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:var(--txt-mute)}
  .profRow .sw{width:10px;height:10px;border-radius:5px;flex:0 0 auto}
  .profNote{font-size:11px;color:var(--txt-dim);line-height:1.5}
  .profToast{position:fixed;left:14px;right:14px;bottom:16px;z-index:26;padding:10px 12px;
    border-radius:14px;font-size:12px;background:var(--bg-1);border:1px solid var(--line)}
  .profToast.bad{border-color:rgba(255,77,126,.55);color:var(--bad)}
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

  function drawEmblem(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    ch: string,
    color: string,
    active: boolean
  ): void {
    g.globalAlpha = active ? 0.95 : 0.3;
    g.fillStyle = 'rgba(12,17,25,.92)';
    g.fillRect(x - size / 2, y - size / 2, size, size);

    g.globalAlpha = active ? 0.9 : 0.28;
    g.strokeStyle = color;
    g.lineWidth = 1.4;
    g.strokeRect(x - size / 2 + 0.5, y - size / 2 + 0.5, size - 1, size - 1);

    g.globalAlpha = active ? 1 : 0.35;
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

    // контекст уже масштабирован на DPR — считаем в CSS-пикселях
    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || 300;

    g.clearRect(0, 0, w, h);

    const eq: Equipped = store.equipped();
    const show = store.showcase();
    const cx = w / 2;
    const floorY = h * 0.72;

    const glow = g.createLinearGradient(0, 0, 0, h);
    glow.addColorStop(0, 'rgba(70,240,144,.07)');
    glow.addColorStop(1, 'rgba(6,8,13,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);

    g.globalAlpha = 0.1;
    const beam = g.createLinearGradient(0, 0, 0, floorY);
    beam.addColorStop(0, 'rgba(232,238,246,.9)');
    beam.addColorStop(1, 'rgba(232,238,246,0)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(cx - 24, 0);
    g.lineTo(cx + 24, 0);
    g.lineTo(cx + 84, floorY);
    g.lineTo(cx - 84, floorY);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;

    g.strokeStyle = 'rgba(30,42,58,.95)';
    g.lineWidth = 1;
    g.beginPath();
    g.ellipse(cx, floorY, 88, 19, 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(70,240,144,.05)';
    g.beginPath();
    g.ellipse(cx, floorY, 70, 15, 0, 0, Math.PI * 2);
    g.fill();

    const hh = hero();
    const pal = paletteOf(hh?.rig.palette ?? 'void');

    // бюджет высоты: 52% сцены, фигура ≈ 64 юнита
    const scale = Math.max(1.6, Math.min(2.8, (h * 0.52) / 64));

    drawTrail(g, equippedDef(eq, 'trail'), cx, floorY + 26, 0.8, 0.6, tMs, 1);
    drawAura(g, equippedDef(eq, 'aura'), cx, floorY - 84, tMs, 1);

    if (hh) {
      drawRig(g, hh.rig, pal, {
        x: cx,
        y: floorY - 16,
        scale,
        tMs,
        moving: false,
        alpha: 1,
        flash: 0,
      });
    }

    drawPet(g, equippedDef(eq, 'pet'), cx, floorY - 84, tMs, 1);
    drawPose(g, equippedDef(eq, 'pose'), cx, floorY - 40, tMs);

    const plate = equippedDef(eq, 'nameplate');
    if (plate) {
      const color = colorOf(plate);
      g.globalAlpha = 0.95;
      g.fillStyle = color;
      g.font = '600 12px ui-monospace, monospace';
      g.textAlign = 'center';
      g.fillText(getRepo().state.player.nick, cx, floorY + 32);
      g.globalAlpha = 0.4;
      g.strokeStyle = color;
      g.strokeRect(cx - 50, floorY + 20, 100, 18);
      g.globalAlpha = 1;
      g.textAlign = 'start';
    }

    const step = 44;
    const startX = cx - ((SHOWCASE_MAX - 1) * step) / 2;
    const ey = h - 24;

    for (let i = 0; i < SHOWCASE_MAX; i++) {
      const s = show[i];
      const x = startX + i * step;
      if (!s || !s.id) {
        drawEmblem(g, x, ey, 26, '·', '#1E2A3A', false);
        continue;
      }
      if (s.kind === 'status') {
        const def = STATUS_BY_ID.get(s.id);
        drawEmblem(g, x, ey, 26, def ? letter(def.name) : '?', def ? rankColor(def.rank) : '#1E2A3A', true);
      } else {
        const def = COSMETIC_BY_ID.get(s.id) ?? null;
        drawEmblem(g, x, ey, 26, labelOf(def), colorOf(def), true);
      }
    }
  }

  function showcaseRows(): string {
    const show = store.showcase();
    const statuses = claimedStatuses();
    const owned = store.owned();

    if (pickIndex !== null) {
      const statusList = statuses
        .map(
          (s) => `<button class="profRow" data-pick-status="${s.id}">
            <span class="sw" style="background:${rankColor(s.rank)}"></span>
            <span class="grow"><span class="nm">${s.name}</span>
            <span class="ds">статус · ранг ${s.rank}</span></span>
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
        <div class="profNote">экспонат для слота ${pickIndex + 1} · статусов ${statuses.length} · косметики ${owned.length}</div>
        <button class="profBtn bad" id="pickCancel">Отмена</button>
        ${statusList}
        ${cosList}
        ${statuses.length === 0 && owned.length === 0 ? '<div class="profNote">пока нечего показывать</div>' : ''}`;
    }

    return show
      .map((s, i) => {
        let title = 'пусто';
        let sub = 'выбери статус или предмет';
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
          <span class="grow"><span class="nm">${i + 1}. ${title}</span>
            <span class="ds">${sub}</span></span>
          ${
            s.id
              ? `<button class="profBtn bad" data-clear="${i}">Убрать</button>`
              : `<button class="profBtn on" data-pick="${i}">Выбрать</button>`
          }
        </div>`;
      })
      .join('');
  }

  function render(): void {
    const repo = getRepo();
    const me = repo.state.player;
    const eq = store.equipped();
    const owned = store.owned();
    const hh = hero();
    const show = store.showcase();

    const chips = SLOT_ORDER.map((s) => {
      const def = equippedDef(eq, s);
      return `<span class="profChip ${def ? 'act' : ''}">${SLOT_LABEL[s]}: ${def ? def.name : '—'}</span>`;
    }).join('');

    const showChips = show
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

    const slotBtns = SLOT_ORDER.map(
      (s) => `<button class="profBtn ${slot === s ? 'on' : ''}" data-slot="${s}">${SLOT_LABEL[s]}</button>`
    ).join('');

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
            <span class="ds">${c.lore[0]}</span>
          </span>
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
          <div class="grow">${me.nick} · ${me.code} · надето ${store.count()}/${SLOT_ORDER.length}</div>
          <button class="profBtn bad" id="profClose">Назад</button>
        </div>
        <div class="profStage"><canvas id="stage"></canvas></div>
        <div class="profChips">${chips}</div>
        <div class="profChips">${showChips}</div>
        ${pickIndex === null ? `<div class="profSlots">${slotBtns}</div>` : ''}
        <div class="profScroll">
          ${
            pickIndex === null
              ? `<div class="profNote">${SLOT_HINT[slot]} · открыто ${owned.length} из ${COSMETICS.length} · ${
                  hh ? hh.name : 'носитель'
                }</div>`
              : ''
          }
          ${showcaseRows()}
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
        const res = store.setShowcase(pickIndex, {
          kind: 'status',
          id: btn.dataset.pickStatus ?? '',
        });
        if (!res.ok) flash(res.reason ?? 'не вышло');
        pickIndex = null;
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-pick-cos]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (pickIndex === null) return;
        const res = store.setShowcase(pickIndex, {
          kind: 'cosmetic',
          id: btn.dataset.pickCos ?? '',
        });
        if (!res.ok) flash(res.reason ?? 'не вышло');
        pickIndex = null;
        render();
      });
    });

    void RARITY_COLOR;
    void ({} as ShowcaseSlot);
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
