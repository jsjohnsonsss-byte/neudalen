import { ACTIVES, HEROES } from '../sim/content';
import { getRepo } from '../store';
import type { HeroDef } from '../sim/types';

export interface HeroesDeps {
  current: string;
  onPick(id: string): void;
  onClose(): void;
}

const STAT_ROWS: [keyof HeroDef['stats'], string][] = [
  ['hp', 'оболочка'],
  ['speed', 'ход'],
  ['dmg', 'урон'],
  ['rate', 'частота'],
  ['range', 'радиус'],
  ['crit', 'разрыв'],
];

function injectStyle(): void {
  if (document.getElementById('herS')) return;
  const st = document.createElement('style');
  st.id = 'herS';
  st.textContent = `
  .herRoot{position:absolute;inset:0;z-index:19;background:var(--bg-0);color:var(--txt);
    font-family:var(--font-ui);display:flex;flex-direction:column}
  .herTop{padding:calc(10px + env(safe-area-inset-top)) 14px 10px;
    border-bottom:1px solid var(--line-soft);display:flex;gap:10px;align-items:center;
    background:linear-gradient(180deg,rgba(18,26,38,.7),transparent)}
  .herTop .grow{flex:1}
  .herTop .ttl{font-size:16px;letter-spacing:.14em}
  .herTop .sub{font-size:10px;color:var(--txt-mute);letter-spacing:.06em}
  .herBtn{min-height:40px;padding:0 14px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .herBtn.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12);color:#EAFBF1}
  .herBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .herScroll{flex:1;overflow-y:auto;padding:14px;display:grid;gap:10px;align-content:start}
  .herCard{display:grid;gap:8px;padding:14px 16px;border-radius:16px;
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1));border:1px solid var(--line-soft)}
  .herCard.on{border-color:rgba(70,240,144,.55);background:rgba(70,240,144,.06)}
  .herHead{display:flex;gap:10px;align-items:center}
  .herAv{width:44px;height:44px;border-radius:22px;display:flex;align-items:center;
    justify-content:center;font-size:18px;background:var(--bg-3);border:1px solid var(--line);flex:0 0 auto}
  .herHead .grow{flex:1;min-width:0}
  .herHead .nm{font-size:15px}
  .herHead .ar{font-size:10px;color:var(--txt-mute);letter-spacing:.06em}
  .herLore{font-size:11px;color:var(--txt-dim);line-height:1.5}
  .herGrid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
  .herStat{padding:6px 8px;border-radius:10px;background:rgba(12,17,25,.6);
    border:1px solid var(--line-soft)}
  .herStat .k{font-size:9px;color:var(--txt-mute);letter-spacing:.05em}
  .herStat .v{font-size:13px;color:var(--ok)}
  .herAb{padding:8px 10px;border-radius:10px;background:rgba(12,17,25,.6);
    border:1px solid var(--line-soft);font-size:11px;color:var(--txt-dim);line-height:1.45}
  .herAb b{color:var(--txt);font-weight:600}
  .herStatRow{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
  .herTag{font-size:9px;letter-spacing:.06em;padding:3px 7px;border-radius:8px;
    border:1px solid var(--line-soft);color:var(--txt-mute)}
  .herNote{font-size:11px;color:var(--txt-dim);line-height:1.5}
  `;
  document.head.appendChild(st);
}

function available(): HeroDef[] {
  const own = getRepo().state.prog.heroes ?? [];
  return HEROES.filter((hh) => hh.unlock.type === 'default' || own.includes(hh.id));
}

function lockedCount(): number {
  return HEROES.length - available().length;
}

export function mountHeroes(host: HTMLElement, deps: HeroesDeps): { open(): void; close(): void } {
  injectStyle();
  let current = deps.current;

  function fmt(key: keyof HeroDef['stats'], v: number): string {
    if (key === 'rate') return `${v.toFixed(2)}/с`;
    if (key === 'crit') return `${Math.round(v * 100)}%`;
    return String(Math.round(v));
  }

  function render(): void {
    const list = available();

    const cards = list
      .map((hh) => {
        const on = current === hh.id;
        const act = ACTIVES.find((a) => a.id === hh.activeId);
        const letter = hh.name.trim().charAt(0).toUpperCase() || '·';
        const stats = STAT_ROWS.map(
          ([k, label]) =>
            `<div class="herStat"><div class="k">${label}</div><div class="v">${fmt(k, hh.stats[k])}</div></div>`
        ).join('');

        return `<div class="herCard ${on ? 'on' : ''}">
          <div class="herHead">
            <div class="herAv">${letter}</div>
            <div class="grow">
              <div class="nm">${hh.name}</div>
              <div class="ar">${hh.archetype} · ${hh.rarity} · тег ${hh.tag}</div>
            </div>
            ${
              on
                ? `<button class="herBtn on" disabled>выбран</button>`
                : `<button class="herBtn" data-pick="${hh.id}">выбрать</button>`
            }
          </div>

          <div class="herLore">${hh.lore[0]}<br>${hh.lore[1]}</div>

          <div class="herGrid">${stats}</div>

          <div class="herAb"><b>пассив:</b> ${hh.passive.note}</div>
          <div class="herAb"><b>приём «${act ? act.name : '—'}»:</b> ${
            act ? act.note : 'нет активного приёма'
          }${act ? ` · перезарядка ${act.cooldownSec} с` : ''}</div>

          <div class="herStatRow">
            <span class="herTag">палитра ${hh.rig.palette}</span>
            <span class="herTag">форма ${hh.rig.head}</span>
            <span class="herTag">ядро ${hh.rig.core}</span>
          </div>
        </div>`;
      })
      .join('');

    host.innerHTML = `
      <div class="herRoot">
        <div class="herTop">
          <div class="grow">
            <div class="ttl">Носители</div>
            <div class="sub">${list.length} из ${HEROES.length} · закрыто ${lockedCount()}</div>
          </div>
          <button class="herBtn bad" id="herClose">Назад</button>
        </div>
        <div class="herScroll">
          <div class="herNote">носитель — это набор статов, пассив и приём. все они с одним бюджетом: разница в том, куда сдвинуты характеристики, а не насколько их больше.</div>
          ${cards || '<div class="herNote">носителей нет</div>'}
          <div class="herNote">остальные открываются за тракт, достижения и события.</div>
        </div>
      </div>`;

    host.querySelector<HTMLButtonElement>('#herClose')?.addEventListener('click', () => deps.onClose());
    host.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        current = btn.dataset.pick ?? current;
        deps.onPick(current);
      });
    });
  }

  return {
    open(): void {
      host.hidden = false;
      render();
    },
    close(): void {
      host.hidden = true;
      host.innerHTML = '';
    },
  };
}
