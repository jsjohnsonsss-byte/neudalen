import { T } from '../content/strings';
import { ACH, STATUSES, STATUS_BY_ID, STATUS_DATA } from '../sim/content';
import { claimable, progressOf, chainProgress } from '../sim/achievements';
import { unlockedStatuses, nextStatus, rankTitle } from '../sim/statuses';
import { getRepo } from '../store';

export interface AchDeps {
  onClose(): void;
}

type Tab = 'ach' | 'status';

function injectStyle(): void {
  if (document.getElementById('achStyle')) return;
  const st = document.createElement('style');
  st.id = 'achStyle';
  st.textContent = `
  .achRoot { position:absolute; inset:0; z-index:18; background:#0B0E14; color:#E6EDF3;
    font-family: ui-monospace, monospace; display:flex; flex-direction:column; }
  .achTop { padding:10px 12px; border-bottom:1px solid #1B2233; display:flex; gap:10px; align-items:center; }
  .achTop .grow { flex:1; font-size:13px; }
  .achBtn { min-height:38px; padding:0 12px; border-radius:6px; border:1px solid #2A3446;
    background:#121826; color:#E6EDF3; font-family:inherit; font-size:12px; }
  .achBtn.on { border-color:rgba(57,255,136,.55); background:rgba(57,255,136,.1); }
  .achBtn.bad { border-color:rgba(255,46,136,.45); }
  .achBtn[disabled] { opacity:.35; }
  .achTabs { display:flex; gap:6px; padding:8px 12px; border-bottom:1px solid #1B2233; }
  .achScroll { flex:1; overflow-y:auto; padding:12px; display:grid; gap:6px; }
  .achRow { border:1px solid #1B2233; border-radius:8px; padding:8px 10px; background:#0F1420;
    display:grid; gap:4px; }
  .achRow.done { border-color:rgba(57,255,136,.4); }
  .achRow.claimed { opacity:.55; }
  .achRow .nm { font-size:12px; }
  .achRow .ln { font-size:10px; opacity:.6; }
  .achRow .pg { font-size:10px; color:#39C46A; }
  .achRow .rw { display:flex; gap:8px; align-items:center; }
  .achNote { font-size:11px; opacity:.5; line-height:1.5; }
  .achToast { position:fixed; left:12px; right:12px; bottom:14px; z-index:25; padding:10px 12px;
    border-radius:6px; font-size:12px; background:#121826; border:1px solid #2A3446; }
  .achToast.ok { border-color:rgba(57,255,136,.55); color:#39FF88; }
  .achToast.bad { border-color:rgba(255,46,136,.55); color:#FF2E88; }
  `;
  document.head.appendChild(st);
}

export function mountAchievements(host: HTMLElement, deps: AchDeps): { open(): void; close(): void } {
  injectStyle();
  let tab: Tab = 'ach';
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
    const repo = getRepo();
    const st = repo.state;
    const ready = claimable(ACH, st.stats, st.achieved);
    const rows =
      tab === 'ach'
        ? ACH.visible
            .slice()
            .sort((a, b) => (st.achieved.includes(a.id) ? 1 : 0) - (st.achieved.includes(b.id) ? 1 : 0) || a.index - b.index)
            .map((a) => {
              const claimed = st.achieved.includes(a.id);
              const done = ready.some((r) => r.id === a.id);
              const pr = progressOf(a, st.stats);
              const chain = chainProgress(ACH, a.chain, st.achieved);
              const rw = a.rewards
                .map((r) => `${r.type}${r.amount ? ' ' + r.amount : ''}${r.id ? ' ' + r.id : ''}`)
                .join(' · ');
              return `<div class="achRow ${done ? 'done' : ''} ${claimed ? 'claimed' : ''}">
                <div class="nm">${a.hidden ? T.achHidden : a.name}</div>
                <div class="ln">${a.stat} · ${pr.now}/${pr.need} · ${T.achProgress} ${chain}/25</div>
                <div class="ln">${rw}</div>
                <div class="rw">
                  <div class="pg">${pr.pct}%</div>
                  <button class="achBtn ${done ? 'on' : ''}" data-claim="${a.id}" ${claimed || !done ? 'disabled' : ''}>
                    ${claimed ? T.achClaimed : T.achClaim}
                  </button>
                </div>
              </div>`;
            })
            .join('')
        : STATUSES
            .slice()
            .sort((a, b) => b.rank - a.rank || a.index - b.index)
            .slice(0, 120)
            .map((s) => {
              const shown = st.prog.statuses.includes(s.id);
              const open = (st.stats[s.stat] ?? 0) >= s.gte || shown;
              return `<div class="achRow ${open ? 'done' : ''} ${shown ? 'claimed' : ''}">
                <div class="nm">${s.name}</div>
                <div class="ln">ранг ${s.rank} · ${s.stat} ${s.gte} · ${s.frame}</div>
                <div class="rw">
                  <div class="pg">${open ? 'открыт' : T.statusLocked}</div>
                  <button class="achBtn ${shown ? 'on' : ''}" data-status="${s.id}" ${!open || shown ? 'disabled' : ''}>
                    ${shown ? T.statusShown : T.statusShow}
                  </button>
                </div>
              </div>`;
            })
            .join('');

    const hiddenCount = ACH.list.filter((a) => a.hidden && !st.achieved.includes(a.id)).length;

    host.innerHTML = `
      <div class="achRoot">
        <div class="achTop">
          <div class="grow">${T.achTitle} · внесено ${st.achieved.length} из ${ACH.list.length} · скрытых осталось ${hiddenCount}</div>
          <button class="achBtn on" id="achAll" ${ready.length ? '' : 'disabled'}>${T.achAll} (${ready.length})</button>
          <button class="achBtn bad" id="achClose">${T.back}</button>
        </div>
        <div class="achTabs">
          <button class="achBtn ${tab === 'ach' ? 'on' : ''}" data-tab="ach">${T.achTab}</button>
          <button class="achBtn ${tab === 'status' ? 'on' : ''}" data-tab="status">${T.achStatusTab}</button>
        </div>
        <div class="achScroll">${rows}</div>
        ${toast ? `<div class="achToast ${toast.ok ? 'ok' : 'bad'}">${toast.text}</div>` : ''}
      </div>`;

    host.querySelector<HTMLButtonElement>('#achClose')?.addEventListener('click', () => deps.onClose());
    host.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tab = (btn.dataset.tab ?? 'ach') as Tab;
        render();
      });
    });

    host.querySelector<HTMLButtonElement>('#achAll')?.addEventListener('click', () => {
      let n = 0;
      for (const a of claimable(ACH, repo.state.stats, repo.state.achieved)) {
        try {
          repo.claimAchievement(a.id);
          n += 1;
        } catch {
          /* пропуск */
        }
      }
      flash(`внесено ${n}`, n > 0);
      render();
    });

    host.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        try {
          repo.claimAchievement(btn.dataset.claim ?? '');
          flash('внесено в опись', true);
        } catch (e) {
          flash(e instanceof Error ? e.message : 'не вышло', false);
        }
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.status ?? '';
        try {
          repo.claimStatus(id);
          flash('статус на виду', true);
        } catch (e) {
          flash(e instanceof Error ? e.message : 'не вышло', false);
        }
        render();
      });
    });

    void unlockedStatuses;
    void nextStatus;
    void rankTitle;
    void STATUS_DATA;
    void STATUS_BY_ID;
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
