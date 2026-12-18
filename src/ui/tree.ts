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

const LANES: TreeLane[] = ['A', 'B', 'C'];

function injectStyle(): void {
  if (document.getElementById('treS2')) return;
  const st = document.createElement('style');
  st.id = 'treS2';
  st.textContent = `
  .treRoot{position:absolute;inset:0;z-index:16;background:var(--bg-0);color:var(--txt);
    font-family:var(--font-ui);display:flex;flex-direction:column}
  .treTop{padding:calc(10px + env(safe-area-inset-top)) 14px 10px;
    border-bottom:1px solid var(--line-soft);display:flex;gap:10px;align-items:center;flex:0 0 auto}
  .treTop .grow{flex:1;min-width:0}
  .treTop .ttl{font-size:16px;letter-spacing:.14em}
  .treTop .sub{font-size:10px;color:var(--txt-mute)}
  .treBtn{min-height:38px;padding:0 13px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .treBtn.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12);color:#EAFBF1}
  .treBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .treBtn[disabled]{opacity:.35}
  .treRibbon{display:flex;gap:6px;padding:8px 14px;overflow-x:auto;flex:0 0 auto;
    border-bottom:1px solid var(--line-soft)}
  .treRibbon::-webkit-scrollbar{height:0}
  .treBr{min-width:96px;padding:8px 10px;border-radius:12px;border:1px solid var(--line-soft);
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1));color:var(--txt);
    font-family:inherit;font-size:11px;text-align:left}
  .treBr.on{border-color:rgba(70,240,144,.55);background:rgba(70,240,144,.08)}
  .treBr .nm{font-size:12px}
  .treBr .st{font-size:9px;color:var(--txt-mute);margin-top:2px}
  .treBr .cap{color:var(--warn)}
  .treScroll{flex:1;overflow-y:auto;padding:14px;display:grid;gap:12px;align-content:start}
  .treGuide{font-size:11px;color:var(--txt-dim);line-height:1.6;
    border:1px solid var(--line-soft);border-radius:12px;padding:9px 11px;background:var(--bg-1)}
  .treSec{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--txt-mute);
    display:flex;align-items:center;gap:10px}
  .treSec::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
  .treLanes{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  .treLane{display:flex;flex-direction:column;gap:6px}
  .treNode{text-align:left;padding:10px;border-radius:12px;border:1px solid var(--line-soft);
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1));color:var(--txt);
    font-family:inherit;font-size:11px;display:grid;gap:4px;min-height:76px}
  .treNode .nm{font-size:12px;line-height:1.25}
  .treNode .ds{font-size:10px;color:var(--txt-mute);line-height:1.35}
  .treNode .ef{font-size:10px;color:var(--ok);line-height:1.35}
  .treNode .cs{font-size:10px;color:var(--txt-dim)}
  .treNode.owned{border-color:rgba(70,240,144,.45);background:rgba(70,240,144,.06);opacity:.8}
  .treNode.ready{border-color:rgba(70,240,144,.6)}
  .treNode.locked{opacity:.45}
  .treNode.hint{box-shadow:inset 0 0 0 1px rgba(255,198,92,.55)}
  .treCross{margin-top:2px}
  .treCross .treNode{border-style:dashed}
  .treSil{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  .treSilBox{padding:12px 8px;border-radius:12px;border:1px dashed var(--line);
    text-align:center;font-size:10px;color:var(--txt-mute)}
  .treSilBox .q{display:block;font-size:18px;margin-bottom:4px;color:var(--txt-dim)}
  .trePastRow{display:flex;gap:8px;align-items:center;border:1px solid var(--line-soft);
    border-radius:12px;padding:8px 10px;background:var(--bg-1);font-size:11px}
  .trePastRow .nm{flex:1;min-width:0}
  .trePastRow .cs{color:var(--txt-mute)}
  .treToast{position:fixed;left:14px;right:14px;bottom:16px;z-index:26;padding:10px 12px;
    border-radius:14px;font-size:12px;background:var(--bg-1);border:1px solid var(--line)}
  .treToast.ok{border-color:rgba(70,240,144,.55);color:var(--ok)}
  .treToast.bad{border-color:rgba(255,77,126,.55);color:var(--bad)}
  `;
  document.head.appendChild(st);
}

