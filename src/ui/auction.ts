import { T } from '../content/strings';
import { getRepo } from '../store';
import { AuctionStore } from '../store/auctionStore';
import { ARTIFACT_BY_ID, ARTIFACTS } from '../sim/content';
import { minNextBid } from '../sim/auction';

export interface AuctionDeps {
  onClose(): void;
}

function injectStyle(): void {
  if (document.getElementById('aucStyle')) return;
  const st = document.createElement('style');
  st.id = 'aucStyle';
  st.textContent = `
  .aucRoot { position:absolute; inset:0; z-index:19; background:var(--bg-base,#0B0E14); color:var(--text-primary,#E6EDF3);
    font-family: ui-monospace, monospace; display:flex; flex-direction:column; }
  .aucTop { padding:10px 12px; border-bottom:1px solid var(--stroke-soft,#1B2233); display:flex; gap:10px; align-items:center; }
  .aucTop .grow { flex:1; font-size:13px; }
  .aucBtn { min-height:38px; padding:0 12px; border-radius:6px; border:1px solid var(--stroke-base,#2A3446);
    background:var(--bg-panel,#121826); color:var(--text-primary,#E6EDF3); font-family:inherit; font-size:12px; }
  .aucBtn.on { border-color:rgba(57,255,136,.55); background:rgba(57,255,136,.1); }
  .aucBtn.bad { border-color:rgba(255,46,136,.45); }
  .aucBtn[disabled] { opacity:.35; }
  .aucScroll { flex:1; overflow-y:auto; padding:12px; display:grid; gap:8px; }
  .aucRow { border:1px solid var(--stroke-soft,#1B2233); border-radius:8px; padding:8px 10px;
    background:var(--bg-field,#0F1420); display:grid; gap:4px; }
  .aucRow .nm { font-size:12px; }
  .aucRow .sub { font-size:10px; opacity:.55; line-height:1.4; }
  .aucNote { font-size:11px; opacity:.5; line-height:1.5; }
  .aucToast { position:fixed; left:12px; right:12px; bottom:14px; z-index:25; padding:10px 12px;
    border-radius:6px; font-size:12px; background:var(--bg-panel,#121826); border:1px solid var(--stroke-base,#2A3446); }
  .aucToast.ok { border-color:rgba(57,255,136,.55); color:#39FF88; }
  .aucToast.bad { border-color:rgba(255,46,136,.55); color:#FF2E88; }
  `;
  document.head.appendChild(st);
}

