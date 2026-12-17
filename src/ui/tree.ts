import { T } from '../content/strings';
import {
  canBuy, describeOps, guideLine, nodesByLane, openTier, progressOf,
  respecBlockers, respecRefund, silhouettes, tierNodes, type TreeData,
} from '../sim/tree';
import type { TreeNode, TreeLane } from '../sim/types';

export interface TreeDeps {
  tree: TreeData;
  heroArchetype: string;
  getOwned(): string[];
  getBoughtAt(): Record<string, number>;
  getImpulses(): number;
  onBuy(node: TreeNode): { ok: boolean; error?: string };
  onRespec(node: TreeNode, refund: number): { ok: boolean; error?: string };
  onClose(): void;
}

function injectStyle(): void {
  if (document.getElementById('treStyle')) return;
  const st = document.createElement('style');
  st.id = 'treStyle';
  st.textContent = `
  .treRoot { position:absolute; inset:0; z-index:16; background:#0B0E14; color:#E6EDF3;
    font-family: ui-monospace, monospace; display:flex; flex-direction:column; overflow:hidden; }
  .treTop { padding:10px 12px; border-bottom:1px solid #1B2233; display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
  .treTop .grow { flex:1; min-width:100px; font-size:13px; letter-spacing:.06em; }
  .treBtn { min-height:38px; padding:0 12px; border-radius:6px; border:1px solid #2A3446;
    background:#121826; color:#E6EDF3; font-size:12px; font-family:inherit; }
  .treBtn.on { border-color:rgba(57,255,136,.5); background:rgba(57,255,136,.1); }
  .treBtn.back { border-color:rgba(255,46,136,.4); }
  .treRibbon { display:flex; gap:6px; padding:8px 12px; overflow-x:auto; border-bottom:1px solid #1B2233; }
  .treBr { min-width:78px; padding:6px 8px; border-radius:6px; border:1px solid #2A3446;
    background:#0F1420; color:#E6EDF3; font-family:inherit; font-size:11px; text-align:left; }
  .treBr.on { border-color:rgba(57,255,136,.55); }
  .treBr .p { opacity:.55; font-size:10px; }
  .treBr .cap { color:#E8C46A; }
  .treScroll { flex:1; overflow-y:auto; padding:10px 12px 90px; }
  .treZone { border:1px solid #1B2233; border-radius:8px; padding:10px; margin-bottom:10px; background:#0F1420; }
  .treZone.past { opacity:.8; }
  .treZone.ahead { border-style:dashed; }
  .treZoneTitle { font-size:10px; letter-spacing:.2em; opacity:.5; text-transform:uppercase; margin-bottom:8px; }
  .treLanes { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
  .treLane { display:flex; flex-direction:column; gap:6px; }
  .treNode { text-align:left; padding:8px; border-radius:6px; border:1px solid #2A3446;
    background:#121826; color:#E6EDF3; font-family:inherit; font-size:11px; display:grid; gap:3px; }
  .treNode .nm { font-size:12px; }
  .treNode .ds { opacity:.55; font-size:10px; line-height:1.35; }
  .treNode .cs { font-size:11px; color:#39FF88; }
  .treNode.owned { border-color:rgba(57,255,136,.45); background:rgba(57,255,136,.07); opacity:.75; }
  .treNode.ready { border-color:rgba(57,255,136,.6); }
  .treNode.locked { opacity:.4; }
  .treNode.hint { box-shadow:0 0 0 1px rgba(232,196,106,.6) inset; }
  .treCross { margin-top:8px; }
  .treCross .treNode { border-style:dashed; }
  .treSil { display:flex; gap:8px; }
  .treSilBox { flex:1; padding:10px; border-radius:6px; border:1px dashed #2A3446; text-align:center; opacity:.6; font-size:11px; }
  .treSilBox .q { font-size:18px; display:block; margin-bottom:4px; }
  .treGuide { font-size:11px; opacity:.7; margin-bottom:8px; line-height:1.5; }
  .treToast { position:fixed; left:12px; right:12px; bottom:14px; z-index:20; padding:10px 12px;
    border-radius:6px; font-size:12px; background:#121826; border:1px solid #2A3446; }
  .treToast.bad { border-color:rgba(255,46,136,.55); color:#FF2E88; }
  .treToast.ok { border-color:rgba(57,255,136,.55); color:#39FF88; }
  .trePastRow { display:flex; gap:6px; align-items:center; justify-content:space-between;
    padding:4px 0; border-bottom:1px solid #151C2A; font-size:11px; }
  .trePastRow:last-child { border-bottom:0; }
  .trePastRow .nm { flex:1; opacity:.8; }
  .trePastRow .cs { opacity:.5; }
  `;
  document.head.appendChild(st);
}

