import { LOTTERY, SHOP, VIP, WHEEL } from '../sim/content';
import { mountWheel } from './wheel';
import { getRepo } from '../store';

export interface EcoDeps {
  onClose(): void;
}

type Tab = 'wheel' | 'vip' | 'shop' | 'ticket';

function injectStyle(): void {
  if (document.getElementById('ecoS')) return;
  const st = document.createElement('style');
  st.id = 'ecoS';
  st.textContent = `
  .ecoRoot{position:absolute;inset:0;z-index:18;background:var(--bg-0);color:var(--txt);
    font-family:var(--font-ui);display:flex;flex-direction:column}
  .ecoTop{padding:calc(10px + env(safe-area-inset-top)) 14px 10px;
    border-bottom:1px solid var(--line-soft);display:flex;gap:10px;align-items:center;flex:0 0 auto}
  .ecoTop .grow{flex:1;min-width:0}
  .ecoTop .ttl{font-size:16px;letter-spacing:.14em}
  .ecoTop .sub{font-size:10px;color:var(--txt-mute)}
  .ecoBtn{min-height:38px;padding:0 13px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .ecoBtn.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12);color:#EAFBF1}
  .ecoBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .ecoBtn[disabled]{opacity:.35}
  .ecoTabs{display:flex;gap:6px;padding:8px 14px;overflow-x:auto;flex:0 0 auto;
    border-bottom:1px solid var(--line-soft)}
  .ecoTabs::-webkit-scrollbar{height:0}
  .ecoBody{flex:1;overflow-y:auto;min-height:0}
  .ecoRow{display:flex;gap:10px;align-items:center;border:1px solid var(--line-soft);
    border-radius:14px;padding:10px 12px;background:linear-gradient(180deg,var(--bg-2),var(--bg-1))}
  .ecoRow .grow{flex:1;min-width:0}
  .ecoRow .nm{font-size:13px}
  .ecoRow .ds{font-size:10px;color:var(--txt-mute);line-height:1.4}
  .ecoGrid{padding:14px;display:grid;gap:8px;align-content:start}
  .ecoToast{position:fixed;left:14px;right:14px;bottom:16px;z-index:26;padding:10px 12px;
    border-radius:14px;font-size:12px;background:var(--bg-1);border:1px solid var(--line)}
  .ecoToast.bad{border-color:rgba(255,77,126,.55);color:var(--bad)}
  .ecoToast.ok{border-color:rgba(70,240,144,.55);color:var(--ok)}
  `;
  document.head.appendChild(st);
}

