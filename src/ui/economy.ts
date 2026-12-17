import { T } from '../content/strings';
import { LOTTERY, SHOP, VIP, WHEEL } from '../sim/content';
import { canBuy, priceOf, sectionRows } from '../sim/shop';
import { odds } from '../sim/lottery';
import { wheelChances, wheelEv } from '../sim/wheel';
import { getRepo } from '../store';
import type { SpinOutcome } from '../store/repo';
import type { LotteryTicket } from '../sim/lottery';

export interface EconomyDeps {
  onClose(): void;
}

type Tab = 'wheel' | 'shop' | 'market' | 'ticket' | 'vip';

function injectStyle(): void {
  if (document.getElementById('ecoStyle')) return;
  const st = document.createElement('style');
  st.id = 'ecoStyle';
  st.textContent = `
  .ecoRoot { position:absolute; inset:0; z-index:18; background:var(--bg-base,#0B0E14); color:var(--text-primary,#E6EDF3);
    font-family: ui-monospace, monospace; display:flex; flex-direction:column; }
  .ecoTop { padding:10px 12px; border-bottom:1px solid var(--stroke-soft,#1B2233); display:flex; gap:10px; align-items:center; }
  .ecoTop .grow { flex:1; font-size:13px; letter-spacing:.06em; }
  .ecoBtn { min-height:38px; padding:0 12px; border-radius:6px; border:1px solid var(--stroke-base,#2A3446);
    background:var(--bg-panel,#121826); color:var(--text-primary,#E6EDF3); font-family:inherit; font-size:12px; }
  .ecoBtn.on { border-color:rgba(57,255,136,.55); background:rgba(57,255,136,.1); }
  .ecoBtn.bad { border-color:rgba(255,46,136,.45); }
  .ecoBtn[disabled] { opacity:.35; }
  .ecoTabs { display:flex; gap:6px; padding:8px 12px; border-bottom:1px solid var(--stroke-soft,#1B2233); overflow-x:auto; }
  .ecoScroll { flex:1; overflow-y:auto; padding:12px; display:grid; gap:8px; }
  .ecoRow { display:flex; gap:8px; align-items:center; justify-content:space-between;
    border:1px solid var(--stroke-soft,#1B2233); border-radius:8px; padding:8px 10px; background:var(--bg-field,#0F1420); }
  .ecoRow .nm { flex:1; font-size:12px; }
  .ecoRow .sub { font-size:10px; opacity:.55; }
  .ecoRow .pr { font-size:11px; color:#39FF88; white-space:nowrap; }
  .ecoNote { font-size:11px; opacity:.55; line-height:1.5; }
  .ecoToast { position:fixed; left:12px; right:12px; bottom:14px; z-index:25; padding:10px 12px;
    border-radius:6px; font-size:12px; background:var(--bg-panel,#121826); border:1px solid var(--stroke-base,#2A3446); }
  .ecoToast.ok { border-color:rgba(57,255,136,.55); color:#39FF88; }
  .ecoToast.bad { border-color:rgba(255,46,136,.55); color:#FF2E88; }
  `;
  document.head.appendChild(st);
}

