import { T } from '../content/strings';
import { highestCleared, modeUnlocked, nodeProgressLabel } from '../sim/campaign';
import type { CampaignProgress } from '../sim/campaign';
import type { CampaignData, CampaignNode, EndingDef, ModeDef } from '../sim/types';

export interface CampaignDeps {
  data: CampaignData;
  modes: readonly ModeDef[];
  progress: CampaignProgress;
  onEnter(node: CampaignNode, chapter: number, index: number): void;
  onSilent(node: CampaignNode, chapter: number, index: number): void;
  onEnding(key: string): void;
  onReset(): void;
  onClose(): void;
}

function injectStyle(): void {
  if (document.getElementById('camStyle')) return;
  const st = document.createElement('style');
  st.id = 'camStyle';
  st.textContent = `
  .camRoot { position:absolute; inset:0; z-index:17; background:var(--bg-base,#0B0E14); color:var(--text-primary,#E6EDF3);
    font-family: ui-monospace, monospace; display:flex; flex-direction:column; }
  .camTop { padding:10px 12px; border-bottom:1px solid var(--stroke-soft,#1B2233); display:flex; gap:10px; align-items:center; }
  .camTop .grow { flex:1; font-size:13px; letter-spacing:.06em; }
  .camBtn { min-height:38px; padding:0 12px; border-radius:6px; border:1px solid var(--stroke-base,#2A3446);
    background:var(--bg-panel,#121826); color:var(--text-primary,#E6EDF3); font-family:inherit; font-size:12px; }
  .camBtn.on { border-color:rgba(57,255,136,.55); background:rgba(57,255,136,.1); }
  .camBtn.back { border-color:rgba(255,46,136,.4); }
  .camBtn[disabled] { opacity:.35; }
  .camScroll { flex:1; overflow-y:auto; padding:12px; }
  .camCh { border:1px solid var(--stroke-soft,#1B2233); border-radius:8px; margin-bottom:8px; background:var(--bg-field,#0F1420); }
  .camChTop { padding:8px 10px; border-bottom:1px solid #151C2A; display:flex; gap:8px; align-items:center; }
  .camChTop .nm { flex:1; font-size:12px; }
  .camChTop .st { font-size:10px; opacity:.6; }
  .camNode { padding:8px 10px; border-bottom:1px solid #151C2A; display:grid; gap:4px; }
  .camNode:last-child { border-bottom:0; }
  .camNode .ttl { font-size:12px; }
  .camNode .ln { font-size:11px; opacity:.6; line-height:1.4; }
  .camNode .rw { font-size:10px; color:#39C46A; }
  .camNode.closed .ttl { opacity:.45; text-decoration:line-through; }
  .camNode.cur { background:rgba(57,255,136,.06); }
  .camRow { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
  .camEnd { border:1px solid var(--stroke-base,#2A3446); border-radius:8px; padding:10px; margin-top:8px;
    background:var(--bg-field,#0F1420); }
  .camEnd .t { font-size:13px; }
  .camEnd .l { font-size:11px; opacity:.65; margin:6px 0; line-height:1.45; }
  .camNote { font-size:11px; opacity:.5; line-height:1.5; margin-bottom:8px; }
  `;
  document.head.appendChild(st);
}

