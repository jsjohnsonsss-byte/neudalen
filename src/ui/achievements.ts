import { ACH, ACHIEVEMENTS, STATUS_DATA } from '../sim/content';
import { ACH_TEMPLATE, chainProgress, claimable, progressOf } from '../sim/achievements';
import { isStatusOpen, nextStatus, rankTitle } from '../sim/statuses';
import { getRepo } from '../store';
import type { AchievementDef, StatusDef } from '../sim/types';

export interface AchDeps {
  onClose(): void;
}

type Tab = 'chains' | 'hidden' | 'statuses';

function injectStyle(): void {
  if (document.getElementById('achS')) return;
  const st = document.createElement('style');
  st.id = 'achS';
  st.textContent = `
  .achRoot{position:absolute;inset:0;z-index:18;background:var(--bg-0);color:var(--txt);
    font-family:var(--font-ui);display:flex;flex-direction:column}
  .achTop{padding:calc(10px + env(safe-area-inset-top)) 14px 10px;
    border-bottom:1px solid var(--line-soft);display:flex;gap:10px;align-items:center;flex:0 0 auto}
  .achTop .grow{flex:1;min-width:0}
  .achTop .ttl{font-size:16px;letter-spacing:.14em}
  .achTop .sub{font-size:10px;color:var(--txt-mute);letter-spacing:.05em}
  .achBtn{min-height:38px;padding:0 13px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .achBtn.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12);color:#EAFBF1}
  .achBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .achBtn[disabled]{opacity:.35}
  .achTabs{display:flex;gap:6px;padding:8px 14px;overflow-x:auto;flex:0 0 auto;
    border-bottom:1px solid var(--line-soft)}
  .achTabs::-webkit-scrollbar{height:0}
  .achScroll{flex:1;overflow-y:auto;padding:14px;display:grid;gap:10px;align-content:start}
  .achCard{border:1px solid var(--line-soft);border-radius:14px;padding:12px 14px;
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1));display:grid;gap:8px}
  .achCard.done{border-color:rgba(70,240,144,.45)}
  .achCard.ready{border-color:rgba(70,240,144,.6);background:rgba(70,240,144,.07)}
  .achRow{display:flex;gap:10px;align-items:baseline}
  .achRow .nm{flex:1;min-width:0;font-size:14px}
  .achRow .cnt{font-size:10px;color:var(--txt-mute);white-space:nowrap}
  .achLine{font-size:11px;color:var(--txt-dim);line-height:1.5}
  .achBar{height:5px;border-radius:3px;background:#101827;border:1px solid var(--line-soft);
    overflow:hidden}
  .achBar i{display:block;height:100%;background:linear-gradient(90deg,#25B96E,#46F090)}
  .achBar.cold i{background:linear-gradient(90deg,#3A4A62,#6C8CFF)}
  .achFoot{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .achTag{font-size:9px;letter-spacing:.06em;padding:3px 8px;border-radius:8px;
    border:1px solid var(--line-soft);color:var(--txt-mute)}
  .achTag.ok{color:var(--ok);border-color:rgba(70,240,144,.35)}
  .achTag.warn{color:var(--warn);border-color:rgba(255,198,92,.35)}
  .achSec{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--txt-mute);
    display:flex;align-items:center;gap:10px;margin-top:6px}
  .achSec::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
  .achNote{font-size:11px;color:var(--txt-dim);line-height:1.55}
  .achToast{position:fixed;left:14px;right:14px;bottom:16px;z-index:26;padding:10px 12px;
    border-radius:14px;font-size:12px;background:var(--bg-1);border:1px solid var(--line)}
  .achToast.ok{border-color:rgba(70,240,144,.55);color:var(--ok)}
  .achToast.bad{border-color:rgba(255,77,126,.55);color:var(--bad)}
  `;
  document.head.appendChild(st);
}

function catName(chain: string): string {
  const cat = ACH_TEMPLATE.categories.find((c) => c.id === chain);
  return cat ? cat.name : chain;
}

function bar(pct: number, cold: boolean): string {
  const v = Math.max(0, Math.min(100, Math.round(pct)));
  return `<div class="achBar ${cold ? 'cold' : ''}"><i style="width:${v}%"></i></div>`;
}

