import { ARTIFACT_BY_ID, ARTIFACTS } from '../sim/content';
import { minNextBid, taxOf, type Lot } from '../sim/auction';
import { AuctionStore } from '../store/auctionStore';
import { getRepo } from '../store';

export interface AuctionDeps {
  onClose(): void;
}

function injectStyle(): void {
  if (document.getElementById('aucS')) return;
  const st = document.createElement('style');
  st.id = 'aucS';
  st.textContent = `
  .aucRoot { position:absolute; inset:0; z-index:19; background:var(--bg-base,#0B0E14);
    color:var(--text-primary,#E6EDF3); font-family: ui-monospace, monospace;
    display:flex; flex-direction:column; }
  .aucTop { padding:calc(10px + env(safe-area-inset-top)) 12px 10px;
    border-bottom:1px solid var(--stroke-soft,#1B2233); display:flex; gap:10px; align-items:center; }
  .aucTop .grow { flex:1; font-size:13px; letter-spacing:.06em; }
  .aucBtn { min-height:40px; padding:0 12px; border-radius:8px; border:1px solid var(--stroke-base,#2A3446);
    background:var(--bg-panel,#121826); color:var(--text-primary,#E6EDF3); font-family:inherit; font-size:12px; }
  .aucBtn.on { border-color:rgba(57,255,136,.55); background:rgba(57,255,136,.1); }
  .aucBtn.bad { border-color:rgba(255,46,136,.45); }
  .aucBtn[disabled] { opacity:.35; }
  .aucScroll { flex:1; overflow-y:auto; padding:12px; display:grid; gap:8px; align-content:start; }
  .aucRow { border:1px solid var(--stroke-soft,#1B2233); border-radius:8px; padding:8px 10px;
    background:var(--bg-field,#0F1420); display:grid; gap:4px; }
  .aucRow .nm { font-size:12px; }
  .aucRow .ds { font-size:10px; color:var(--text-dim,#8C97A8); line-height:1.4; }
  .aucRow .pr { font-size:11px; color:#39FF88; }
  .aucRow .rw { display:flex; gap:6px; flex-wrap:wrap; }
  .aucNote { font-size:11px; color:var(--text-dim,#8C97A8); line-height:1.5; }
  .aucToast { position:fixed; left:12px; right:12px; bottom:14px; z-index:26; padding:10px 12px;
    border-radius:8px; font-size:12px; background:var(--bg-panel,#121826); border:1px solid var(--stroke-base,#2A3446); }
  .aucToast.ok { border-color:rgba(57,255,136,.55); color:#39FF88; }
  .aucToast.bad { border-color:rgba(255,46,136,.55); color:#FF2E88; }
  `;
  document.head.appendChild(st);
}

