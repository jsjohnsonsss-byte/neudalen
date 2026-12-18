import { ACTIVES, HEROES, PALETTES } from '../sim/content';
import {
  weaponForHero, weaponGlyph, weaponKindLabel, weaponRange, WEAPONS,
} from '../sim/weapons';
import { describeEffect, effectFor } from '../sim/weaponEffects';
import { spriteFor } from '../render/sprites';
import { drawRig } from '../render/rig';
import { getRepo } from '../store';
import type { HeroDef, PaletteDef } from '../sim/types';

export interface HeroesDeps {
  current: string;
  onPick(id: string): void;
  onClose(): void;
}

const ROWS: [keyof HeroDef['stats'], string][] = [
  ['hp', 'оболочка'],
  ['speed', 'ход'],
  ['dmg', 'урон'],
  ['rate', 'частота'],
  ['range', 'дальность'],
  ['crit', 'разрыв'],
  ['armor', 'броня'],
  ['regen', 'восстановление'],
  ['pickup', 'сбор'],
];

const FALLBACK: PaletteDef = { id: 'ash', main: '#8494A9', accent: '#E8EEF6', dark: '#121A26' };

function paletteOf(id: string): PaletteDef {
  return PALETTES.find((p) => p.id === id) ?? FALLBACK;
}

function fmt(key: keyof HeroDef['stats'], v: number): string {
  if (key === 'rate') return `${v.toFixed(2)}`;
  if (key === 'crit' || key === 'armor') return `${Math.round(v * 100)}%`;
  if (key === 'area') return `×${v.toFixed(2)}`;
  return String(Math.round(v));
}

function injectStyle(): void {
  if (document.getElementById('herS')) return;
  const st = document.createElement('style');
  st.id = 'herS';
  st.textContent = `
  .herRoot{position:absolute;inset:0;z-index:19;background:transparent;color:var(--txt);
    font-family:var(--font-ui);display:flex;flex-direction:column}
  .herTop{padding:calc(10px + env(safe-area-inset-top)) 14px 10px;
    border-bottom:1px solid var(--line-soft);display:flex;gap:10px;align-items:center;flex:0 0 auto;
    background:linear-gradient(180deg,rgba(11,17,25,.9),transparent)}
  .herTop .grow{flex:1;min-width:0}
  .herTop .ttl{font-size:16px;letter-spacing:.14em}
  .herTop .sub{font-size:10px;color:var(--txt-mute)}
  .herBtn{min-height:38px;padding:0 13px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .herBtn.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12);color:#EAFBF1}
  .herBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .herBtn[disabled]{opacity:.4}
  .herScroll{flex:1;overflow-y:auto;padding:14px;display:grid;gap:12px;align-content:start}
  .herCard{padding:12px 14px;border-radius:16px;
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1));
    border:1px solid var(--line-soft);display:grid;gap:10px}
  .herCard.on{border-color:rgba(70,240,144,.55);background:rgba(70,240,144,.06)}
  .herHead{display:flex;gap:10px;align-items:center}
  .herPrev{width:64px;height:64px;border-radius:14px;flex:0 0 auto;overflow:hidden;
    background:radial-gradient(90% 70% at 50% 20%, #16233A 0%, #0C1119 70%);
    border:1px solid var(--line)}
  .herPrev canvas{width:64px;height:64px;display:block}
  .herH{flex:1;min-width:0}
  .herH .nm{font-size:15px}
  .herH .ar{font-size:10px;color:var(--txt-mute);letter-spacing:.06em}
  .herW{display:flex;gap:8px;align-items:center;border:1px solid rgba(70,240,144,.25);
    background:rgba(70,240,144,.05);border-radius:12px;padding:8px 10px}
  .herW .gl{font-size:18px;color:var(--ok);line-height:1}
  .herW .grow{flex:1;min-width:0}
  .herW .nm{font-size:13px}
  .herW .ds{font-size:10px;color:var(--txt-mute);line-height:1.4}
  .herLore{font-size:11px;color:var(--txt-dim);line-height:1.55}
  .herGrid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
  .herSt{padding:6px 8px;border-radius:10px;background:rgba(12,17,25,.6);
    border:1px solid var(--line-soft)}
  .herSt .k{font-size:9px;color:var(--txt-mute);letter-spacing:.05em}
  .herSt .v{font-size:13px;color:var(--ok)}
  .herAb{padding:8px 10px;border-radius:10px;background:rgba(12,17,25,.6);
    border:1px solid var(--line-soft);font-size:11px;color:var(--txt-dim);line-height:1.5}
  .herAb b{color:var(--txt);font-weight:600}
  .herAb.eff{border-color:rgba(108,140,255,.35);background:rgba(108,140,255,.07)}
  .herAb.eff b{color:var(--combo)}
  .herTags{display:flex;gap:6px;flex-wrap:wrap}
  .herTag{font-size:9px;letter-spacing:.06em;padding:3px 8px;border-radius:8px;
    border:1px solid var(--line-soft);color:var(--txt-mute)}
  .herNote{font-size:11px;color:var(--txt-dim);line-height:1.55}
  `;
  document.head.appendChild(st);
}

function available(): HeroDef[] {
  const own = getRepo().state.prog.heroes ?? [];
  return HEROES.filter((hh) => hh.unlock.type === 'default' || own.includes(hh.id));
}

