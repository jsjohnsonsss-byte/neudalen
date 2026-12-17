import {
  createRun,
  stepRun,
  pickCard,
  rerollOffers,
  runResult,
  tryActive,
  type Input,
  type RunState,
} from '../sim/run';
import { draw } from '../render/render';
import {
  ACTIVE_BY_ID, HEROES, MODES, TREE, TREE_TEMPLATE,
  defaultHeroId, defaultUnlockedCards, validateContent,
} from '../sim/content';
import { treeBonusOps, treeUnlocks, type TreeData } from '../sim/tree';
import { commitRun } from '../store/progress';
import { getRepo } from '../store/index';
import { T } from '../content/strings';
import { mountAdmin } from '../admin/index';
import { mountTree } from './tree';
import type { TreeNode } from '../sim/types';

interface Joy {
  id: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
  active: boolean;
}

type OverlayKind = 'hub' | 'draft' | 'result' | 'pause' | 'none';

export function mountApp(root: HTMLElement): void {
  const errors = validateContent();
  const repo = getRepo();

  root.innerHTML = `
    <div class="wrap">
      <canvas id="game"></canvas>
      <div class="hud" id="hud"></div>
      <button class="pause" id="pause">II</button>
      <button class="pause" id="skill" style="top:auto;bottom:20px;right:16px;width:64px;height:64px;border-radius:32px;font-size:11px">AC</button>
      <div class="overlay" id="overlay"></div>
      <div class="adminHost" id="admin" style="position:absolute;inset:0;z-index:20;background:#0B0E14;overflow:auto" hidden></div>
      <div class="treeHost" id="tree" style="position:absolute;inset:0;z-index:16" hidden></div>
    </div>`;

  const canvas = root.querySelector<HTMLCanvasElement>('#game');
  const hud = root.querySelector<HTMLElement>('#hud');
  const overlay = root.querySelector<HTMLElement>('#overlay');
  const pauseBtn = root.querySelector<HTMLButtonElement>('#pause');
  const skillBtn = root.querySelector<HTMLButtonElement>('#skill');
  const adminHost = root.querySelector<HTMLElement>('#admin');
  const treeHost = root.querySelector<HTMLElement>('#tree');
  if (!canvas || !hud || !overlay || !pauseBtn || !skillBtn || !adminHost || !treeHost) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let heroId = repo.state.prog.heroes[0] ?? defaultHeroId();
  let wantActive = false;
  let state: RunState | null = null;
  let paused = false;
  let adminOpen = false;
  let treeOpen = false;
  let overlayKind: OverlayKind = 'none';
  let screenEnteredAt = performance.now();
  let lastCommitted: RunState | null = null;
  let joy: Joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0, active: false };

  const admin = mountAdmin(adminHost, {
    onClose: () => {
      adminOpen = false;
      adminHost.hidden = true;
      state = null;
      paused = false;
      showHub();
    },
  });

  function heroById(id: string) {
    return HEROES.find((hh) => hh.id === id) ?? null;
  }

  function applyUnlocks(nodes: TreeNode[]): void {
    for (const n of nodes) {
      if (n.cardId) repo.unlockCard(n.cardId);
      if (n.heroId) repo.unlockHero(n.heroId);
    }
  }

  function buildTreeScreen(): ReturnType<typeof mountTree> {
    const hero = heroById(heroId);
    return mountTree(treeHost!, {
      tree: TREE as TreeData,
      heroArchetype: hero?.archetype ?? '',
      getOwned: () => repo.state.prog.nodes,
      getBoughtAt: () => repo.state.prog.nodeAt ?? {},
      getImpulses: () => repo.wallet().impulse,
      onBuy: (node) => {
        try {
          repo.buyNode(node.id, node.cost);
        } catch (e) {
          return { ok: false, error: e instanceof Error ? e.message : T.treeNoImpulse };
        }
        applyUnlocks([node]);
        return { ok: true };
      },
      onRespec: (node, refund) => {
        try {
          const done = repo.refundNode(node.id, refund);
          if (!done) return { ok: false, error: T.treeBlocked };
        } catch (e) {
          return { ok: false, error: e instanceof Error ? e.message : T.treeBlocked };
        }
        return { ok: true };
      },
      onClose: () => {
        treeOpen = false;
        treeMount = null;
        treeHost!.hidden = true;
        treeHost!.innerHTML = '';
        showHub();
      },
    });
  }

  let treeMount: ReturnType<typeof mountTree> | null = null;

  function openTree(): void {
    treeOpen = true;
    setOverlay('none');
    treeMount = buildTreeScreen();
    treeMount.open();
  }

  function startRun(modeId: string): void {
    const owned = new Set(repo.state.prog.nodes);
    const bonusOps = treeBonusOps(TREE as TreeData, owned);
    const unlocked = Array.from(new Set([...defaultUnlockedCards(), ...repo.state.prog.cards]));
    state = createRun(Math.floor(Math.random() * 1e9), modeId, {
      heroId,
      bonusOps,
      unlockedCards: unlocked,
    });
    lastCommitted = null;
    paused = false;
    setOverlay('none');
  }

  function openAdmin(): void {
    adminOpen = true;
    paused = true;
    adminHost!.hidden = false;
    setOverlay('none');
    admin.open();
  }

  function resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas!.width = Math.floor(canvas!.clientWidth * dpr);
    canvas!.height = Math.floor(canvas!.clientHeight * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function setOverlay(kind: OverlayKind, html = ''): void {
    overlayKind = kind;
    screenEnteredAt = performance.now();
    if (kind === 'none') {
      overlay!.classList.add('hidden');
      overlay!.innerHTML = '';
      return;
    }
    overlay!.classList.remove('hidden');
    overlay!.innerHTML = html;
  }

  function guardOk(): boolean {
    return performance.now() - screenEnteredAt >= 150;
  }

  function unlockedHeroes() {
    const own = repo.state.prog.heroes;
    return HEROES.filter((hh) => hh.unlock.type === 'default' || own.includes(hh.id));
  }

  function bindAdminGate(): void {
    const gate = overlay!.querySelector<HTMLElement>('[data-admin-gate]');
    if (!gate) return;
    let taps = 0;
    let lastTap = 0;
    gate.addEventListener('click', () => {
      const now = performance.now();
      if (now - lastTap > 1200) taps = 0;
      lastTap = now;
      taps += 1;
      if (taps >= 5) {
        taps = 0;
        openAdmin();
      }
    });
  }

  function showHub(): void {
    if (treeOpen) return;
    const modes = MODES.map((m) => `<button class="btn" data-mode="${m.id}">${m.name}</button>`).join('');
    const heroes = unlockedHeroes()
      .map(
        (hh) =>
          `<button class="card ${heroId === hh.id ? 'rare' : ''}" data-hero="${hh.id}" style="min-height:56px">
             <div class="n">${hh.name}</div>
             <div class="d">${hh.rig.palette} · ${hh.archetype}</div>
           </button>`
      )
      .join('');

    const owned = repo.state.prog.nodes.length;
    const w = repo.wallet();

    setOverlay(
      'hub',
      `<div class="stamp" data-admin-gate>${T.title}</div>
       <div class="title">${T.title}</div>
       <div class="sub">${T.tagline}</div>
       <div class="sub">${T.hubLead}</div>
       <div class="row">
         <button class="btn" id="openTree">${T.treeOpen} · ${owned} узлов</button>
       </div>
       <div class="sub">импульсы ${w.impulse} · биты ${w.bits}</div>
       <div class="sub">носитель</div>
       <div class="cards">${heroes}</div>
       <div class="row" id="modes">${modes}</div>
       <div class="sub">${errors.length ? 'Опись контента: ' + errors.length + ' замечаний' : 'Опись контента цела'}</div>`
    );

    bindAdminGate();

    overlay!.querySelector<HTMLButtonElement>('#openTree')?.addEventListener('click', () => {
      if (!guardOk()) return;
      openTree();
    });

    overlay!.querySelectorAll<HTMLButtonElement>('[data-hero]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!guardOk()) return;
        heroId = btn.dataset.hero ?? heroId;
        showHub();
      });
    });

    overlay!.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!guardOk()) return;
        startRun(btn.dataset.mode ?? 'flow');
      });
    });
  }

  function showPause(): void {
    setOverlay(
      'pause',
      `<div class="stamp">${T.title}</div>
       <div class="title">${T.pauseTitle}</div>
       <button class="btn" id="resume">${T.pauseResume}</button>
       <button class="btn ghost" id="leave">${T.pauseLeave}</button>`
    );
    overlay!.querySelector<HTMLButtonElement>('#resume')?.addEventListener('click', () => {
      if (!guardOk()) return;
      paused = false;
      setOverlay('none');
    });
    overlay!.querySelector<HTMLButtonElement>('#leave')?.addEventListener('click', () => {
      if (!guardOk()) return;
      state = null;
      paused = false;
      showHub();
    });
  }

  function showDraft(s: RunState): void {
    if (!s.offers) return;
    const cards = s.offers
      .map(
        (c, i) =>
          `<button class="card ${c.rarity}" data-i="${i}">
             <div class="n">${c.name}</div>
             <div class="d">${c.desc}</div>
           </button>`
      )
      .join('');
    setOverlay(
      'draft',
      `<div class="stamp">${T.title}</div>
       <div class="title">${T.draftTitle}</div>
       <div class="sub">Слой ${s.level} · свободно ${s.rerollsLeft} реролла</div>
       <div class="cards">${cards}</div>
       <button class="btn ghost" id="reroll">${T.draftReroll}</button>`
    );
    overlay!.querySelectorAll<HTMLButtonElement>('[data-i]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!guardOk()) return;
        pickCard(s, Number(btn.dataset.i ?? '0'));
        setOverlay('none');
      });
    });
    overlay!.querySelector<HTMLButtonElement>('#reroll')?.addEventListener('click', () => {
      if (!guardOk()) return;
      rerollOffers(s);
      showDraft(s);
    });
  }

  function showResult(s: RunState): void {
    const r = runResult(s);
    if (lastCommitted !== s) {
      lastCommitted = s;
      commitRun(r, { mode: s.modeId, seed: s.seed });
    }
    const w = repo.wallet();
    const win = r.status === 'won';
    setOverlay(
      'result',
      `<div class="stamp">${T.title}</div>
       <div class="title">${win ? T.winTitle : T.loseTitle}</div>
       <div class="stat">${r.score}</div>
       <div class="sub">Биты: ${r.bits} · Убито: ${r.kills} · Слой: ${r.level}<br>
       ${win ? T.winBody : T.loseBody}${r.mutator ? '<br>Мутатор: ' + r.mutator : ''}<br>
       ${T.ledger}: ${w.bits} бит · ${w.impulse} импульсов</div>
       <div class="row">
         <button class="btn" id="again">${T.again}</button>
         <button class="btn ghost" id="hub">${T.toHub}</button>
       </div>`
    );
    overlay!.querySelector<HTMLButtonElement>('#again')?.addEventListener('click', () => {
      if (!guardOk()) return;
      const mode = s.modeId;
      state = createRun(Math.floor(Math.random() * 1e9), mode, {
        heroId: s.heroId,
        lastRun: s.taken,
        bonusOps: s.treeOps,
        unlockedCards: s.unlocked,
      });
      lastCommitted = null;
      setOverlay('none');
    });
    overlay!.querySelector<HTMLButtonElement>('#hub')?.addEventListener('click', () => {
      if (!guardOk()) return;
      state = null;
      showHub();
    });
  }

  pauseBtn.addEventListener('click', () => {
    if (adminOpen || treeOpen) return;
    if (!state || state.status !== 'running' || state.offers) return;
    paused = true;
    showPause();
  });

  skillBtn.addEventListener('click', () => {
    if (adminOpen || treeOpen) return;
    if (!state || paused || state.status !== 'running' || state.offers) return;
    wantActive = true;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (adminOpen || treeOpen) return;
    if (!state || paused || state.status !== 'running' || state.offers) return;
    if (joy.active) return;
    joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, active: true };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* канал ввода недоступен */
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!joy.active || e.pointerId !== joy.id) return;
    const dx = e.clientX - joy.ox;
    const dy = e.clientY - joy.oy;
    const len = Math.hypot(dx, dy);
    const max = 64;
    const k = len > max ? max / len : 1;
    joy.x = (dx * k) / max;
    joy.y = (dy * k) / max;
  });

  const endJoy = (e: PointerEvent): void => {
    if (e.pointerId === joy.id) joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0, active: false };
  };
  canvas.addEventListener('pointerup', endJoy);
  canvas.addEventListener('pointercancel', endJoy);
  canvas.addEventListener('pointerleave', endJoy);

  let last = performance.now();
  function frame(now: number): void {
    const dt = Math.min(33, now - last);
    last = now;

    if (!adminOpen && !treeOpen && state && !paused && state.status === 'running' && !state.offers) {
      const input: Input = { mx: joy.x, my: joy.y, active: wantActive };
      wantActive = false;
      stepRun(state, input, dt);
    }

    draw(ctx!, state, canvas!.clientWidth, canvas!.clientHeight, now);

    if (state && !adminOpen && !treeOpen) {
      const act = ACTIVE_BY_ID.get(state.activeId);
      skillBtn.style.opacity = state.activeCd > 0 ? '0.4' : '1';
      skillBtn.textContent = act ? act.name.slice(0, 4) : '—';
      hud!.innerHTML = `<span>Слой ${state.level}</span><span>Биты ${state.bits}</span><span>${Math.max(
        0,
        Math.round(state.player.hp)
      )}</span>`;
      if (state.offers && overlayKind !== 'draft') showDraft(state);
      if (state.status !== 'running' && overlayKind !== 'result') showResult(state);
    } else {
      hud!.innerHTML = '';
    }

    requestAnimationFrame(frame);
  }

  void TREE_TEMPLATE;

  showHub();
  requestAnimationFrame(frame);
}
