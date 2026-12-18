import { ARTIFACT_BY_ID, ARTIFACTS } from '../sim/content';
import { minNextBid, taxOf, type Lot } from '../sim/auction';
import { artifactFlavor, artifactSecondLine } from '../sim/texts';
import { addProv, labelOf, provEvents, provSummary } from '../sim/provenance';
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
  .aucRoot{position:absolute;inset:0;z-index:19;background:var(--bg-0);color:var(--txt);
    font-family:var(--font-ui);display:flex;flex-direction:column}
  .aucTop{padding:calc(10px + env(safe-area-inset-top)) 14px 10px;
    border-bottom:1px solid var(--line-soft);display:flex;gap:10px;align-items:center;flex:0 0 auto}
  .aucTop .grow{flex:1;min-width:0}
  .aucTop .ttl{font-size:16px;letter-spacing:.14em}
  .aucTop .sub{font-size:10px;color:var(--txt-mute)}
  .aucBtn{min-height:38px;padding:0 13px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .aucBtn.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12);color:#EAFBF1}
  .aucBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .aucBtn[disabled]{opacity:.35}
  .aucScroll{flex:1;overflow-y:auto;padding:14px;display:grid;gap:10px;align-content:start}
  .aucCard{border:1px solid var(--line-soft);border-radius:14px;padding:12px 14px;
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1));display:grid;gap:6px}
  .aucCard .nm{font-size:14px}
  .aucCard .fl{font-size:11px;color:var(--txt-dim);line-height:1.5}
  .aucCard .ds{font-size:10px;color:var(--txt-mute);line-height:1.5}
  .aucCard .pr{font-size:12px;color:var(--ok)}
  .aucRow{display:flex;gap:8px;flex-wrap:wrap}
  .aucSec{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--txt-mute);
    display:flex;align-items:center;gap:10px;margin-top:4px}
  .aucSec::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
  .aucNote{font-size:11px;color:var(--txt-dim);line-height:1.55}
  .aucToast{position:fixed;left:14px;right:14px;bottom:16px;z-index:26;padding:10px 12px;
    border-radius:14px;font-size:12px;background:var(--bg-1);border:1px solid var(--line)}
  .aucToast.ok{border-color:rgba(70,240,144,.55);color:var(--ok)}
  .aucToast.bad{border-color:rgba(255,77,126,.55);color:var(--bad)}
  .aucModal{position:absolute;inset:0;z-index:24;background:rgba(6,8,13,.97);
    overflow-y:auto;padding:14px;display:grid;gap:10px;align-content:start}
  .aucKv{display:flex;gap:10px;align-items:center;border:1px solid var(--line-soft);
    border-radius:12px;padding:8px 11px;background:var(--bg-1);font-size:11px}
  .aucKv .grow{flex:1;min-width:0}
  .aucKv .k{color:var(--txt-mute);font-size:10px}
  .aucKv .v{color:var(--txt)}
  .aucMeta{font-size:9px;letter-spacing:.16em;text-transform:uppercase;color:var(--txt-mute)}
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
  let detailId: string | null = null;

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
    const me = repo.state.player;
    const closed = store.settle();

    for (const c of closed) {
      if (c.buyer === me.id && c.lotId) {
        const lot = store.state.lots.find((l) => l.id === c.lotId);
        if (lot) {
          addProv(lot.itemId, lot.serial, {
            kind: 'buy',
            actor: me.nick,
            bits: lot.buyoutBits || lot.bidBits,
            note: 'выкуп с аукциона',
          });
          try {
            repo.grantItem(lot.itemId, 'auction');
          } catch {
            repo.credit('bits', lot.buyoutBits || lot.bidBits, 'auction');
          }
        }
      }
      if (c.seller === me.id && c.bits > 0) {
        repo.credit('bits', c.bits, 'auction');
      }
    }
  }

  function kv(k: string, v: string): string {
    return `<div class="aucKv"><span class="grow"><span class="k">${k}</span></span><span class="v">${v}</span></div>`;
  }

  function detailHtml(lot: Lot): string {
    const art = ARTIFACT_BY_ID.get(lot.itemId);
    const next = minNextBid(lot);
    const left = Math.max(0, Math.ceil((lot.endsAt - Date.now()) / 1000));
    const tax = Math.round(taxOf(lot.buyoutBits));
    const events = provEvents(lot.itemId, lot.serial);

    const history = events
      .slice(0, 10)
      .map(
        (e) =>
          `<div class="aucKv"><span class="grow"><span class="k">${new Date(e.at)
            .toISOString()
            .replace('T', ' ')
            .slice(5, 16)}</span><span class="v">${labelOf(e.kind)}</span></span>${
            e.bits > 0 ? `<span class="v">${e.bits}</span>` : ''
          }<span class="k">${e.actor}</span></div>`
      )
      .join('');

    return `<div class="aucModal">
      <div class="aucTop" style="padding:0 0 8px;border:0">
        <div class="grow">
          <div class="ttl">${artName(lot.itemId)} · №${lot.serial}</div>
          <div class="sub">лот ${lot.id.slice(0, 8)}</div>
        </div>
        <button class="aucBtn bad" id="aucBack">Закрыть</button>
      </div>

      <div class="aucMeta">происхождение</div>
      ${
        art
          ? `<div class="aucNote">${artifactFlavor(art)}<br>${artifactSecondLine(art)}</div>`
          : '<div class="aucNote">происхождение не установлено</div>'
      }

      <div class="aucMeta">состояние</div>
      ${kv('серийный номер', `№${lot.serial}${art?.maxSupply ? ' из ' + art.maxSupply : ''}`)}
      ${kv('печатей побед', String(lot.seals))}
      ${kv('роллов', art ? String(art.rolls) : '—')}
      ${kv('торгуется', art?.tradable ? 'да' : 'нет')}

      <div class="aucMeta">торги</div>
      ${kv('продавец', lot.sellerName)}
      ${kv('ставка', lot.bidBits > 0 ? `${lot.bidBits} · ${lot.bidderName ?? '—'}` : 'ставок нет')}
      ${kv('минимум', String(next))}
      ${kv('выкуп', String(lot.buyoutBits))}
      ${kv('налог', `${Math.round(store.taxRate() * 100)}% · ${tax}`)}
      ${kv('до закрытия', `${left} с`)}
      ${kv('статус', lot.status)}

      <div class="aucMeta">история владения</div>
      ${history || '<div class="aucNote">история не записана. первые передачи появятся здесь.</div>'}
    </div>`;
  }

  function render(): void {
    seedNpc();
    settleAll();
    store.tickNpc();

    const repo = getRepo();
    const me = repo.state.player;
    const w = repo.wallet();
    const lots = store.openRows();
    const mine = store.myLots(me.id).filter((l) => l.status === 'open');
    const detail = detailId ? store.openRows().find((l) => l.id === detailId) : null;

    const rows = lots
      .map((l: Lot) => {
        const left = Math.max(0, Math.ceil((l.endsAt - Date.now()) / 1000));
        const next = minNextBid(l);
        const own = l.sellerId === me.id;
        const bidder = l.bidderName ? `ставка ${l.bidBits} · ${l.bidderName}` : 'ставок нет';
        const art = ARTIFACT_BY_ID.get(l.itemId);

        return `<div class="aucCard">
          <div class="nm">${artName(l.itemId)} · №${l.serial}${l.seals > 0 ? ` · печатей ${l.seals}` : ''}</div>
          <div class="fl">${art ? artifactFlavor(art) : 'происхождение не установлено'}</div>
          <div class="ds">${own ? 'твой лот' : l.sellerName} · ${bidder} · до закрытия ${left} с</div>
          <div class="ds">${provSummary(l.itemId, l.serial)}</div>
          <div class="pr">минимум ${next} · выкуп ${l.buyoutBits}</div>
          <div class="aucRow">
            ${
              own
                ? `<button class="aucBtn bad" data-cancel="${l.id}" ${l.bidBits > 0 ? 'disabled' : ''}>Снять</button>`
                : `<button class="aucBtn on" data-bid="${l.id}" ${w.bits >= next ? '' : 'disabled'}>Ставка ${next}</button>
                   <button class="aucBtn" data-buy="${l.id}" ${w.bits >= lot_buy(l) ? '' : 'disabled'}>Выкуп ${l.buyoutBits}</button>`
            }
            <button class="aucBtn" data-detail="${l.id}">Подробнее</button>
          </div>
        </div>`;
      })
      .join('');

    const myItems = repo.state.items
      .filter((i) => i.ownerId === me.id && i.tradableAfter <= Date.now() && ARTIFACT_BY_ID.has(i.defId))
      .slice(0, 6)
      .map((i) => {
        const art = ARTIFACT_BY_ID.get(i.defId);
        return `<div class="aucCard">
          <div class="nm">${artName(i.defId)} · №${i.serial}</div>
          <div class="fl">${art ? artifactFlavor(art) : ''}</div>
          <div class="ds">печатей ${i.seals} · экземпляр ${i.id.slice(0, 8)}</div>
          <div class="ds">${provSummary(i.defId, i.serial)}</div>
          <div class="aucRow"><button class="aucBtn on" data-sell="${i.id}">Выставить</button></div>
        </div>`;
      })
      .join('');

    const hist = store
      .history()
      .slice(0, 8)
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
          <div class="grow">
            <div class="ttl">Аукцион</div>
            <div class="sub">биты ${w.bits} · налог ${Math.round(store.taxRate() * 100)}% · лотов ${lots.length} · моих ${mine.length}</div>
          </div>
          <button class="aucBtn bad" id="aucClose">Назад</button>
        </div>

        <div class="aucScroll">
          <div class="aucNote">лоты держат номер, печати и историю. магазин и колесо сюда не попадают. продавец получает цену минус налог.</div>
          ${rows || '<div class="aucNote">лотов нет</div>'}
          <div class="aucSec">выставить свой экземпляр</div>
          ${myItems || '<div class="aucNote">передаваемых экземпляров нет</div>'}
          <div class="aucSec">закрытые сделки</div>
          ${hist || '<div class="aucNote">история пуста</div>'}
        </div>

        ${toast ? `<div class="aucToast ${toast.ok ? 'ok' : 'bad'}">${toast.text}</div>` : ''}
      </div>

      ${detail ? detailHtml(detail) : ''}`;

    host.querySelector<HTMLButtonElement>('#aucClose')?.addEventListener('click', () => deps.onClose());
    host.querySelector<HTMLButtonElement>('#aucBack')?.addEventListener('click', () => {
      detailId = null;
      render();
    });

    host.querySelectorAll<HTMLButtonElement>('[data-detail]').forEach((btn) => {
      btn.addEventListener('click', () => {
        detailId = btn.dataset.detail ?? null;
        render();
      });
    });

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
        addProv(lot.itemId, lot.serial, { kind: 'seal', actor: me.nick, bits: need, note: 'ставка' });
        flash(`ставка ${need}`, true);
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
        addProv(lot.itemId, lot.serial, { kind: 'buy', actor: me.nick, bits: lot.buyoutBits, note: 'выкуп' });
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
        addProv(inst.defId, inst.serial, { kind: 'sell', actor: me.nick, bits: base, note: 'выставлен' });
        inst.tradableAfter = Date.now() + 72 * 3600 * 1000;
        flash('лот выставлен', true);
        render();
      });
    });
  }

  function lot_buy(l: Lot): number {
    return l.buyoutBits;
  }

  return {
    open(): void {
      host.hidden = false;
      detailId = null;
      render();
    },
    close(): void {
      window.clearTimeout(timer);
      host.hidden = true;
      host.innerHTML = '';
    },
  };
}