export function mountAchievements(host: HTMLElement, deps: AchDeps): { open(): void; close(): void } {
  injectStyle();
  let tab: Tab = 'chains';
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

  function stats(): Record<string, number> {
    return getRepo().state.stats ?? {};
  }

  function claimed(): string[] {
    return getRepo().state.achieved ?? [];
  }

  function ownedStatuses(): string[] {
    return getRepo().state.prog.statuses ?? [];
  }

  function chainCard(chain: string): string {
    const list = ACH.byChain.get(chain) ?? [];
    if (list.length === 0) return '';

    const st = stats();
    const done = claimed();
    const count = list.filter((a) => done.includes(a.id)).length;
    const next: AchievementDef | undefined = list.find((a) => !done.includes(a.id));
    const first = list[0];

    if (!first) return '';

    const pr = chainProgress(ACH, chain, st);
    const ready = next ? progressOf(next, st).done : false;
    const cls = ready ? 'ready' : count === list.length ? 'done' : '';

    return `<div class="achCard ${cls}">
      <div class="achRow">
        <div class="nm">${catName(chain)}</div>
        <div class="cnt">${count} / ${list.length}</div>
      </div>
      <div class="achLine">${
        next
          ? `следующая: ${next.name} · ${pr.current} из ${pr.need} ${next.hint ? '· ' + next.hint : ''}`
          : 'цепочка закрыта полностью'
      }</div>
      ${bar(pr.pct, !ready)}
      <div class="achFoot">
        <span class="achTag ${ready ? 'ok' : ''}">${ready ? 'можно забрать' : 'в процессе'}</span>
        ${
          next
            ? `<button class="achBtn ${ready ? 'on' : ''}" data-claim="${next.id}" ${
                ready ? '' : 'disabled'
              }>${ready ? 'Забрать' : 'не готово'}</button>`
            : ''
        }
      </div>
    </div>`;
  }

  function hiddenCard(a: AchievementDef): string {
    const st = stats();
    const done = claimed().includes(a.id);
    const pr = progressOf(a, st);
    const ready = !done && pr.done;

    return `<div class="achCard ${ready ? 'ready' : done ? 'done' : ''}">
      <div class="achRow">
        <div class="nm">${done ? a.name : 'скрытая запись'}</div>
        <div class="cnt">${done ? 'получено' : `${pr.current} / ${pr.need}`}</div>
      </div>
      <div class="achLine">${done ? a.hint : a.hint}</div>
      ${bar(pr.pct, !ready)}
      <div class="achFoot">
        <span class="achTag ${ready ? 'ok' : done ? 'ok' : 'warn'}">${
          done ? 'получено' : ready ? 'можно забрать' : 'не открыто'
        }</span>
        ${
          done
            ? ''
            : `<button class="achBtn ${ready ? 'on' : ''}" data-claim="${a.id}" ${
                ready ? '' : 'disabled'
              }>${ready ? 'Забрать' : 'не готово'}</button>`
        }
      </div>
    </div>`;
  }

  function statusCard(s: StatusDef): string {
    const st = stats();
    const done = ownedStatuses().includes(s.id);
    const open = isStatusOpen(s, st);
    const current = Math.max(0, Math.round(st[s.stat] ?? 0));
    const pct = Math.min(100, Math.round((current / Math.max(1, s.gte)) * 100));

    return `<div class="achCard ${done ? 'done' : open ? 'ready' : ''}">
      <div class="achRow">
        <div class="nm">${s.name}</div>
        <div class="cnt">${rankTitle(s.rank)}</div>
      </div>
      <div class="achLine">${s.hint}</div>
      ${bar(done ? 100 : pct, !open && !done)}
      <div class="achFoot">
        <span class="achTag ${done ? 'ok' : open ? 'ok' : ''}">${
          done ? 'в описи' : open ? 'можно взять' : 'не открыт'
        }</span>
        ${
          done
            ? ''
            : `<button class="achBtn ${open ? 'on' : ''}" data-status="${s.id}" ${
                open ? '' : 'disabled'
              }>${open ? 'Взять' : 'не открыт'}</button>`
        }
      </div>
    </div>`;
  }

  function render(): void {
    const st = stats();
    const done = claimed();
    const ready = claimable(ACH, st, done);
    const stOwned = ownedStatuses();
    const stNext = nextStatus(STATUS_DATA, st, stOwned);

    const tabs: [Tab, string][] = [
      ['chains', `цепочки · ${ACH.byChain.size}`],
      ['hidden', `скрытые · ${ACHIEVEMENTS.filter((a) => a.hidden).length}`],
      ['statuses', `статусы · ${stOwned.length} / ${STATUS_DATA.list.length}`],
    ];

    const tabHtml = tabs
      .map(
        ([id, name]) =>
          `<button class="achBtn ${tab === id ? 'on' : ''}" data-tab="${id}">${name}</button>`
      )
      .join('');

    let body = '';

    if (tab === 'chains') {
      body = ACH_TEMPLATE.categories.map((c) => chainCard(c.id)).join('');
    } else if (tab === 'hidden') {
      body = ACHIEVEMENTS.filter((a) => a.hidden).map(hiddenCard).join('');
    } else {
      const byRank = STATUS_DATA.byRank;
      const ranks = Array.from(byRank.keys()).sort((a, b) => a - b);
      const parts: string[] = [];
      for (const r of ranks) {
        const list = (byRank.get(r) ?? []).slice(0, 12);
        if (list.length === 0) continue;
        const ownedCount = list.filter((s) => stOwned.includes(s.id)).length;
        parts.push(`<div class="achSec">${rankTitle(r)} · ${ownedCount} / ${list.length}</div>`);
        for (const s of list) parts.push(statusCard(s));
      }
      body = parts.join('');
    }

    host.innerHTML = `
      <div class="achRoot">
        <div class="achTop">
          <div class="grow">
            <div class="ttl">Заслуги</div>
            <div class="sub">готово к выдаче ${ready.length} · получено ${done.length} из ${
      ACHIEVEMENTS.length
    }</div>
          </div>
          <button class="achBtn bad" id="achClose">Назад</button>
        </div>

        <div class="achTabs">${tabHtml}</div>

        <div class="achScroll">
          <div class="achNote">${
            stNext
              ? `следующий статус: ${stNext.name} · осталось ${Math.max(
                  0,
                  stNext.gte - Math.round(st[stNext.stat] ?? 0)
                )}`
              : 'все статусы открыты'
          }</div>
          <div class="achFoot">
            <button class="achBtn ${ready.length > 0 ? 'on' : ''}" id="achAll" ${
      ready.length > 0 ? '' : 'disabled'
    }>Забрать всё (${ready.length})</button>
          </div>
          ${body}
        </div>

        ${toast ? `<div class="achToast ${toast.ok ? 'ok' : 'bad'}">${toast.text}</div>` : ''}
      </div>`;

    host.querySelector<HTMLButtonElement>('#achClose')?.addEventListener('click', () => deps.onClose());

    host.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tab = (btn.dataset.tab ?? 'chains') as Tab;
        render();
      });
    });

    host.querySelector<HTMLButtonElement>('#achAll')?.addEventListener('click', () => {
      const repo = getRepo();
      const list = claimable(ACH, stats(), claimed());
      let ok = 0;
      let fail = 0;
      for (const a of list) {
        try {
          repo.claimAchievement(a.id);
          ok += 1;
        } catch {
          fail += 1;
        }
      }
      flash(ok > 0 ? `получено ${ok}${fail > 0 ? `, не вышло ${fail}` : ''}` : 'нечего забирать', ok > 0);
    });

    host.querySelectorAll<HTMLButtonElement>('[data-claim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.claim ?? '';
        try {
          const rewards = getRepo().claimAchievement(id);
          const named = rewards
            .map((r) => (r.type === 'bits' ? `${r.amount ?? 0} бит` : r.type))
            .join(' · ');
          flash(`получено: ${named || 'награда'}`, true);
        } catch (e) {
          flash(e instanceof Error ? e.message : 'не вышло', false);
        }
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.status ?? '';
        const ok = getRepo().claimStatus(id);
        flash(ok ? 'статус в описи' : 'уже был', ok);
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
      window.clearTimeout(timer);
    },
  };
}