export function mountTree(
  host: HTMLElement,
  deps: TreeDeps
): { open(): void; close(): void } {
  injectStyle();
  let branch = deps.tree.template.branches[0]?.id ?? 'strike';
  let toast: { text: string; kind: 'ok' | 'bad' } | null = null;
  let toastTimer = 0;

  function flash(text: string, kind: 'ok' | 'bad'): void {
    toast = { text, kind };
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast = null;
      render();
    }, 2200);
  }

  function render(): void {
    const owned = new Set(deps.getOwned());
    const impulses = deps.getImpulses();
    const prog = progressOf(deps.tree, owned);
    const tier = openTier(deps.tree, owned);
    const guide = guideLine(deps.tree, owned, deps.heroArchetype);
    const lanes = nodesByLane(deps.tree, branch, tier);

    const brList = deps.tree.template.branches;
    const brInfo = prog.branch[branch] ?? { owned: 0, total: 100, capstone: false };
    const brName = brList.find((b) => b.id === branch)?.name ?? branch;

    const ribbon = brList
      .map((b) => {
        const info = prog.branch[b.id] ?? { owned: 0, total: 100, capstone: false };
        return `<button class="treBr ${b.id === branch ? 'on' : ''}" data-br="${b.id}">
          <div>${b.name}</div>
          <div class="p">${info.owned}/${info.total}${info.capstone ? ' <span class="cap">★</span>' : ''}</div>
        </button>`;
      })
      .join('');

    const nodeHtml = (n: TreeNode): string => {
      const isOwned = owned.has(n.id);
      const ready = !isOwned && canBuy(n, owned);
      const hint = guide.highlight.includes(n.id);
      const cls = ['treNode', isOwned ? 'owned' : ready ? 'ready' : 'locked', hint ? 'hint' : ''].join(' ');
      const costLine = isOwned
        ? T.treeOwned
        : ready
          ? `${n.cost} импульсов`
          : `${T.treeLocked} ${n.tier}`;
      return `<button class="${cls}" data-node="${n.id}">
        <div class="nm">${n.icon} ${n.name}</div>
        <div class="ds">${n.desc}</div>
        <div class="ds">${describeOps(n)}</div>
        <div class="cs">${costLine}</div>
      </button>`;
    };

    const laneHtml = (['A', 'B', 'C'] as TreeLane[])
      .map((lane) => `<div class="treLane">${lanes[lane].map(nodeHtml).join('')}</div>`)
      .join('');

    const cross = lanes.X.map(nodeHtml).join('');

    const pastTiers: number[] = [];
    for (let t = 1; t < tier; t++) pastTiers.push(t);
    const pastNodes: TreeNode[] = [];
    for (const t of pastTiers) {
      for (const n of tierNodes(deps.tree, branch, t)) if (owned.has(n.id)) pastNodes.push(n);
    }
    const pastRows = pastNodes
      .slice(-8)
      .map((n) => {
        const bought = deps.getBoughtAt()[n.id];
        const refund = respecRefund(n, bought, Date.now());
        const blocked = respecBlockers(deps.tree, owned, n.id);
        const canReturn = blocked.length === 0 && n.type !== 'cross';
        return `<div class="trePastRow">
          <span class="nm">${n.icon} ${n.name}</span>
          <span class="cs">${refund}</span>
          <button class="treBtn" data-respec="${n.id}" ${canReturn ? '' : 'disabled'}>
            ${canReturn ? T.treeReturn : '—'}
          </button>
        </div>`;
      })
      .join('');

    const sil = silhouettes(deps.tree, branch, owned)
      .map(
        (s) => `<div class="treSilBox"><span class="q">${s.icon}</span>${s.hint}</div>`
      )
      .join('');

    host.innerHTML = `
      <div class="treRoot">
        <div class="treTop">
          <div class="grow">${T.treeTitle} · ${prog.owned} / ${prog.total} ${T.treeNodes} · ${impulses} импульсов · ${T.treeRank} ${prog.rank}</div>
          <button class="treBtn back" id="treClose">${T.treeBack}</button>
        </div>
        <div class="treRibbon">${ribbon}</div>
        <div class="treScroll">
          <div class="treGuide">${guide.line} · ${T.treeLead}</div>
          <div class="treZone past">
            <div class="treZoneTitle">${T.treePast} · ${brName}</div>
            ${pastRows || '<div class="ds" style="opacity:.5;font-size:11px">пока пусто</div>'}
          </div>
          <div class="treZone">
            <div class="treZoneTitle">${T.treeNow} · ярус ${tier} · ${brInfo.owned}/${brInfo.total}</div>
            <div class="treLanes">${laneHtml}</div>
            <div class="treCross">${cross}</div>
          </div>
          <div class="treZone ahead">
            <div class="treZoneTitle">${T.treeAhead}</div>
            <div class="treSil">${sil}</div>
          </div>
        </div>
        ${toast ? `<div class="treToast ${toast.kind}">${toast.text}</div>` : ''}
      </div>`;

    host.querySelector<HTMLButtonElement>('#treClose')?.addEventListener('click', () => {
      deps.onClose();
    });

    host.querySelectorAll<HTMLButtonElement>('[data-br]').forEach((btn) => {
      btn.addEventListener('click', () => {
        branch = btn.dataset.br ?? branch;
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-node]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.node ?? '';
        const node = deps.tree.nodes.get(id);
        if (!node) return;
        if (owned.has(id)) return;
        if (!canBuy(node, owned)) {
          flash(T.treeLocked, 'bad');
          return;
        }
        const res = deps.onBuy(node);
        if (!res.ok) {
          flash(res.error ?? T.treeNoImpulse, 'bad');
          return;
        }
        flash(`взято: ${node.name}`, 'ok');
        render();
      });
    });

    host.querySelectorAll<HTMLButtonElement>('[data-respec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.respec ?? '';
        const node = deps.tree.nodes.get(id);
        if (!node) return;
        const blocked = respecBlockers(deps.tree, owned, id);
        if (blocked.length > 0) {
          flash(T.treeBlocked, 'bad');
          return;
        }
        const refund = respecRefund(node, deps.getBoughtAt()[id], Date.now());
        const res = deps.onRespec(node, refund);
        if (!res.ok) {
          flash(res.error ?? T.treeBlocked, 'bad');
          return;
        }
        flash(`возвращено: ${refund} импульсов`, 'ok');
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