export function mountTree(host: HTMLElement, deps: TreeDeps): { open(): void; close(): void } {
  injectStyle();

  let branch = deps.tree.template.branches[0]?.id ?? 'strike';
  let toast: { text: string; ok: boolean } | null = null;
  let timer = 0;

  function flash(text: string, ok: boolean): void {
    toast = { text, ok };
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      toast = null;
      render();
    }, 2200);
  }

  function branchName(id: string): string {
    return deps.tree.template.branches.find((b) => b.id === id)?.name ?? id;
  }

  function render(): void {
    const owned = new Set(deps.getOwned());
    const impulses = deps.getImpulses();
    const prog = progressOf(deps.tree, owned);
    const tier = openTier(deps.tree, owned);
    const guide = guideLine(deps.tree, owned, deps.heroArchetype);
    const lanes = nodesByLane(deps.tree, branch, tier);
    const info = prog.branch[branch] ?? { owned: 0, total: 100, capstone: false };

    const ribbon = deps.tree.template.branches
      .map((b) => {
        const bi = prog.branch[b.id] ?? { owned: 0, total: 100, capstone: false };
        return `<button class="treBr ${b.id === branch ? 'on' : ''}" data-br="${b.id}">
          <div class="nm">${b.name}${bi.capstone ? ' <span class="cap">★</span>' : ''}</div>
          <div class="st">${bi.owned} / ${bi.total}</div>
        </button>`;
      })
      .join('');

    const nodeHtml = (n: TreeNode): string => {
      const isOwned = owned.has(n.id);
      const ready = !isOwned && canBuy(n, owned);
      const hint = guide.highlight.includes(n.id);
      const cls = ['treNode', isOwned ? 'owned' : ready ? 'ready' : 'locked', hint ? 'hint' : ''].join(' ');
      const cost = isOwned ? 'взято' : ready ? `${n.cost} импульсов` : `нужен ярус ${n.tier}`;
      return `<button class="${cls}" data-node="${n.id}">
        <div class="nm">${n.icon} ${n.name}</div>
        <div class="ds">${n.desc}</div>
        <div class="ef">${describeOps(n)}</div>
        <div class="cs">${cost}</div>
      </button>`;
    };

    const laneHtml = LANES.map(
      (lane) => `<div class="treLane">${lanes[lane].map(nodeHtml).join('')}</div>`
    ).join('');

    const cross = lanes.X.map(nodeHtml).join('');

    const past: TreeNode[] = [];
    for (let t = 1; t < tier; t++) {
      for (const n of tierNodes(deps.tree, branch, t)) if (owned.has(n.id)) past.push(n);
    }

    const pastRows = past
      .slice(-6)
      .map((n) => {
        const bought = deps.getBoughtAt()[n.id];
        const refund = respecRefund(n, bought, Date.now());
        const blocked = respecBlockers(deps.tree, owned, n.id);
        const canReturn = blocked.length === 0 && n.type !== 'cross';
        return `<div class="trePastRow">
          <span class="nm">${n.icon} ${n.name}</span>
          <span class="cs">${refund}</span>
          <button class="treBtn" data-respec="${n.id}" ${canReturn ? '' : 'disabled'}>
            ${canReturn ? 'Вернуть' : 'зависит'}
          </button>
        </div>`;
      })
      .join('');

    const sil = silhouettes(deps.tree, branch, owned)
      .map((s) => `<div class="treSilBox"><span class="q">${s.icon}</span>${s.hint}</div>`)
      .join('');

    host.innerHTML = `
      <div class="treRoot">
        <div class="treTop">
          <div class="grow">
            <div class="ttl">${T.treeTitle}</div>
            <div class="sub">${prog.owned} / ${prog.total} ${T.treeNodes} · ${impulses} импульсов · ${
      T.treeRank
    } ${prog.rank}</div>
          </div>
          <button class="treBtn bad" id="treClose">${T.treeBack}</button>
        </div>

        <div class="treRibbon">${ribbon}</div>

        <div class="treScroll">
          <div class="treGuide">${guide.line} · ${T.treeLead}</div>

          <div class="treSec">${T.treePast} · ${branchName(branch)}</div>
          ${pastRows || '<div class="trailNote" style="font-size:11px;color:var(--txt-mute)">пока пусто</div>'}

          <div class="treSec">${T.treeNow} · ярус ${tier} · ${info.owned} / ${info.total}</div>
          <div class="treLanes">${laneHtml}</div>
          <div class="treCross">${cross}</div>

          <div class="treSec">${T.treeAhead}</div>
          <div class="treSil">${sil}</div>
        </div>

        ${toast ? `<div class="treToast ${toast.ok ? 'ok' : 'bad'}">${toast.text}</div>` : ''}
      </div>`;

    host.querySelector<HTMLButtonElement>('#treClose')?.addEventListener('click', () => deps.onClose());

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
          flash('сначала предыдущий узел', false);
          return;
        }
        const res = deps.onBuy(node);
        if (!res.ok) {
          flash(res.error ?? 'не хватает импульсов', false);
          return;
        }
        flash(`взято: ${node.name}`, true);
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
          flash('сначала верни зависимые узлы', false);
          return;
        }
        const refund = respecRefund(node, deps.getBoughtAt()[id], Date.now());
        const res = deps.onRespec(node, refund);
        if (!res.ok) {
          flash(res.error ?? 'не вышло', false);
          return;
        }
        flash(`возвращено ${refund} импульсов`, true);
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
      window.clearTimeout(timer);
    },
  };
}
