import { T } from '../content/strings';
import {
  canClaim, claim, convertLeft, daysLeft, earn, loadSeason, reskinFamily,
  saveSeason, type SeasonDef, type SeasonState,
} from '../sim/season';
import { getRepo } from '../store';

export interface SeasonDeps {
  def: SeasonDef;
  onClose(): void;
  onChanged(): void;
}

function injectStyle(): void {
  if (document.getElementById('seaStyle')) return;
  const st = document.createElement('style');
  st.id = 'seaStyle';
  st.textContent = `
  .seaRoot { position:absolute; inset:0; z-index:18; background:#0B0E14; color:#E6EDF3;
    font-family: ui-monospace, monospace; display:flex; flex-direction:column; }
  .seaTop { padding:10px 12px; border-bottom:1px solid var(--stroke-soft,#1B2233); display:flex; gap:10px; align-items:center; }
  .seaTop .grow { flex:1; font-size:13px; }
  .seaBtn { min-height:38px; padding:0 12px; border-radius:6px; border:1px solid var(--stroke-base,#2A3446);
    background:var(--bg-panel,#121826); color:var(--text-primary,#E6EDF3); font-family:inherit; font-size:12px; }
  .seaBtn.on { border-color:rgba(57,255,136,.55); background:rgba(57,255,136,.1); }
  .seaBtn.bad { border-color:rgba(255,46,136,.45); }
  .seaBtn[disabled] { opacity:.35; }
  .seaScroll { flex:1; overflow-y:auto; padding:12px; display:grid; gap:8px; }
  .seaRow { border:1px solid var(--stroke-soft,#1B2233); border-radius:8px; padding:8px 10px;
    background:var(--bg-field,#0F1420); display:grid; gap:4px; }
  .seaRow .nm { font-size:12px; }
  .seaRow .sub { font-size:10px; opacity:.55; line-height:1.4; }
  .seaNote { font-size:11px; opacity:.5; line-height:1.5; }
  `;
  document.head.appendChild(st);
}

export function mountSeason(
  host: HTMLElement,
  deps: SeasonDeps
): { open(): void; close(): void } {
  injectStyle();
  let state: SeasonState = loadSeason(deps.def.id);

  function commit(next: SeasonState): void {
    state = next;
    saveSeason(next);
    deps.onChanged();
    render();
  }

  function render(): void {
    const repo = getRepo();
    const left = daysLeft(deps.def, state);
    const cur = deps.def.seasonCurrency;

    const rows = deps.def.rewards
      .map((r) => {
        const owned = state.claimed.includes(r.item);
        const ok = canClaim(deps.def, state, r.item);
        return `<div class="seaRow">
          <div class="nm">${r.item} · ${r.tier}</div>
          <div class="sub">цена ${r.cost} ${cur.name}</div>
          <button class="seaBtn ${ok ? 'on' : ''}" data-claim="${r.item}" ${owned || !ok ? 'disabled' : ''}>
            ${owned ? T.seasonArchived : T.seasonClaim}
          </button>
        </div>`;
      })
      .join('');

    const skins = deps.def.reskin.families
      .map((f) => `<div class="seaRow"><div class="nm">${deps.def.reskin.namePrefix}${f}</div><div class="sub">палитра ${deps.def.reskin.paletteId}</div></div>`)
      .join('');

    host.innerHTML = `
      <div class="seaRoot">
        <div class="seaTop">
          <div class="grow">${T.seasonTitle} · ${deps.def.name} · ${left} ${T.seasonLeft} · ${cur.name}: ${state.currency}</div>
          <button class="seaBtn bad" id="seaClose">${T.back}</button>
        </div>
        <div class="seaScroll">
          <div class="seaNote">сезон меняет облик и условия, но не отменяет шансы. временная валюта не покупается.</div>
          ${rows}
          <button class="seaBtn" id="seaConvert">${T.seasonConvert} → ${convertLeft(deps.def, state)} бит</button>
          <div class="seaNote">облик семейств в этом сезоне</div>
          ${skins}
          <div class="seaNote">опись сохраняется между сезонами. артефакты прошлого сезона уходят в архив.</div>
        </div>
      </div>`;

    host.querySelector<HTMLButtonElement>('#seaClose')?.addEventListener('click', () => deps.onClose());

    host.querySelector<HTMLButtonElement>('#seaConvert')?.addEventListener('click', () => {
      const bits = convertLeft(deps.def, state);
      if (bits <= 0) return;
      repo.credit('bits', bits, 'season');
      commit({ ...state, currency: 0 });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = btn.dataset.claim ?? '';
        const next = claim(deps.def, state, item);
        if (!next) return;
        try {
          repo.grantItem(item, 'season');
        } catch {
          /* экземпляр уже есть: остаётся валюта */
          return;
        }
        commit(next);
      });
    });

    void earn;
    void reskinFamily;
  }

  return {
    open(): void {
      host.hidden = false;
      state = loadSeason(deps.def.id);
      render();
    },
    close(): void {
      host.hidden = true;
      host.innerHTML = '';
    },
  };
}