export function mountAuction(host: HTMLElement, deps: AuctionDeps): { open(): void; close(): void } {
  injectStyle();
  const store = new AuctionStore();
  let toast: { text: string; ok: boolean } | null = null;
  let timer = 0;

  function flash(text: string, ok: boolean): void {
    toast = { text, ok };
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      toast = null;
      render();
    }, 2600);
  }

  function name(id: string): string {
    const art = ARTIFACT_BY_ID.get(id);
    return art ? art.name : id;
  }

  function render(): void {
    const repo = getRepo();
    const me = repo.state.player;

    store.ensureNpc(ARTIFACTS.map((a) => ({ id: a.id, serial: 1, seals: 0, tier: a.tier })));
    store.tickNpc();
    store.settle();

    const rows = store
      .openRows()
      .map((l) => {
        const left = Math.max(0, Math.ceil((l.endsAt - Date.now()) / 1000));
        const next = minNextBid(l);
        const mine = l.sellerId === me.id;
        return `<div class="aucRow">
          <div class="nm">${name(l.itemId)} · №${l.serial}/...</div>
          <div class="sub">печатей ${l.seals} · продавец ${l.sellerName} · ${T.aucEnds} ${left} с<br>
          ставка ${l.bidBits || '—'} · минимум ${next} · выкуп ${l.buyoutBits}</div>
          <div class="sub">
            ${
              mine
                ? `<button class="aucBtn bad" data-cancel="${l.id}" ${l.bidBits > 0 ? 'disabled' : ''}>${T.aucCancel}</button>`
                : `<button class="aucBtn on" data-bid="${l.id}">${T.aucBid} ${next}</button>
                   <button class="aucBtn" data-buy="${l.id}">${T.aucBuy} ${l.buyoutBits}</button>`
            }
          </div>
        </div>`;
      })
      .join('');

    const mine = repo.state.items
      .filter((i) => i.ownerId === me.id && i.tradableAfter <= Date.now())
      .slice(0, 10)
      .map(
        (i) => `<div class="aucRow">
          <div class="nm">${name(i.defId)} · №${i.serial}</div>
          <div class="sub">печатей ${i.seals} · экземпляр ${i.id.slice(0, 8)}</div>
          <button class="aucBtn on" data-sell="${i.id}">${T.aucSell}</button>
        </div>`
      )
      .join('');

    const hist = store
      .history()
      .slice(0, 12)
      .map((h) => `<div class="aucNote">${h.itemId} №${h.serial} за ${h.bits} · ${new Date(h.at).toISOString().slice(0, 10)}</div>`)
      .join('');

    host.innerHTML = `
      <div class="aucRoot">
        <div class="aucTop">
          <div class="grow">${T.aucTitle} · ${T.aucTax} 8% · провенанс сохраняется</div>
          <button class="aucBtn bad" id="aucClose">${T.back}</button>
        </div>
        <div class="aucScroll">
          <div class="aucNote">аукцион работает только с номерами и печатями. магазин и колесо сюда не попадают.</div>
          ${rows || `<div class="aucNote">${T.aucNone}</div>`}
          <div class="aucNote">выставить свой экземпляр</div>
          ${mine || '<div class="aucNote">передаваемых экземпляров нет</div>'}
          <div class="aucNote">закрытые сделки</div>
          ${hist || '<div class="aucNote">история пуста</div>'}
        </div>
        ${toast ? `<div class="aucToast ${toast.ok ? 'ok' : 'bad'}">${toast.text}</div>` : ''}
      </div>`;

    host.querySelector<HTMLButtonElement>('#aucClose')?.addEventListener('click', () => deps.onClose());

    host.querySelectorAll<HTMLButtonElement>('[data-bid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lotId = btn.dataset.bid ?? '';
        const lot = store.openRows().find((l) => l.id === lotId);
        if (!lot) return;
        const need = minNextBid(lot);
        try {
          repo.spend('bits', need, 'auction');
        } catch (e) {
          flash(e instanceof Error ? e.message : 'бит не хватает', false);
          return;
        }
        const res = store.bid(lotId, me.id, me.nick, need);
        if (!res.ok) {
          repo.credit('bits', need, 'auction');
          flash(res.reason ?? 'ставка не принята', false);
          return;
        }
        flash('ставка принята', true);
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lotId = btn.dataset.buy ?? '';
        const lot = store.openRows().find((l) => l.id === lotId);
        if (!lot) return;
        try {
          repo.spend('bits', lot.buyoutBits, 'auction');
        } catch (e) {
          flash(e instanceof Error ? e.message : 'бит не хватает', false);
          return;
        }
        const res = store.buy(lotId, me.id, me.nick);
        if (!res.ok) {
          repo.credit('bits', lot.buyoutBits, 'auction');
          flash(res.reason ?? 'выкуп не прошёл', false);
          return;
        }
        flash('экземпляр выкуплен', true);
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (store.cancel(btn.dataset.cancel ?? '', me.id)) flash('лот снят', true);
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inst = repo.state.items.find((i) => i.id === (btn.dataset.sell ?? ''));
        if (!inst) return;
        const art = ARTIFACT_BY_ID.get(inst.defId);
        const base = art ? 1200 : 400;
        store.sell(me.id, me.nick, inst.defId, inst.id, inst.serial, inst.seals, base, base * 3);
        inst.tradableAfter = Date.now() + 72 * 3600 * 1000;
        flash('лот выставлен', true);
        render();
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