export function mountEconomy(host: HTMLElement, deps: EcoDeps): { open(): void; close(): void } {
  injectStyle();

  let tab: Tab = 'wheel';
  let toast: { text: string; ok: boolean } | null = null;
  let timer = 0;
  let wheel: ReturnType<typeof mountWheel> | null = null;

  function flash(text: string, ok: boolean): void {
    toast = { text, ok };
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      toast = null;
      render();
    }, 2400);
  }

  function render(): void {
    const repo = getRepo();
    const w = repo.wallet();
    const vipActive = repo.vipActive();
    const lot = repo.state.lottery;

    const tabs: [Tab, string][] = [
      ['wheel', 'колесо'],
      ['vip', 'допуск'],
      ['shop', 'склад'],
      ['ticket', 'банкнота'],
    ];

    const tabBtns = tabs
      .map(
        ([id, name]) => `<button class="ecoBtn ${tab === id ? 'on' : ''}" data-tab="${id}">${name}</button>`
      )
      .join('');

    host.innerHTML = `
      <div class="ecoRoot">
        <div class="ecoTop">
          <div class="grow">
            <div class="ttl">Оборот</div>
            <div class="sub">биты ${w.bits} · ключи ${w.keys} · импульсы ${w.impulse}${
      vipActive ? ' · допуск активен' : ''
    }</div>
          </div>
          <button class="ecoBtn bad" id="ecoClose">Назад</button>
        </div>

        <div class="ecoTabs">${tabBtns}</div>

        <div class="ecoBody" id="ecoBody"></div>

        ${toast ? `<div class="ecoToast ${toast.ok ? 'ok' : 'bad'}">${toast.text}</div>` : ''}
      </div>`;

    host.querySelector<HTMLButtonElement>('#ecoClose')?.addEventListener('click', () => {
      if (wheel) {
        wheel.close();
        wheel = null;
      }
      deps.onClose();
    });

    host.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = (btn.dataset.tab ?? 'wheel') as Tab;
        if (next !== 'wheel' && wheel) {
          wheel.close();
          wheel = null;
        }
        tab = next;
        render();
      });
    });

    const body = host.querySelector<HTMLElement>('#ecoBody');
    if (!body) return;

    if (tab === 'wheel') {
      if (wheel) wheel.close();
      wheel = mountWheel(body, { onClose: () => deps.onClose() });
      wheel.open();
      return;
    }

    if (tab === 'vip') {
      body.innerHTML = `<div class="ecoGrid">${VIP.tiers
        .map(
          (t) => `<div class="ecoRow">
            <div class="grow"><div class="nm">${t.name}</div>
            <div class="ds">${t.hours} ч · привилегии: ${t.perks.join(', ')}</div></div>
            <button class="ecoBtn ${w.keys >= t.priceKeys ? 'on' : ''}" data-vip="${t.id}" ${
            w.keys >= t.priceKeys ? '' : 'disabled'
          }>${t.priceKeys} ключ.</button>
          </div>`
        )
        .join('')}
        <div class="ds">допуск не даёт силы: только удобство и оформление.</div>
      </div>`;

      body.querySelectorAll<HTMLButtonElement>('[data-vip]').forEach((btn) => {
        btn.addEventListener('click', () => {
          try {
            repo.vipBuy(btn.dataset.vip ?? '');
            flash('допуск выдан', true);
          } catch (e) {
            flash(e instanceof Error ? e.message : 'не вышло', false);
          }
        });
      });
      return;
    }

    if (tab === 'shop') {
      const sections = SHOP.sections.length > 0 ? SHOP.sections : ['склад'];
      body.innerHTML = `<div class="ecoGrid">${sections
        .map((sec) => {
          const list = SHOP.entries.filter((e) => e.section === sec);
          if (list.length === 0) return '';
          return `<div class="ds" style="margin-top:6px">${sec}</div>${list
            .map(
              (e) => `<div class="ecoRow">
                <div class="grow"><div class="nm">${e.name}</div>
                <div class="ds">${e.itemId} · лимит ${e.limitPerDay}/сут</div></div>
                <button class="ecoBtn ${
                  w.bits >= e.priceBits && w.keys >= e.priceKeys ? 'on' : ''
                }" data-buy="${e.id}">${e.priceKeys > 0 ? e.priceKeys + ' ключ.' : e.priceBits + ' бит'}</button>
              </div>`
            )
            .join('')}`;
        })
        .join('')}
      </div>`;

      body.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
        btn.addEventListener('click', () => {
          try {
            repo.shopBuy(btn.dataset.buy ?? '');
            flash('внесено в опись', true);
          } catch (e) {
            flash(e instanceof Error ? e.message : 'не вышло', false);
          }
        });
      });
      return;
    }

    body.innerHTML = `<div class="ecoGrid">
      <div class="ecoRow"><div class="grow"><div class="nm">банкнота</div>
      <div class="ds">три отметки рекламы или пять срезов дают один номер ${LOTTERY.minNumber}–${LOTTERY.maxNumber}</div></div>
      <button class="ecoBtn on" id="lotAd">Отметка рекламы</button></div>
      <div class="ecoRow"><div class="grow"><div class="nm">мои номера</div>
      <div class="ds">${lot.tickets.length} шт · в сутки ${lot.adsToday}/${LOTTERY.adsPerTicket}</div></div>
      <button class="ecoBtn on" id="lotAdd">Взять номер</button></div>
      <div class="ecoRow"><div class="grow"><div class="nm">розыгрыш</div>
      <div class="ds">призовой фонд ${LOTTERY.poolBits} бит · 80/15/5 по совпадениям</div></div>
      <button class="ecoBtn" id="lotDraw">Разыграть</button></div>
    </div>`;

    body.querySelector<HTMLButtonElement>('#lotAd')?.addEventListener('click', () => {
      repo.ticketAdUsed();
      flash('отметка принята', true);
    });

    body.querySelector<HTMLButtonElement>('#lotAdd')?.addEventListener('click', () => {
      try {
        const t = repo.ticketAdd();
        flash(`номер ${t.number}`, true);
      } catch (e) {
        flash(e instanceof Error ? e.message : 'не вышло', false);
      }
    });

    body.querySelector<HTMLButtonElement>('#lotDraw')?.addEventListener('click', () => {
      try {
        const d = repo.lotteryDraw();
        flash(`выпало ${d.number} · совпадений ${d.payouts.length}`, true);
      } catch (e) {
        flash(e instanceof Error ? e.message : 'не вышло', false);
      }
    });

    void WHEEL;
  }

  return {
    open(): void {
      host.hidden = false;
      tab = 'wheel';
      render();
    },
    close(): void {
      if (wheel) {
        wheel.close();
        wheel = null;
      }
      window.clearTimeout(timer);
      host.hidden = true;
      host.innerHTML = '';
    },
  };
}
