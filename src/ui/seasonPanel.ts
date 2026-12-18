import {
  ACTIVE_SEASON, seasonDaysLeft, seasonProgress, seasonRewards, claimSeasonReward,
  convertSeasonRest, isSeasonClaimed, refreshActiveSeason, reskinFamilies, loadSeasonState,
} from '../sim/seasonRuntime';
import { getRepo } from '../store';
import type { SeasonReward } from '../sim/seasonPacks';

export interface SeasonDeps {
  onClose(): void;
}

const TIER_LABEL: Record<string, string> = {
  common: 'обычный',
  uncommon: 'необычный',
  rare: 'редкий',
  epic: 'эпический',
};

function injectStyle(): void {
  if (document.getElementById('seaS')) return;
  const st = document.createElement('style');
  st.id = 'seaS';
  st.textContent = `
  .seaRoot{display:flex;flex-direction:column;height:100%}
  .seaTop{padding:calc(10px + env(safe-area-inset-top)) 14px 10px;
    border-bottom:1px solid var(--line-soft);display:flex;gap:10px;align-items:center;flex:0 0 auto;
    background:linear-gradient(180deg,rgba(11,17,25,.92),transparent)}
  .seaTop .grow{flex:1;min-width:0}
  .seaTop .ttl{font-size:16px;letter-spacing:.14em}
  .seaTop .sub{font-size:10px;color:var(--txt-mute)}
  .seaBtn{min-height:38px;padding:0 13px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px;cursor:pointer}
  .seaBtn.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12);color:#EAFBF1}
  .seaBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .seaBtn[disabled]{opacity:.35}
  .seaScroll{flex:1;overflow-y:auto;padding:14px;display:grid;gap:10px;align-content:start}
  .seaHero{padding:14px;border-radius:16px;display:grid;gap:8px;
    background:linear-gradient(180deg,rgba(255,224,102,.09),rgba(11,17,25,.9));
    border:1px solid rgba(255,224,102,.35)}
  .seaHero .nm{font-size:16px;color:var(--season)}
  .seaHero .tg{font-size:11px;color:var(--txt-dim);line-height:1.5}
  .seaChips{display:flex;gap:6px;flex-wrap:wrap}
  .seaChip{font-size:10px;padding:4px 9px;border-radius:10px;border:1px solid var(--line-soft);
    background:rgba(10,16,24,.7);color:var(--txt-mute)}
  .seaChip b{color:var(--txt)}
  .seaChip.season{color:var(--season);border-color:rgba(255,224,102,.35)}
  .seaSec{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--txt-mute);
    display:flex;align-items:center;gap:10px;margin-top:4px}
  .seaSec::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
  .seaBar{height:6px;border-radius:4px;background:#101827;border:1px solid var(--line-soft);
    overflow:hidden;margin-top:4px}
  .seaBar i{display:block;height:100%;width:0;
    background:linear-gradient(90deg,#C9A227,var(--season))}
  .seaRow{display:flex;gap:10px;align-items:center;border:1px solid var(--line-soft);
    border-radius:14px;padding:10px 12px;background:linear-gradient(180deg,var(--bg-2),var(--bg-1))}
  .seaRow.ready{border-color:rgba(255,224,102,.5);background:rgba(255,224,102,.06)}
  .seaRow.done{opacity:.6}
  .seaRow .grow{flex:1;min-width:0}
  .seaRow .nm{font-size:13px}
  .seaRow .ds{font-size:10px;color:var(--txt-mute);line-height:1.4;margin-top:2px}
  .seaTier{font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:var(--txt-mute)}
  .seaNote{font-size:11px;color:var(--txt-dim);line-height:1.55}
  .seaToast{position:fixed;left:14px;right:14px;bottom:16px;z-index:26;padding:10px 12px;
    border-radius:14px;font-size:12px;background:var(--bg-1);border:1px solid var(--line)}
  .seaToast.ok{border-color:rgba(70,240,144,.55);color:var(--ok)}
  .seaToast.bad{border-color:rgba(255,77,126,.55);color:var(--bad)}
  `;
  document.head.appendChild(st);
}

