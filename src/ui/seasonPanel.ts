import {
  ACTIVE_SEASON, convertSeasonRest, isSeasonClaimed, markSeasonClaimed,
  reskinFamilies, seasonCurrency, seasonCurrencyName, seasonDaysLeft,
  seasonName, seasonProgress, spendSeason,
} from '../sim/seasonRuntime';
import { ARTIFACT_BY_ID } from '../sim/content';
import { COSMETIC_BY_ID } from '../sim/cosmetics';
import { getRepo } from '../store';

export interface SeasonDeps {
  onClose(): void;
}

function injectStyle(): void {
  if (document.getElementById('seaP')) return;
  const st = document.createElement('style');
  st.id = 'seaP';
  st.textContent = `
  .seaRoot { position:absolute; inset:0; z-index:19; background:var(--bg-base,#0B0E14);
    color:var(--text-primary,#E6EDF3); font-family: ui-monospace, monospace;
    display:flex; flex-direction:column; }
  .seaTop { padding:calc(10px + env(safe-area-inset-top)) 12px 10px;
    border-bottom:1px solid var(--stroke-soft,#1B2233); display:flex; gap:10px; align-items:center; }
  .seaTop .grow { flex:1; font-size:13px; letter-spacing:.06em; }
  .seaBtn { min-height:40px; padding:0 12px; border-radius:8px; border:1px solid var(--stroke-base,#2A3446);
    background:var(--bg-panel,#121826); color:var(--text-primary,#E6EDF3); font-family:inherit; font-size:12px; }
  .seaBtn.on { border-color:rgba(57,255,136,.55); background:rgba(57,255,136,.1); }
  .seaBtn.bad { border-color:rgba(255,46,136,.45); }
  .seaBtn[disabled] { opacity:.35; }
  .seaScroll { flex:1; overflow-y:auto; padding:12px; display:grid; gap:8px; align-content:start; }
  .seaBar { height:6px; border-radius:3px; overflow:hidden; background:#171E2C;
    border:1px solid var(--stroke-soft,#1B2233); }
  .seaBar i { display:block; height:100%; background:linear-gradient(90deg,#8A5A2B,#FF9F3D); }
  .seaRow { display:flex; gap:10px; align-items:center; border:1px solid var(--stroke-soft,#1B2233);
    border-radius:8px; padding:8px 10px; background:var(--bg-field,#0F1420); }
  .seaRow .grow { flex:1; min-width:0; }
  .seaRow .nm { font-size:12px; }
  .seaRow .ds { font-size:10px; color:var(--text-dim,#8C97A8); line-height:1.4; }
  .seaNote { font-size:11px; color:var(--text-dim,#8C97A8); line-height:1.5; }
  .seaToast { position:fixed; left:12px; right:12px; bottom:14px; z-index:26; padding:10px 12px;
    border-radius:8px; font-size:12px; background:var(--bg-panel,#121826); border:1px solid var(--stroke-base,#2A3446); }
  .seaToast.bad { border-color:rgba(255,46,136,.55); color:#FF2E88; }
  .seaToast.ok { border-color:rgba(57,255,136,.55); color:#39FF88; }
  `;
  document.head.appendChild(st);
}

function itemName(id: string): string {
  const cos = COSMETIC_BY_ID.get(id);
  if (cos) return cos.name;
  const art = ARTIFACT_BY_ID.get(id);
  if (art) return art.name;
  return id;
}

export function mountSeasonPanel(
  host: HTMLElement,
  deps: SeasonDeps
): { open(): void; close(): void } {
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

  function render(): void {
    const def = ACTIVE_SEASON;
    const repo = getRepo();

    if (!def) {
      host.innerHTML = `
        <div class="seaRoot">
          <div class="seaTop">
            <div class="grow">Сезон не назначен</div>
            <button class="seaBtn bad" id="seaClose">Назад</button>
          </div>
          <div class="seaScroll">
            <div class="seaNote">в описи контента нет активного сезона. назначь его в админке.</div>
          </div>
        </div>`;
      host.querySelector<HTMLButtonElement>('#seaClose')?.addEventListener('click', () => deps.onClose());
      return;
    }

    const cur = seasonCurrency();
    const left = seasonDaysLeft({ ...loadFallback(def.id) });
    const prog = seasonProgress(loadFallback(def.id));
    const curName = seasonCurrencyName();
    const fams = reskinFamilies();

    const rows = def.rewards
      .map((r) => {
        const claimed = isSeasonClaimed(r.item);
        const afford = cur >= r.cost;
        const usable = !claimed && afford;
        return `<div class="seaRow">
          <div class="grow">
            <div class="nm">${itemName(r.item)}</div>
            <div class="ds">${r.tier} · ${r.cost} ${curName}</div>
          </div>
          <button class="seaBtn ${usable ? 'on' : ''}" data-claim="${r.item}" ${
            usable ? '' : 'disabled'
          }>${claimed ? 'получено' : usable ? 'Забрать' : 'не хватает'}</button>
        </div>`;
      })
      .join('');

    host.innerHTML = `
      <div class="seaRoot">
        <div class="seaTop">
          <div class="grow">Сезон · ${def.name} · ${left} дн. · ${curName} ${cur}</div>
          <button class="seaBtn bad" id="seaClose">Назад</button>
        </div>
        <div class="seaScroll">
          <div class="seaBar"><i style="width:${Math.round(prog * 100)}%"></i></div>
          <div class="seaNote">сезон меняет облик и входы, но не силу и не шансы. временная валюта не покупается за реальные деньги.</div>
          <div class="seaNote">семейства с новым обликом: ${fams.join(', ') || '—'} · палитра ${def.reskin.paletteId}</div>
          ${rows || '<div class="seaNote">наград в этом сезоне нет</div>'}
          <button class="seaBtn" id="seaConvert" ${cur > 0 ? '' : 'disabled'}>Обменять остаток → ${Math.floor(
            cur * def.seasonCurrency.convertAtEnd
          )} бит</button>
          <div class="seaNote">опись и надетое сохраняются между сезонами. прошлые артефакты уходят в архив, но остаются на руках.</div>
        </div>
        ${toast ? `<div class="seaToast ${toast.ok ? 'ok' : 'bad'}">${toast.text}</div>` : ''}
      </div>`;

    host.querySelector<HTMLButtonElement>('#seaClose')?.addEventListener('click', () => deps.onClose());

    host.querySelector<HTMLButtonElement>('#seaConvert')?.addEventListener('click', () => {
      const bits = convertSeasonRest();
      if (bits <= 0) {
        flash('менять нечего', false);
        return;
      }
      repo.credit('bits', bits, 'season');
      flash(`в опись: ${bits} бит`, true);
      render();
    });

    host.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.claim ?? '';
        const row = def.rewards.find((r) => r.item === id);
        if (!row) return;
        if (isSeasonClaimed(id)) {
          flash('уже получено', false);
          return;
        }
        if (!spendSeason(row.cost)) {
          flash('не хватает валюты сезона', false);
          return;
        }
        try {
          repo.grantItem(id, 'season');
        } catch (e) {
          flash(e instanceof Error ? e.message : 'не вошло в опись', false);
          render();
          return;
        }
        markSeasonClaimed(id);
        flash('внесено в опись', true);
        render();
      });
    });
  }

  function loadFallback(seasonId: string) {
    void seasonId;
    return { v: 1, seasonId, startedAt: Date.now(), currency: 0, claimed: [] };
  }

  return {
    open(): void {
      host.hidden = false;
      render();
      void seasonName();
      void seasonCurrency;
    },
    close(): void {
      host.hidden = true;
      host.innerHTML = '';
    },
  };
}