export function mountEconomy(
  host: HTMLElement,
  deps: EconomyDeps
): { open(): void; close(): void } {
  injectStyle();
  let tab: Tab = 'wheel';
  let toast: { text: string; ok: boolean } | null = null;
  let toastTimer = 0;
  let lastSpin: SpinOutcome | null = null;
  let lastTicket: LotteryTicket | null = null;

  function flash(text: string, ok: boolean): void {
    toast = { text, ok };
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast = null;
      render();
    }, 2600);
  }

  function render(): void {
    const repo = getRepo();
    const w = repo.wallet();

    const tabs: [Tab, string][] = [
      ['wheel', T.wheelTab],
      ['shop', T.shopTab],
      ['market', T.marketTab],
      ['ticket', T.ticketTab],
      ['vip', T.vipTab],
    ];

    let body = '';
    if (tab === 'wheel') body = wheelBody();
    else if (tab === 'shop') body = shopBody('склад');
    else if (tab === 'market') body = shopBody('магазин') + shopBody('день') + shopBody('витрина');
    else if (tab === 'ticket') body = ticketBody();
    else body = vipBody();

    host.innerHTML = `
      <div class="ecoRoot">
        <div class="ecoTop">
          <div class="grow">${T.econTitle} · биты ${w.bits} · ключи ${w.keys} · импульсы ${w.impulse}</div>
          <button class="ecoBtn bad" id="ecoClose">${T.back}</button>
        </div>
        <div class="ecoTabs">
          ${tabs
            .map(([id, name]) => `<button class="ecoBtn ${tab === id ? 'on' : ''}" data-tab="${id}">${name}</button>`)
            .join('')}
        </div>
        <div class="ecoScroll">${body}</div>
        ${toast ? `<div class="ecoToast ${toast.ok ? 'ok' : 'bad'}">${toast.text}</div>` : ''}
      </div>`;

    host.querySelector<HTMLButtonElement>('#ecoClose')?.addEventListener('click', () => deps.onClose());
    host.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tab = (btn.dataset.tab ?? 'wheel') as Tab;
        render();
      });
    });

    if (tab === 'wheel') bindWheel();
    if (tab === 'shop' || tab === 'market') bindShop();
    if (tab === 'ticket') bindTicket();
    if (tab === 'vip') bindVip();
  }

  function wheelBody(): string {
    const repo = getRepo();
    const st = repo.state.wheel;
    const chances = wheelChances(WHEEL);
    const ev = wheelEv(WHEEL);
    const freeLeft = Math.max(0, WHEEL.freeSpins - (st.used - st.adUsed));
    const adLeft = Math.max(0, WHEEL.adSpins - st.adUsed);
    const pity = Math.max(0, WHEEL.pityAfter - st.pity);

    let lastLine = '';
    if (lastSpin) {
      const got = lastSpin.rewards
        .map((r) => `${r.type}${r.amount ? ' ' + r.amount : ''}${r.id ? ' ' + r.id : ''}`)
        .join(', ');
      lastLine = `<div class="ecoNote">последний: ${lastSpin.result.slotId} · ${got}</div>`;
    }

    const rows = chances
      .map((c) => {
        const slot = WHEEL.slots.find((s) => s.id === c.id);
        return `<div class="ecoRow"><div class="nm">${c.id}<div class="sub">${
          slot?.type ?? ''
        }</div></div><div class="pr">${c.pct}%</div></div>`;
      })
      .join('');

    return `
      <div class="ecoNote">${T.wheelChances} · ${T.wheelEv}: ${ev.toFixed(1)} бит · ${T.wheelPity}: ${pity}</div>
      <div class="ecoRow"><div class="nm">свободные спины<div class="sub">${freeLeft} из ${
        WHEEL.freeSpins
      }</div></div>
        <button class="ecoBtn on" id="spinFree" ${freeLeft > 0 ? '' : 'disabled'}>${T.wheelSpinFree}</button></div>
      <div class="ecoRow"><div class="nm">спины за рекламу<div class="sub">${adLeft} из ${WHEEL.adSpins}</div></div>
        <button class="ecoBtn" id="spinAd" ${adLeft > 0 ? '' : 'disabled'}>${T.wheelSpinAd}</button></div>
      <div class="ecoRow"><div class="nm">лимит в сутки<div class="sub">${st.used} из ${
        WHEEL.dailyCap
      }</div></div></div>
      ${lastLine}
      <div class="ecoNote">шансы</div>
      ${rows}`;
  }

  function bindWheel(): void {
    const repo = getRepo();

    function doSpin(kind: 'free' | 'ad'): void {
      try {
        const res = repo.wheelSpin(kind);
        lastSpin = res;
        flash(res.result.pityHit ? 'гарантия сработала' : `выпало: ${res.result.slotId}`, true);
      } catch (e) {
        flash(e instanceof Error ? e.message : T.wheelLimit, false);
      }
      render();
    }

    host.querySelector<HTMLButtonElement>('#spinFree')?.addEventListener('click', () => doSpin('free'));
    host.querySelector<HTMLButtonElement>('#spinAd')?.addEventListener('click', () => doSpin('ad'));
  }

  function shopBody(section: string): string {
    const repo = getRepo();
    const rows = sectionRows(SHOP, section);
    if (rows.length === 0) return `<div class="ecoNote">${T.shopEmpty}</div>`;

    const items = rows
      .map((e) => {
        const daily = section === 'день';
        const price = priceOf(e, SHOP, daily);
        const ok = canBuy(e, repo.state.shop);
        const pr = price.keys > 0 ? `${price.keys} ключей` : `${price.bits} бит`;
        return `<div class="ecoRow">
          <div class="nm">${e.itemId}<div class="sub">${e.section} · лимит ${e.limitPerDay}</div></div>
          <div class="pr">${pr}</div>
          <button class="ecoBtn ${ok ? 'on' : ''}" data-buy="${e.id}" ${ok ? '' : 'disabled'}>${
            T.shopBuy
          }</button>
        </div>`;
      })
      .join('');

    return `<div class="ecoNote">${section}</div>${items}`;
  }

  function bindShop(): void {
    const repo = getRepo();
    host.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.buy ?? '';
        try {
          repo.shopBuy(id);
          flash('внесено в опись', true);
        } catch (e) {
          flash(e instanceof Error ? e.message : T.shopLocked, false);
        }
        render();
      });
    });
  }

  function ticketBody(): string {
    const repo = getRepo();
    const st = repo.state.lottery;
    const o = odds(LOTTERY);

    const tickets = st.tickets
      .map(
        (t) =>
          `<div class="ecoRow"><div class="nm">${T.ticketNumber} ${t.number}<div class="sub">${new Date(t.at)
            .toISOString()
            .slice(0, 10)}</div></div></div>`
      )
      .join('');

    let lastLine = '';
    if (lastTicket) lastLine = `<div class="ecoNote">взята банкнота ${lastTicket.number}</div>`;

    return `
      <div class="ecoNote">${T.ticketPool}: ${LOTTERY.poolBits} бит · ${T.ticketDraw}: воскресенье ${
        LOTTERY.drawHourUtc
      }:00 UTC</div>
      <div class="ecoNote">${T.ticketOdds}: 5 → 1:${Math.round(1 / o.five)} · 4 → 1:${Math.round(
        1 / o.four
      )} · 3 → 1:${Math.round(1 / o.three)}</div>
      <div class="ecoRow"><div class="nm">${T.ticketBuy}<div class="sub">${
        LOTTERY.adsPerTicket
      } ${T.ticketAds} · ${LOTTERY.runsPerTicket} ${T.ticketRuns}</div></div>
        <button class="ecoBtn on" id="ticketAd">${T.ticketBuy}</button></div>
      <div class="ecoRow"><div class="nm">до лимита<div class="sub">${st.tickets.length} из ${
        LOTTERY.weeklyCap
      } в неделю</div></div></div>
      ${lastLine}
      ${tickets || `<div class="ecoNote">${T.ticketNone}</div>`}
      <div class="ecoNote">доли: ${LOTTERY.splitFive * 100}/${LOTTERY.splitFour * 100}/${
        LOTTERY.splitThree * 100
      } · приз только внутренний, реальные деньги не участвуют</div>`;
  }

  function bindTicket(): void {
    const repo = getRepo();
    host.querySelector<HTMLButtonElement>('#ticketAd')?.addEventListener('click', () => {
      try {
        for (let i = 0; i < LOTTERY.adsPerTicket; i++) repo.ticketAdUsed();
        lastTicket = repo.ticketAdd();
        flash('банкнота внесена', true);
      } catch (e) {
        flash(e instanceof Error ? e.message : 'лимит банкнот', false);
      }
      render();
    });
  }

  function vipBody(): string {
    const repo = getRepo();
    const active = repo.vipActive();
    const until = repo.state.vip.until;
    const tiers = VIP.tiers
      .map(
        (t) => `<div class="ecoRow">
          <div class="nm">${t.id}<div class="sub">${t.hours} ч · ${t.perks.join(', ')}</div></div>
          <div class="pr">${t.priceKeys} ключей</div>
          <button class="ecoBtn on" data-vip="${t.id}">${T.vipBuy}</button>
        </div>`
      )
      .join('');

    return `
      <div class="ecoNote">${
        active ? `${T.vipActive} ${new Date(until).toISOString().slice(0, 16).replace('T', ' ')}` : 'допуск закрыт'
      }</div>
      <div class="ecoNote">допуск даёт только удобство. Силы, урона и дропа в нём нет.</div>
      ${tiers}`;
  }

  function bindVip(): void {
    const repo = getRepo();
    host.querySelectorAll<HTMLButtonElement>('[data-vip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        try {
          repo.vipBuy(btn.dataset.vip ?? '');
          flash('допуск открыт', true);
        } catch (e) {
          flash(e instanceof Error ? e.message : T.shopLocked, false);
        }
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
