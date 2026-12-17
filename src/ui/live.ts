import {
  botFinal, botNameFor, isLiveMode, liveModeIds, mySide, roomCode,
  type LiveRoom,
} from '../sim/live';
import { MODE_BY_ID, MODES } from '../sim/content';
import { modeUnlocked } from '../sim/campaign';
import { LiveStore } from '../store/liveStore';
import { getRepo } from '../store';

export interface LiveDeps {
  onStart(room: LiveRoom): void;
  onClose(): void;
}

function injectStyle(): void {
  if (document.getElementById('livS')) return;
  const st = document.createElement('style');
  st.id = 'livS';
  st.textContent = `
  .livRoot { position:absolute; inset:0; z-index:19; background:var(--bg-base,#0B0E14);
    color:var(--text-primary,#E6EDF3); font-family: ui-monospace, monospace;
    display:flex; flex-direction:column; }
  .livTop { padding:calc(10px + env(safe-area-inset-top)) 12px 10px;
    border-bottom:1px solid var(--stroke-soft,#1B2233); display:flex; gap:10px; align-items:center; }
  .livTop .grow { flex:1; font-size:13px; letter-spacing:.06em; }
  .livBtn { min-height:40px; padding:0 12px; border-radius:8px; border:1px solid var(--stroke-base,#2A3446);
    background:var(--bg-panel,#121826); color:var(--text-primary,#E6EDF3); font-family:inherit; font-size:12px; }
  .livBtn.on { border-color:rgba(57,255,136,.55); background:rgba(57,255,136,.1); }
  .livBtn.bad { border-color:rgba(255,46,136,.45); }
  .livBtn[disabled] { opacity:.35; }
  .livScroll { flex:1; overflow-y:auto; padding:12px; display:grid; gap:8px; align-content:start; }
  .livRow { border:1px solid var(--stroke-soft,#1B2233); border-radius:8px; padding:8px 10px;
    background:var(--bg-field,#0F1420); display:grid; gap:4px; }
  .livRow .nm { font-size:12px; }
  .livRow .ds { font-size:10px; color:var(--text-dim,#8C97A8); line-height:1.4; }
  .livNote { font-size:11px; color:var(--text-dim,#8C97A8); line-height:1.5; }
  .livInput { width:100%; min-height:40px; padding:8px 10px; border-radius:8px;
    border:1px solid var(--stroke-base,#2A3446); background:var(--bg-field,#0F1420);
    color:var(--text-primary,#E6EDF3); font-family:inherit; font-size:14px; letter-spacing:.2em; }
  .livToast { position:fixed; left:12px; right:12px; bottom:14px; z-index:26; padding:10px 12px;
    border-radius:8px; font-size:12px; background:var(--bg-panel,#121826); border:1px solid var(--stroke-base,#2A3446); }
  .livToast.ok { border-color:rgba(57,255,136,.55); color:#39FF88; }
  .livToast.bad { border-color:rgba(255,46,136,.55); color:#FF2E88; }
  `;
  document.head.appendChild(st);
}

function modeName(id: string): string {
  return MODE_BY_ID.get(id)?.name ?? id;
}

