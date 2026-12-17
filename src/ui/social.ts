import { T } from '../content/strings';
import { getRepo } from '../store';
import { SocialStore } from '../store/socialStore';
import { botGhost, roomWinner } from '../sim/social';
import { ITEM_BY_ID } from '../store/defs';

export interface SocialDeps {
  onClose(): void;
}

type Tab = 'exchange' | 'mail' | 'clan' | 'live';

function injectStyle(): void {
  if (document.getElementById('socStyle')) return;
  const st = document.createElement('style');
  st.id = 'socStyle';
  st.textContent = `
  .socRoot { position:absolute; inset:0; z-index:19; background:#0B0E14; color:#E6EDF3;
    font-family: ui-monospace, monospace; display:flex; flex-direction:column; }
  .socTop { padding:10px 12px; border-bottom:1px solid #1B2233; display:flex; gap:10px; align-items:center; }
  .socTop .grow { flex:1; font-size:13px; }
  .socBtn { min-height:38px; padding:0 12px; border-radius:6px; border:1px solid #2A3446;
    background:#121826; color:#E6EDF3; font-family:inherit; font-size:12px; }
  .socBtn.on { border-color:rgba(57,255,136,.55); background:rgba(57,255,136,.1); }
  .socBtn.bad { border-color:rgba(255,46,136,.45); }
  .socBtn[disabled] { opacity:.35; }
  .socTabs { display:flex; gap:6px; padding:8px 12px; border-bottom:1px solid #1B2233; overflow-x:auto; }
  .socScroll { flex:1; overflow-y:auto; padding:12px; display:grid; gap:8px; }
  .socRow { border:1px solid #1B2233; border-radius:8px; padding:8px 10px; background:#0F1420; display:grid; gap:4px; }
  .socRow .nm { font-size:12px; }
  .socRow .sub { font-size:10px; opacity:.55; line-height:1.4; }
  .socRow .rw { display:flex; gap:6px; flex-wrap:wrap; }
  .socNote { font-size:11px; opacity:.5; line-height:1.5; }
  .socToast { position:fixed; left:12px; right:12px; bottom:14px; z-index:25; padding:10px 12px;
    border-radius:6px; font-size:12px; background:#121826; border:1px solid #2A3446; }
  .socToast.ok { border-color:rgba(57,255,136,.55); color:#39FF88; }
  .socToast.bad { border-color:rgba(255,46,136,.55); color:#FF2E88; }
  `;
  document.head.appendChild(st);
}