export function mountCampaign(
  host: HTMLElement,
  deps: CampaignDeps
): { open(): void; close(): void } {
  injectStyle();

  function render(): void {
    const p = deps.progress;
    const top = highestCleared(deps.data, p);
    const finished = top >= deps.data.chapters.length;
    const modes = deps.modes;

    const chaptersHtml = deps.data.chapters
      .map((ch) => {
        const isCur = ch.index === p.chapter;
        const nodes = ch.nodes
          .map((n, i) => {
            const closed = p.cleared.includes(n.id);
            const isNow = isCur && i === p.node;
            const mode = n.mode ? modes.find((m) => m.id === n.mode) : undefined;
            const locked = mode ? !modeUnlocked(mode, p) : false;
            const kindLabel =
              n.kind === 'boss'
                ? 'надзиратель'
                : n.kind === 'elite'
                  ? 'элита'
                  : n.kind === 'silent'
                    ? (n.silent ?? 'запись')
                    : 'срез';
            const reward = n.reward
              ? [
                  n.reward.bits ? `${n.reward.bits} бит` : '',
                  n.reward.impulse ? `${n.reward.impulse} имп.` : '',
                  n.reward.card ? `карта ${n.reward.card}` : '',
                  n.reward.hero ? `носитель ${n.reward.hero}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              : '';

            const action =
              closed || !isNow
                ? ''
                : n.kind === 'silent'
                  ? `<button class="camBtn on" data-silent="${n.id}">${T.contourRead}</button>`
                  : `<button class="camBtn ${locked ? '' : 'on'}" data-enter="${n.id}" ${
                      locked ? 'disabled' : ''
                    }>${locked ? T.modesLocked : T.contourStart}</button>`;

            return `<div class="camNode ${closed ? 'closed' : ''} ${isNow ? 'cur' : ''}">
              <div class="ttl">${i + 1}. ${n.title} · ${kindLabel}</div>
              <div class="ln">${n.line}</div>
              ${reward ? `<div class="rw">${T.contourReward}: ${reward}</div>` : ''}
              <div class="camRow">${action}</div>
            </div>`;
          })
          .join('');

        return `<div class="camCh">
          <div class="camChTop">
            <div class="nm">${ch.index}. ${ch.name}</div>
            <div class="st">${p.cleared.filter((id: string) => ch.nodes.some((n) => n.id === id)).length}/${
              ch.nodes.length
            }</div>
          </div>
          ${nodes}
        </div>`;
      })
      .join('');

    const endingsHtml = finished
      ? deps.data.endings
          .map((e: EndingDef) => {
            const taken = p.endings.includes(e.key);
            return `<div class="camEnd">
              <div class="t">${e.title}${taken ? ' · выбран' : ''}</div>
              <div class="l">${e.line}</div>
              <button class="camBtn ${taken ? '' : 'on'}" data-ending="${e.key}" ${
                taken ? 'disabled' : ''
              }>${T.contourPickEnding}</button>
            </div>`;
          })
          .join('')
      : '';

    host.innerHTML = `
      <div class="camRoot">
        <div class="camTop">
          <div class="grow">${T.contourTitle} · ${nodeProgressLabel(p)} · закрыто глав ${top}</div>
          <button class="camBtn" id="camReset">${T.contourReset}</button>
          <button class="camBtn back" id="camClose">${T.back}</button>
        </div>
        <div class="camScroll">
          <div class="camNote">${T.contourLead}</div>
          ${chaptersHtml}
          ${endingsHtml}
        </div>
      </div>`;

    host.querySelector<HTMLButtonElement>('#camClose')?.addEventListener('click', () => deps.onClose());
    host.querySelector<HTMLButtonElement>('#camReset')?.addEventListener('click', () => {
      deps.onReset();
      render();
    });

    host.querySelectorAll<HTMLButtonElement>('[data-enter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.enter ?? '';
        const ch = deps.data.chapters.find((c) => c.nodes.some((n) => n.id === id));
        if (!ch) return;
        const idx = ch.nodes.findIndex((n) => n.id === id);
        const node = ch.nodes[idx];
        if (!node) return;
        deps.onEnter(node, ch.index, idx);
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-silent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.silent ?? '';
        const ch = deps.data.chapters.find((c) => c.nodes.some((n) => n.id === id));
        if (!ch) return;
        const idx = ch.nodes.findIndex((n) => n.id === id);
        const node = ch.nodes[idx];
        if (!node) return;
        deps.onSilent(node, ch.index, idx);
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-ending]').forEach((btn) => {
      btn.addEventListener('click', () => {
        deps.onEnding(btn.dataset.ending ?? '');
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