function artName(id: string): string {
  return ARTIFACT_BY_ID.get(id)?.name ?? id;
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
    }, 2400);
  }

  function seedNpc(): void {
    store.ensureNpc(ARTIFACTS.map((a) => ({ id: a.id, serial: 1, seals: 0, tier: a.tier })));
  }

  function settleAll(): void {
    const repo = getRepo();
    const me = repo.state.player.id;
    const closed = store.settle();

    for (const c of closed) {
      if (c.buyer === me && c.lotId) {
        const lot = store.state.lots.find((l) => l.id === c.lotId);
        if (lot) {
          try {
            repo.grantItem(lot.itemId, 'auction');
          } catch {
            repo.credit('bits', lot.buyoutBits || lot.bidBits, 'auction');
          }
        }
      }
      if (c.seller === me && c.bits > 0) {
        repo.credit('bits', c.bits, 'auction');
      }
    }
  }

  function render(): void {
    seedNpc();
    settleAll();
    store.tickNpc();

    const repo = getRepo();
    const me = repo.state.player;
    const w = repo.wallet();
    const lots = store.openRows();
    const mine = store
      .myLots(me.id)
      .filter((l) => l.status === 'open');

    const rows = lots
      .map((l: Lot) => {
        const left = Math.max(0, Math.ceil((l.endsAt - Date.now()) / 1000));
        const next = minNextBid(l);
        const own = l.sellerId === me.id;
        const bidder = l.bidderName ? `ставка ${l.bidBits} · ${l.bidderName}` : 'ставок нет';
        return `<div class="aucRow">
          <div class="nm">${artName(l.itemId)} · №${l.serial}${l.seals > 0 ? ` · печатей ${l.seals}` : ''}</div>
          <div class="ds">${own ? 'твой лот' : l.sellerName} · ${bidder} · до закрытия ${left} с</div>
          <div class="pr">минимум ${next} · выкуп ${l.buyoutBits}</div>
          <div class="rw">
            ${
              own
                ? `<button class="aucBtn bad" data-cancel="${l.id}" ${
                    l.bidBits > 0 ? 'disabled' : ''
                  }>Снять</button>`
                : `<button class="aucBtn on" data-bid="${l.id}" ${
                    w.bits >= next ? '' : 'disabled'
                  }>Ставка ${next}</button>
                   <button class="aucBtn" data-buy="${l.id}" ${
                     w.bits >= l.buyoutBits ? '' : 'disabled'
                   }>Выкуп ${l.buyoutBits}</button>`
            }
          </div>
        </div>`;
      })
      .join('');

    const myItems = repo.state.items
      .filter((i) => i.ownerId === me.id && i.tradableAfter <= Date.now() && ARTIFACT_BY_ID.has(i.defId))
      .slice(0, 8)
      .map(
        (i) => `<div class="aucRow">
          <div class="nm">${artName(i.defId)} · №${i.serial}</div>
          <div class="ds">печатей ${i.seals} · экземпляр ${i.id.slice(0, 8)}</div>
          <div class="rw"><button class="aucBtn on" data-sell="${i.id}">Выставить</button></div>
        </div>`
      )
      .join('');

    const hist = store
      .history()
      .slice(0, 10)
      .map(
        (h) =>
          `<div class="aucNote">${artName(h.itemId)} №${h.serial} за ${h.bits} · ${new Date(h.at)
            .toISOString()
            .slice(0, 10)}</div>`
      )
      .join('');

    host.innerHTML = `
      <div class="aucRoot">
        <div class="aucTop">
          <div class="grow">Аукцион · биты ${w.bits} · налог ${Math.round(store.taxRate() * 100)}%</div>
          <button class="aucBtn bad" id="aucClose">Назад</button>
        </div>
        <div class="aucScroll">
          <div class="aucNote">лоты держат номер и печати. магазин и колесо сюда не попадают. продавец получает цену минус налог.</div>
          ${rows || '<div class="aucNote">лотов нет</div>'}
          <div class="aucNote">мои открытые лоты: ${mine.length}</div>
          <div class="aucNote">выставить свой экземпляр</div>
          ${myItems || '<div class="aucNote">передаваемых экземпляров нет</div>'}
          <div class="aucNote">закрытые сделки</div>
          ${hist || '<div class="aucNote">история пуста</div>'}
        </div>
        ${toast ? `<div class="aucToast ${toast.ok ? 'ok' : 'bad'}">${toast.text}</div>` : ''}
      </div>`;

    host.querySelector<HTMLButtonElement>('#aucClose')?.addEventListener('click', () => deps.onClose());

    host.querySelectorAll<HTMLButtonElement>('[data-bid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.bid ?? '';
        const lot = store.openRows().find((l) => l.id === id);
        if (!lot) return;
        const need = minNextBid(lot);
        try {
          repo.spend('bits', need, 'auction');
        } catch (e) {
          flash(e instanceof Error ? e.message : 'бит не хватает', false);
          return;
        }
        const res = store.bid(id, me.id, me.nick, need);
        if (!res.ok) {
          repo.credit('bits', need, 'auction');
          flash(res.reason ?? 'ставка не принята', false);
          return;
        }
        if (res.refund > 0 && lot.bidderId) {
          flash(`ставка ${need}, прошлая возвращена ${res.refund}`, true);
        } else {
          flash(`ставка ${need}`, true);
        }
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.buy ?? '';
        const lot = store.openRows().find((l) => l.id === id);
        if (!lot) return;
        try {
          repo.spend('bits', lot.buyoutBits, 'auction');
        } catch (e) {
          flash(e instanceof Error ? e.message : 'бит не хватает', false);
          return;
        }
        const res = store.buy(id, me.id, me.nick);
        if (!res.ok) {
          repo.credit('bits', lot.buyoutBits, 'auction');
          flash(res.reason ?? 'выкуп не прошёл', false);
          return;
        }
        try {
          repo.grantItem(lot.itemId, 'auction');
        } catch {
          repo.credit('bits', lot.buyoutBits, 'auction');
          flash('экземпляр уже в описи, цена возвращена', false);
          render();
          return;
        }
        if (res.seller !== me.id && res.seller !== 'npc_legend' && res.price > 0) {
          repo.credit('bits', res.price - taxOf(res.price), 'auction');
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
        const base = art ? 600 + inst.seals * 40 : 300;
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