export function mountSocial(host: HTMLElement, deps: SocialDeps): { open(): void; close(): void } {
  injectStyle();
  const social = new SocialStore();
  let tab: Tab = 'exchange';
  let toast: { text: string; ok: boolean } | null = null;
  let timer = 0;
  let giveSel: string[] = [];
  let wantSel: string[] = [];

  function flash(text: string, ok: boolean): void {
    toast = { text, ok };
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      toast = null;
      render();
    }, 2800);
  }

  function itemName(id: string): string {
    const def = ITEM_BY_ID.get(id);
    return def ? def.name : id;
  }

  function render(): void {
    const repo = getRepo();
    const me = repo.state.player;
    const tabs: [Tab, string][] = [
      ['exchange', 'Обмен'],
      ['mail', 'Почта'],
      ['clan', 'Клан'],
      ['live', 'Канал'],
    ];

    let body = '';
    if (tab === 'exchange') body = exchangeBody();
    else if (tab === 'mail') body = mailBody();
    else if (tab === 'clan') body = clanBody();
    else body = liveBody();

    host.innerHTML = `
      <div class="socRoot">
        <div class="socTop">
          <div class="grow">Связи · ${me.nick} · ${me.code}</div>
          <button class="socBtn bad" id="socClose">${T.back}</button>
        </div>
        <div class="socTabs">
          ${tabs.map(([id, name]) => `<button class="socBtn ${tab === id ? 'on' : ''}" data-tab="${id}">${name}</button>`).join('')}
        </div>
        <div class="socScroll">${body}</div>
        ${toast ? `<div class="socToast ${toast.ok ? 'ok' : 'bad'}">${toast.text}</div>` : ''}
      </div>`;

    host.querySelector<HTMLButtonElement>('#socClose')?.addEventListener('click', () => deps.onClose());
    host.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tab = (btn.dataset.tab ?? 'exchange') as Tab;
        render();
      });
    });

    if (tab === 'exchange') bindExchange();
    if (tab === 'mail') bindMail();
    if (tab === 'clan') bindClan();
    if (tab === 'live') bindLive();
  }

  function inventoryTradable(): string[] {
    const repo = getRepo();
    const me = repo.state.player.id;
    return repo.state.items
      .filter((i) => i.ownerId === me && i.tradableAfter <= Date.now())
      .map((i) => i.defId);
  }

  function exchangeBody(): string {
    const repo = getRepo();
    const me = repo.state.player;
    const mine = inventoryTradable();
    const offers = social.offersOpen();

    const pickRow = (list: string[], sel: string[], attr: string): string =>
      list
        .slice(0, 20)
        .map(
          (id, i) =>
            `<button class="socBtn ${sel.includes(id) ? 'on' : ''}" data-${attr}="${id}">
               ${itemName(id)} #${i + 1}
             </button>`
        )
        .join('');

    const offerRows = offers
      .map((o) => {
        const mineOffer = o.fromId === me.id;
        return `<div class="socRow">
          <div class="nm">${o.fromName} → ${o.toId ? 'выбранному' : 'всем'}</div>
          <div class="sub">отдаёт: ${o.give.map(itemName).join(', ') || '—'}<br>
          просит: ${o.want.map(itemName).join(', ') || '—'}</div>
          <div class="rw">
            ${mineOffer
              ? `<button class="socBtn bad" data-cancel="${o.id}">Снять</button>`
              : `<button class="socBtn on" data-accept="${o.id}">Принять</button>`}
          </div>
        </div>`;
      })
      .join('');

    return `
      <div class="socNote">обмен только экземплярами · задержка 72 ч · эпики не чаще раза в 30 дней</div>
      <div class="socNote">отдать: ${giveSel.map(itemName).join(', ') || '—'}</div>
      <div class="rw">${pickRow(mine, giveSel, 'give')}</div>
      <div class="socNote">просить: ${wantSel.map(itemName).join(', ') || '—'}</div>
      <div class="rw">${pickRow(mine, wantSel, 'want')}</div>
      <button class="socBtn on" id="offerMake">Предложить</button>
      ${offerRows || '<div class="socNote">предложений нет</div>'}`;
  }

  function bindExchange(): void {
    host.querySelectorAll<HTMLButtonElement>('[data-give]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.give ?? '';
        giveSel = giveSel.includes(id) ? giveSel.filter((x) => x !== id) : [...giveSel, id].slice(0, 5);
        render();
      });
    });
    host.querySelectorAll<HTMLButtonElement>('[data-want]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.want ?? '';
        wantSel = wantSel.includes(id) ? wantSel.filter((x) => x !== id) : [...wantSel, id].slice(0, 5);
        render();
      });
    });
    host.querySelector<HTMLButtonElement>('#offerMake')?.addEventListener('click', () => {
      if (giveSel.length === 0) {
        flash('нужно выбрать, что отдать', false);
        return;
      }
      const me = getRepo().state.player;
      social.offerMake(me.id, me.nick, giveSel, wantSel, null);
      giveSel = [];
      wantSel = [];
      flash('предложение выставлено', true);
      render();
    });
    host.querySelectorAll<HTMLButtonElement>('[data-accept]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.accept ?? '';
        const offer = social.offerById(id);
        if (!offer) return;
        const repo = getRepo();
        const me = repo.state.player;
        const have = repo.state.items.filter(
          (i) => i.ownerId === me.id && offer.want.includes(i.defId) && i.tradableAfter <= Date.now()
        );
        if (have.length === 0) {
          flash('у тебя нет того, что просят', false);
          return;
        }
        try {
          const mineInst = repo.state.items.find(
            (i) => i.ownerId === me.id && offer.give.includes(i.defId)
          );
          if (mineInst) repo.transfer(mineInst.id, me.id);
          social.offerStatus(id, 'accepted');
          social.mailAdd(me.id, 'system', 'Сделка закрыта', 'Предложение принято. Экземпляры переписаны в опись.', { fromName: offer.fromName });
          flash('сделка закрыта', true);
        } catch (e) {
          flash(e instanceof Error ? e.message : 'не вышло', false);
        }
        render();
      });
    });
    host.querySelectorAll<HTMLButtonElement>('[data-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        social.offerStatus(btn.dataset.cancel ?? '', 'cancelled');
        render();
      });
    });
  }

  function mailBody(): string {
    const repo = getRepo();
    const me = repo.state.player;
    const list = social.mailList(me.id);

    const rows = list
      .map(
        (m) => `<div class="socRow">
          <div class="nm">${m.subject}</div>
          <div class="sub">${m.fromName} · ${new Date(m.createdAt).toISOString().slice(0, 10)}<br>${m.body}</div>
          <div class="sub">${m.bits ? m.bits + ' бит · ' : ''}${m.attachments.map(itemName).join(', ')}</div>
          <div class="rw">
            <button class="socBtn ${m.claimed ? '' : 'on'}" data-claim="${m.id}" ${m.claimed ? 'disabled' : ''}>
              ${m.claimed ? 'внесено' : 'Внести'}
            </button>
          </div>
        </div>`
      )
      .join('');

    return `<div class="socNote">системные письма, награды и лента клана · хранение 30 дней</div>${
      rows || '<div class="socNote">почта пуста</div>'
    }`;
  }

  function bindMail(): void {
    host.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.claim ?? '';
        const m = social.mailClaim(id);
        if (!m) return;
        const repo = getRepo();
        if (m.bits > 0) repo.credit('bits', m.bits, 'manual');
        for (const defId of m.attachments) {
          try {
            repo.grantItem(defId, 'mail');
          } catch {
            social.mailAdd(m.toId, 'return', 'Не вошло в опись', `Экземпляр ${defId} вернулся письмом.`, {
              attachments: [defId],
            });
          }
        }
        flash('внесено в опись', true);
        render();
      });
    });
  }

  function clanBody(): string {
    const repo = getRepo();
    const me = repo.state.player;
    const clan = social.clanOf(me.id);
    const npc = social.npcClanGet();

    if (!clan) {
      const rows = social
        .clans()
        .map(
          (c) => `<div class="socRow">
            <div class="nm">${c.name} [${c.tag}]</div>
            <div class="sub">${c.members.length}/${c.maxMembers} · тотал ${c.weeklyScore} · ${c.npc ? 'архивный' : 'живой'}</div>
            <div class="rw"><button class="socBtn on" data-join="${c.id}">Вступить</button></div>
          </div>`
        )
        .join('');
      return `<div class="socNote">кланов пока нет или ты вне их · рабочий клан: ${npc.name}</div>${rows}`;
    }

    const members = clan.members
      .slice()
      .sort((a, b) => b.contribution - a.contribution)
      .map(
        (m) => `<div class="socRow">
          <div class="nm">${m.name} · ${m.role}</div>
          <div class="sub">вклад ${m.contribution}</div>
        </div>`
      )
      .join('');

    return `
      <div class="socNote">${clan.name} [${clan.tag}] · ${clan.members.length}/${clan.maxMembers} · тотал ${clan.weeklyScore}</div>
      <div class="rw">
        <button class="socBtn on" id="clanDeposit">Внести 100 бит</button>
        <button class="socBtn bad" id="clanLeave">Выйти</button>
      </div>
      ${members}`;
  }

  function bindClan(): void {
    const repo = getRepo();
    const me = repo.state.player;
    host.querySelectorAll<HTMLButtonElement>('[data-join]').forEach((btn) => {
      btn.addEventListener('click', () => {
        social.clanJoin(btn.dataset.join ?? '', me.id, me.nick);
        flash('в клане', true);
        render();
      });
    });
    host.querySelector<HTMLButtonElement>('#clanDeposit')?.addEventListener('click', () => {
      try {
        repo.spend('bits', 100, 'clan');
        social.clanDeposit(me.id, 100);
        flash('вклад внесён', true);
      } catch (e) {
        flash(e instanceof Error ? e.message : 'не хватает бит', false);
      }
      render();
    });
    host.querySelector<HTMLButtonElement>('#clanLeave')?.addEventListener('click', () => {
      social.clanLeave(me.id);
      flash('вышел из клана', true);
      render();
    });
  }

  function liveBody(): string {
    const repo = getRepo();
    const me = repo.state.player;
    const rooms = social.rooms;

    const rows = rooms
      .map((r) => {
        const w = roomWinner(r);
        const ghost = botGhost(r.seed, r.modeId, 260);
        return `<div class="socRow">
          <div class="nm">${r.modeId} · код ${r.code}</div>
          <div class="sub">${r.hostName} ${r.hostScore} · ${r.guestName ?? 'ждёт'} ${r.guestScore}<br>
          состояние ${r.status} · соперник-запись: ${ghost.name} ${ghost.score}${w ? ' · итог: ' + w : ''}</div>
          <div class="rw">
            ${r.status === 'waiting'
              ? `<button class="socBtn on" data-join-room="${r.id}">Войти</button>`
              : `<button class="socBtn" data-run-room="${r.id}">Пройти</button>`}
          </div>
        </div>`;
      })
      .join('');

    return `
      <div class="socNote">живые забеги идут по общему seed · окна появления ограничены · приватные комнаты по коду</div>
      <button class="socBtn on" id="roomCreate">Создать комнату</button>
      ${rows || '<div class="socNote">комнат нет</div>'}`;
  }

  function bindLive(): void {
    const me = getRepo().state.player;
    host.querySelector<HTMLButtonElement>('#roomCreate')?.addEventListener('click', () => {
      const seed = Math.floor(Math.random() * 1e9);
      const room = social.roomCreate('live_endurance', seed, me.id, me.nick);
      flash(`комната ${room.code}`, true);
      render();
    });
    host.querySelectorAll<HTMLButtonElement>('[data-join-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        social.roomJoin(btn.dataset.joinRoom ?? '', me.id, me.nick);
        render();
      });
    });
    host.querySelectorAll<HTMLButtonElement>('[data-run-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.runRoom ?? '';
        const room = social.roomById(id);
        if (!room) return;
        social.roomScore(id, 'host', room.hostScore || 180);
        flash('результат записан', true);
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
