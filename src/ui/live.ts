import {
  botFinal, botNameFor, isLiveMode, liveModeIds, mySide, winnerOf,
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
  .livRoot{position:absolute;inset:0;z-index:19;background:var(--bg-0);color:var(--txt);
    font-family:var(--font-ui);display:flex;flex-direction:column}
  .livTop{padding:calc(10px + env(safe-area-inset-top)) 14px 10px;
    border-bottom:1px solid var(--line-soft);display:flex;gap:10px;align-items:center;flex:0 0 auto}
  .livTop .grow{flex:1;min-width:0}
  .livTop .ttl{font-size:16px;letter-spacing:.14em}
  .livTop .sub{font-size:10px;color:var(--txt-mute)}
  .livBtn{min-height:38px;padding:0 13px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .livBtn.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12);color:#EAFBF1}
  .livBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .livBtn[disabled]{opacity:.35}
  .livScroll{flex:1;overflow-y:auto;padding:14px;display:grid;gap:10px;align-content:start}
  .livSec{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--txt-mute);
    display:flex;align-items:center;gap:10px;margin-top:4px}
  .livSec::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
  .livNote{font-size:11px;color:var(--txt-dim);line-height:1.55}
  .livModes{display:flex;gap:6px;flex-wrap:wrap}
  .livCard{border:1px solid var(--line-soft);border-radius:14px;padding:12px 14px;
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1));display:grid;gap:6px}
  .livCard .nm{font-size:14px}
  .livCard .ds{font-size:10px;color:var(--txt-mute);line-height:1.5}
  .livCard .sc{font-size:11px;color:var(--ok)}
  .livCard .rw{display:flex;gap:8px;flex-wrap:wrap;margin-top:2px}
  .livInput{width:100%;min-height:44px;padding:10px 12px;border-radius:12px;
    border:1px solid var(--line);background:var(--bg-2);color:var(--txt);
    font-family:inherit;font-size:18px;letter-spacing:.34em;text-align:center}
  .livToast{position:fixed;left:14px;right:14px;bottom:16px;z-index:26;padding:10px 12px;
    border-radius:14px;font-size:12px;background:var(--bg-1);border:1px solid var(--line)}
  .livToast.ok{border-color:rgba(70,240,144,.55);color:var(--ok)}
  .livToast.bad{border-color:rgba(255,77,126,.55);color:var(--bad)}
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
        }>${modeName(id)}</button>`;
      })
      .join('');

    const rows = rooms
      .map((r) => {
        const side = mySide(r, me.id);
        const mine = side !== null;
        const bot = botFinal(r);
        const win = winnerOf(r);
        const verdict = win ? (win === 'draw' ? 'ровно' : win === side ? 'победа' : 'поражение') : '';

        return `<div class="livCard">
          <div class="nm">${modeName(r.modeId)} · код ${r.code}</div>
          <div class="ds">${r.hostName} ${r.hostScore} · ${r.guestName ?? '—'} ${
          r.guestScore
        } · призрак ${bot}</div>
          <div class="sc">${
            r.status === 'done' ? (verdict ? 'закрыта · ' + verdict : 'закрыта') : r.status === 'waiting' ? 'ждёт второго' : 'идёт'
          }</div>
          <div class="rw">
            ${
              mine && r.status !== 'done'
                ? `<button class="livBtn on" data-run="${r.id}">Пройти</button>`
                : `<button class="livBtn" data-join="${r.id}" ${
                    r.status === 'waiting' ? '' : 'disabled'
                  }>Войти</button>`
            }
          </div>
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
          <div class="grow">
            <div class="ttl">Канал</div>
            <div class="sub">${me.nick} · комнат ${rooms.length}</div>
          </div>
          <button class="livBtn bad" id="livClose">Назад</button>
        </div>

        <div class="livScroll">
          <div class="livNote">общий seed: у всех в комнате одинаковый мир и одинаковые волны. соперник идёт призраком и не мешает.</div>

          <div class="livSec">создать комнату</div>
          <div class="livModes">${modeChips}</div>
          <button class="livBtn on" id="livCreate" ${canRun(pickMode) ? '' : 'disabled'}>Создать</button>

          <div class="livSec">войти по коду</div>
          <input class="livInput" id="livCode" inputmode="numeric" maxlength="6" placeholder="000000" value="${codeInput}" />
          <button class="livBtn" id="livJoinCode">Войти</button>

          <div class="livSec">комнаты</div>
          ${rows || '<div class="livNote">комнат пока нет</div>'}

          <div class="livSec">прошлые заходы</div>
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
        const room = store.join(btn.dataset.join ?? '', me.id, me.nick);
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
        const room = store.byId(btn.dataset.run ?? '');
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
    },
    close(): void {
      window.clearTimeout(timer);
      host.hidden = true;
      host.innerHTML = '';
    },
  };
}