export function mountSeasonPanel(host: HTMLElement, deps: SeasonDeps): { open(): void; close(): void } {
  injectStyle();
  let toast: { text: string; ok: boolean } | null = null;
  let timer = 0;

  function flash(text: string, ok: boolean): void {
    toast = { text, ok };
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      toast = null;
      render();
    }, 2400);
  }

  function rewardRow(r: SeasonReward): string {
    const st = loadSeasonState();
    const claimed = isSeasonClaimed(r.itemId);
    const ready = !claimed && st.currency >= r.bits;
    const tier = TIER_LABEL[r.tier] ?? r.tier;

    return `<div class="seaRow ${claimed ? 'done' : ready ? 'ready' : ''}">
      <div class="grow">
        <div class="seaTier">${tier}</div>
        <div class="nm">${r.itemId}</div>
        <div class="ds">цена ${r.bits} · ${claimed ? 'получено' : ready ? 'можно взять' : 'не хватает'}</div>
      </div>
      ${
        claimed
          ? '<span class="seaChip season">есть</span>'
          : `<button class="seaBtn ${ready ? 'on' : ''}" data-claim="${r.itemId}" ${
              ready ? '' : 'disabled'
            }>Взять</button>`
      }
    </div>`;
  }

  function render(): void {
    refreshActiveSeason();
    const st = loadSeasonState();
    const prog = seasonProgress();
    const rewards = seasonRewards();
    const a = ACTIVE_SEASON;
    const skin = reskinFamilies();
    const skinFamily = Object.keys(skin)[0] ?? '';
    const skinInfo = skinFamily ? skin[skinFamily]! : null;

    const chips = [
      `<span class="seaChip season">${a.currency.icon} <b>${st.currency}</b></span>`,
      `<span class="seaChip">сезон <b>${prog.index}</b>/${prog.total}</span>`,
      `<span class="seaChip">${a.isBreak ? 'тишина' : 'осталось'} <b>${seasonDaysLeft(st)}</b> дн.</span>`,
      a.isBreak ? '' : `<span class="seaChip">длительность ×${a.conditions.durationMul.toFixed(2)}</span>`,
      a.isBreak ? '' : `<span class="seaChip">плотность ×${a.conditions.spawnMul.toFixed(2)}</span>`,
      a.isBreak ? '' : `<span class="seaChip">оболочка ×${a.conditions.hpMul.toFixed(2)}</span>`,
    ]
      .filter(Boolean)
      .join('');

    const nextLine = prog.nextId
      ? `следующая награда: ${prog.nextId} · ${prog.currency} из ${prog.nextCost}`
      : 'все награды сезона получены';

    host.innerHTML = `
      <div class="seaRoot">
        <div class="seaTop">
          <div class="grow">
            <div class="ttl">Сезон</div>
            <div class="sub">${a.name}${a.isBreak ? '' : ' · ' + a.currency.name}</div>
          </div>
          <button class="seaBtn bad" id="seaClose">Назад</button>
        </div>

        <div class="seaScroll">
          <div class="seaHero">
            <div class="nm">${a.name}</div>
            <div class="tg">${a.tagline}</div>
            <div class="seaChips">${chips}</div>
            <div class="seaBar"><i style="width:${prog.pct}%"></i></div>
            <div class="seaNote">${nextLine}</div>
          </div>

          ${
            skinInfo && skinFamily
              ? `<div class="seaSec">облик мира</div>
                 <div class="seaRow">
                   <span style="width:12px;height:12px;border-radius:6px;background:${skinInfo.color}"></span>
                   <div class="grow">
                     <div class="nm">${skinFamily} · ${skinInfo.prefix}</div>
                     <div class="ds">семейство перекрашено и переименовано на этот сезон</div>
                   </div>
                 </div>`
              : ''
          }

          <div class="seaSec">награды сезона</div>
          <div class="seaNote">валюта сезона не покупается: только забеги и победы над надзирателями. в конце сезона остаток переводится в биты.</div>
          ${rewards.length === 0 ? '<div class="seaNote">сейчас тишина, награды выданы</div>' : rewards.map(rewardRow).join('')}

          <div class="seaSec">служебное</div>
          <button class="seaBtn" id="seaConvert" ${st.currency > 0 ? '' : 'disabled'}>
            Перевести остаток в биты (${st.currency})
          </button>
          <div class="seaNote">курс: ${a.currency.toBits} валюты за 1 бит. перевод закрывает счёт сезона.</div>
        </div>

        ${toast ? `<div class="seaToast ${toast.ok ? 'ok' : 'bad'}">${toast.text}</div>` : ''}
      </div>`;

    host.querySelector<HTMLButtonElement>('#seaClose')?.addEventListener('click', () => deps.onClose());

    host.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = claimSeasonReward(btn.dataset.claim ?? '');
        if (!res.ok) {
          flash(res.reason ?? 'не вышло', false);
          return;
        }
        const repo = getRepo();
        const id = res.reward?.itemId ?? '';
        if (id.startsWith('cos_')) repo.grantItem(id, 'season');
        flash('награда сезона получена', true);
      });
    });

    host.querySelector<HTMLButtonElement>('#seaConvert')?.addEventListener('click', () => {
      const bits = convertSeasonRest();
      if (bits <= 0) {
        flash('переводить нечего', false);
        return;
      }
      getRepo().credit('bits', bits, 'season');
      flash(`остаток переведён: ${bits} бит`, true);
    });

    void repo_ref();
  }

  function repo_ref(): void {
    void getRepo;
  }

  return {
    open(): void {
      host.hidden = false;
      render();
    },
    close(): void {
      window.clearTimeout(timer);
      host.hidden = true;
      host.innerHTML = '';
    },
  };
}