export function mountLive(host: HTMLElement, deps: LiveDeps): { open(): void; close(): void } {
  injectStyle();
  const store = new LiveStore();
  let pickMode = liveModeIds()[0]!;
  let codeInput = '';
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

  function canRun(modeId: string): boolean {
    const mode = MODES.find((m) => m.id === modeId);
    if (!mode) return false;
    return modeUnlocked(mode, getRepo().campaignGet());
  }

  function render(): void {
    const repo = getRepo();
    const me = repo.state.player;
    const rooms = store.rooms();
    const hist = store.state.history.slice(-8).reverse();

    const modeChips = liveModeIds()
      .map((id) => {
        const ok = canRun(id);
        return `<button class="livBtn ${pickMode === id ? 'on' : ''}" data-mode="${id}" ${
          ok ? '' : 'disabled'
        }>${modeName(id)}${ok ? '' : ' · закрыт'}</button>`;
      })
      .join('');

    const rows = rooms
      .map((r) => {
        const side = mySide(r, me.id);
        const mine = side !== null;
        const bot = botFinal(r);
        const done = r.status === 'done';
        return `<div class="livRow">
          <div class="nm">${modeName(r.modeId)} · код ${r.code}</div>
          <div class="ds">${r.hostName} ${r.hostScore} · ${r.guestName ?? '—'} ${r.guestScore} · призрак ${bot}</div>
          <div class="ds">${done ? 'закрыта' : r.status === 'waiting' ? 'ждёт второго' : 'идёт'}</div>
          ${
            mine && !done
              ? `<button class="livBtn on" data-run="${r.id}">Пройти</button>`
              : `<button class="livBtn" data-join="${r.id}" ${r.status === 'waiting' ? '' : 'disabled'}>Войти</button>`
          }
        </div>`;
      })
      .join('');

    const histRows = hist
      .map(
        (h) =>
          `<div class="livNote">${modeName(h.modeId)} · ты ${h.myScore} · призрак ${h.botScore} · ${
            h.won ? 'победа' : 'не вышло'
          }</div>`
      )
      .join('');

    host.innerHTML = `
      <div class="livRoot">
        <div class="livTop">
          <div class="grow">Канал · ${me.nick}</div>
          <button class="livBtn bad" id="livClose">Назад</button>
        </div>
        <div class="livScroll">
          <div class="livNote">общий seed: у всех в комнате одинаковый мир. соперник идёт как призрак и не мешает.</div>
          <div class="livNote">создать комнату</div>
          <div class="livNote" style="display:flex;gap:6px;flex-wrap:wrap">${modeChips}</div>
          <button class="livBtn on" id="livCreate" ${canRun(pickMode) ? '' : 'disabled'}>Создать</button>
          <div class="livNote">войти по коду</div>
          <input class="livInput" id="livCode" inputmode="numeric" maxlength="6" placeholder="000000" value="${codeInput}" />
          <button class="livBtn" id="livJoinCode">Войти</button>
          <div class="livNote">комнаты</div>
          ${rows || '<div class="livNote">комнат нет</div>'}
          <div class="livNote">прошлые заходы</div>
          ${histRows || '<div class="livNote">история пуста</div>'}
        </div>
        ${toast ? `<div class="livToast ${toast.ok ? 'ok' : 'bad'}">${toast.text}</div>` : ''}
      </div>`;

    host.querySelector<HTMLButtonElement>('#livClose')?.addEventListener('click', () => deps.onClose());

    host.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pickMode = btn.dataset.mode ?? pickMode;
        codeInput = '';
        render();
      });
    });

    const codeEl = host.querySelector<HTMLInputElement>('#livCode');
    codeEl?.addEventListener('input', () => {
      codeInput = codeEl.value.replace(/[^\d]/g, '').slice(0, 6);
      codeEl.value = codeInput;
    });

    host.querySelector<HTMLButtonElement>('#livCreate')?.addEventListener('click', () => {
      if (!canRun(pickMode)) {
        flash('режим ещё закрыт контуром', false);
        return;
      }
      const seed = Math.floor(Math.random() * 1e9);
      const room = store.create(pickMode, seed, me.id, me.nick);
      store.join(room.id, 'bot', botNameFor(seed));
      flash(`комната ${room.code}`, true);
      render();
    });

    host.querySelector<HTMLButtonElement>('#livJoinCode')?.addEventListener('click', () => {
      const room = store.byCode(codeInput);
      if (!room) {
        flash('комната не найдена', false);
        return;
      }
      store.join(room.id, me.id, me.nick);
      flash(`вошёл в ${room.code}`, true);
      render();
    });

    host.querySelectorAll<HTMLButtonElement>('[data-join]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.join ?? '';
        const room = store.join(id, me.id, me.nick);
        if (!room) {
          flash('в комнате уже двое', false);
          return;
        }
        flash('вошёл', true);
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-run]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.run ?? '';
        const room = store.byId(id);
        if (!room) return;
        if (!isLiveMode(room.modeId)) {
          flash('это не канальный режим', false);
          return;
        }
        deps.onStart(room);
      });
    });
  }

  return {
    open(): void {
      host.hidden = false;
      render();
      void roomCode;
    },
    close(): void {
      host.hidden = true;
      host.innerHTML = '';
    },
  };
}