function paintHero(canvas: HTMLCanvasElement, hh: HeroDef, tMs: number): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const w = 64;
  const h = 64;
  g.clearRect(0, 0, w, h);

  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, 'rgba(70,240,144,.06)');
  bg.addColorStop(1, 'rgba(6,8,13,0)');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  const img = spriteFor(hh.id);
  if (img) {
    const size = w * 0.88;
    g.drawImage(img, (w - size) / 2, h - size * 0.95, size, size);
    return;
  }

  drawRig(g, hh.rig, paletteOf(hh.rig.palette), {
    x: w / 2,
    y: h * 0.76,
    scale: 0.78,
    tMs,
    moving: false,
    alpha: 1,
    flash: 0,
  });
}

export function mountHeroes(host: HTMLElement, deps: HeroesDeps): { open(): void; close(): void } {
  injectStyle();
  let current = deps.current;
  let raf = 0;

  function render(): void {
    const list = available();
    const locked = HEROES.length - list.length;

    const cards = list
      .map((hh) => {
        const on = current === hh.id;
        const act = ACTIVES.find((a) => a.id === hh.activeId);
        const wp = weaponForHero(hh);
        const reach = weaponRange(hh.stats.range, wp);
        const eff = effectFor(wp);
        const effectLine = describeEffect(wp);

        const stats = ROWS.map(
          ([k, label]) =>
            `<div class="herSt"><div class="k">${label}</div><div class="v">${fmt(k, hh.stats[k])}</div></div>`
        ).join('');

        return `<div class="herCard ${on ? 'on' : ''}">
          <div class="herHead">
            <div class="herPrev"><canvas data-av="${hh.id}"></canvas></div>
            <div class="herH">
              <div class="nm">${hh.name}</div>
              <div class="ar">${hh.archetype} · ${hh.rarity}</div>
            </div>
            ${
              on
                ? `<button class="herBtn on" disabled>выбран</button>`
                : `<button class="herBtn" data-pick="${hh.id}">выбрать</button>`
            }
          </div>

          <div class="herW">
            <div class="gl">${weaponGlyph(wp)}</div>
            <div class="grow">
              <div class="nm">оружие: ${wp.name}</div>
              <div class="ds">${weaponKindLabel(wp.kind)} · дальность ${reach} · урон ×${wp.dmgMul.toFixed(
          2
        )} · частота ×${wp.rateMul.toFixed(2)} · целей ${wp.targets}${
          wp.chain > 0 ? ` · цепь ${wp.chain}` : ''
        }</div>
            </div>
          </div>

          <div class="herAb eff"><b>эффект ${eff.label}:</b> ${effectLine.replace(/^.*?— /, '')}</div>

          <div class="herLore">${hh.lore[0]}<br>${hh.lore[1]}</div>
          <div class="herGrid">${stats}</div>

          <div class="herAb"><b>пассив:</b> ${hh.passive.note}</div>
          <div class="herAb"><b>приём «${act ? act.name : '—'}»:</b> ${
            act ? act.note : 'нет активного приёма'
          }${act ? ` · перезарядка ${act.cooldownSec} с, держится ${act.durationSec} с` : ''}</div>

          <div class="herTags">
            <span class="herTag">палитра ${hh.rig.palette}</span>
            <span class="herTag">${spriteFor(hh.id) ? 'спрайт загружен' : 'рисуется ригом'}</span>
            <span class="herTag">${wp.resonanceTags.join(' · ')}</span>
          </div>
        </div>`;
      })
      .join('');

    host.innerHTML = `
      <div class="herRoot">
        <div class="herTop">
          <div class="grow">
            <div class="ttl">Носители</div>
            <div class="sub">${list.length} из ${HEROES.length} · закрыто ${locked} · оружий ${WEAPONS.length}</div>
          </div>
          <button class="herBtn bad" id="herClose">Назад</button>
        </div>
        <div class="herScroll">
          <div class="herNote">у каждого носителя своё оружие и свой эффект: кровотечение, пробитие, разгон, круговой удар, перескок или метка. сила одинаковая, меняется форма.</div>
          ${cards || '<div class="herNote">носителей нет</div>'}
          ${locked > 0 ? `<div class="herNote">ещё ${locked} закрыто: узлы тракта, заслуги и сезон.</div>` : ''}
        </div>
      </div>`;

    host.querySelector<HTMLButtonElement>('#herClose')?.addEventListener('click', () => deps.onClose());
    host.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        current = btn.dataset.pick ?? current;
        deps.onPick(current);
      });
    });

    window.cancelAnimationFrame(raf);
    const loop = (now: number): void => {
      const canvases = host.querySelectorAll<HTMLCanvasElement>('[data-av]');
      if (canvases.length === 0) return;
      canvases.forEach((cv) => {
        const id = cv.dataset.av ?? '';
        const hh = list.find((x) => x.id === id);
        if (!hh) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (cv.width !== 64 * dpr) {
          cv.width = 64 * dpr;
          cv.height = 64 * dpr;
          cv.style.width = '64px';
          cv.style.height = '64px';
        }
        const g = cv.getContext('2d');
        if (!g) return;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        paintHero(cv, hh, now);
      });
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
