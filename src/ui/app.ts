import {
  createRun, stepRun, pickCard, rerollOffers, runResult, tryActive,
  type Input, type RunState,
} from '../sim/run';
import { draw } from '../render/render';
import {
  ACTIVE_BY_ID, CAMPAIGN, HEROES, MODES, TREE,
  defaultHeroId, defaultUnlockedCards, validateContent,
} from '../sim/content';
import { treeBonusOps, type TreeData } from '../sim/tree';
import {
  chapterOf, endingOf, highestCleared, isCampaignFinished,
  modeNetLabel, modeUnlocked, nodeProgressLabel,
} from '../sim/campaign';
import { commitRun } from '../store/progress';
import { getRepo } from '../store/index';
import { T } from '../content/strings';
import { mountAdmin } from '../admin/index';
import { mountTree } from './tree';
import { mountCampaign } from './campaign';
import { mountEconomy } from './economy';
import { mountAchievements } from './achievements';
import { mountSocial } from './social';
import type { CampaignNode, ModeDef } from '../sim/types';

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
      <div class="treeHost" id="tree" style="position:absolute;inset:0;z-index:16" hidden></div>
      <div class="camHost" id="cam" style="position:absolute;inset:0;z-index:17" hidden></div>
      <div class="ecoHost" id="eco" style="position:absolute;inset:0;z-index:18" hidden></div>
      <div class="achHost" id="ach" style="position:absolute;inset:0;z-index:18" hidden></div>
      <div class="socHost" id="soc" style="position:absolute;inset:0;z-index:19" hidden></div>
      <div class="adminHost" id="admin" style="position:absolute;inset:0;z-index:20;background:#0B0E14;overflow:auto" hidden></div>
    </div>`;

  const canvas = root.querySelector<HTMLCanvasElement>('#game');
  const hud = root.querySelector<HTMLElement>('#hud');
  const overlay = root.querySelector<HTMLElement>('#overlay');
  const pauseBtn = root.querySelector<HTMLButtonElement>('#pause');
  const skillBtn = root.querySelector<HTMLButtonElement>('#skill');
  const adminHost = root.querySelector<HTMLElement>('#admin');
  const treeHost = root.querySelector<HTMLElement>('#tree');
  const camHost = root.querySelector<HTMLElement>('#cam');
  const ecoHost = root.querySelector<HTMLElement>('#eco');
  const achHost = root.querySelector<HTMLElement>('#ach');
  const socHost = root.querySelector<HTMLElement>('#soc');
  if (
    !canvas || !hud || !overlay || !pauseBtn || !skillBtn ||
    !adminHost || !treeHost || !camHost || !ecoHost || !achHost || !socHost
  ) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const skillEl: HTMLButtonElement = skillBtn;

  let heroId = repo.state.prog.heroes[0] ?? defaultHeroId();
  let wantActive = false;
  let state: RunState | null = null;
  let paused = false;
  let adminOpen = false;
  let treeOpen = false;
  let camOpen = false;
  let ecoOpen = false;
  let achOpen = false;
  let socOpen = false;
  let overlayKind: OverlayKind = 'none';
  let screenEnteredAt = performance.now();
  let lastCommitted: RunState | null = null;
  let joy: Joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0, active: false };
  let passPending: { score: number; heroId: string; seed: number } | null = null;
  let pendingCampaign: { chapter: number; node: number } | null = null;

  function anyPanel(): boolean {
    return adminOpen || treeOpen || camOpen || ecoOpen || achOpen || socOpen;
  }

  const admin = mountAdmin(adminHost, {
    onClose: () => {
      adminOpen = false;
      adminHost.hidden = true;
      state = null;
      paused = false;
      showHub();
    },
  });

  const eco = mountEconomy(ecoHost, {
    onClose: () => {
      ecoOpen = false;
      ecoHost.hidden = true;
      ecoHost.innerHTML = '';
      showHub();
    },
  });

  const ach = mountAchievements(achHost, {
    onClose: () => {
      achOpen = false;
      achHost.hidden = true;
      achHost.innerHTML = '';
      showHub();
    },
  });

  const soc = mountSocial(socHost, {
    onClose: () => {
      socOpen = false;
      socHost.hidden = true;
      socHost.innerHTML = '';
      showHub();
    },
  });

  function heroById(id: string) {
    return HEROES.find((hh) => hh.id === id) ?? null;
  }

  function progress() {
    return repo.campaignGet();
  }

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

  function resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas!.width = Math.floor(canvas!.clientWidth * dpr);
    canvas!.height = Math.floor(canvas!.clientHeight * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function startRun(
    modeId: string,
    extra?: { bossId?: string; nodeId?: string; chapter?: number; node?: number; seed?: number }
  ): void {
    const owned = new Set(repo.state.prog.nodes);
    const bonusOps = treeBonusOps(TREE as TreeData, owned);
    const unlocked = Array.from(new Set([...defaultUnlockedCards(), ...repo.state.prog.cards]));
    pendingCampaign =
      extra?.chapter !== undefined && extra?.node !== undefined
        ? { chapter: extra.chapter, node: extra.node }
        : null;
    state = createRun(extra?.seed ?? Math.floor(Math.random() * 1e9), modeId, {
      heroId,
      bonusOps,
      unlockedCards: unlocked,
      bossId: extra?.bossId,
      campaignNodeId: extra?.nodeId,
    });
    lastCommitted = null;
    paused = false;
    setOverlay('none');
  }

  let treeMount: ReturnType<typeof mountTree> | null = null;
  let camMount: ReturnType<typeof mountCampaign> | null = null;

  function openTree(): void {
    treeOpen = true;
    setOverlay('none');
    treeMount = mountTree(treeHost!, {
      tree: TREE as TreeData,
      heroArchetype: heroById(heroId)?.archetype ?? '',
      getOwned: () => repo.state.prog.nodes,
      getBoughtAt: () => repo.state.prog.nodeAt ?? {},
      getImpulses: () => repo.wallet().impulse,
      onBuy: (node) => {
        try {
          repo.buyNode(node.id, node.cost);
        } catch (e) {
          return { ok: false, error: e instanceof Error ? e.message : T.treeNoImpulse };
        }
        if (node.cardId) repo.unlockCard(node.cardId);
        if (node.heroId) repo.unlockHero(node.heroId);
        return { ok: true };
      },
      onRespec: (node, refund) => {
        try {
          if (!repo.refundNode(node.id, refund)) return { ok: false, error: T.treeBlocked };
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
    treeMount.open();
  }

  function openCampaign(): void {
    camOpen = true;
    setOverlay('none');
    camMount = mountCampaign(camHost!, {
      data: CAMPAIGN,
      modes: MODES,
      progress: progress(),
      onEnter: (node: CampaignNode, chapter: number, index: number) => {
        camOpen = false;
        camHost!.hidden = true;
        camHost!.innerHTML = '';
        camMount = null;
        startRun(node.mode ?? 'campaign', {
          bossId: node.boss,
          nodeId: node.id,
          chapter,
          node: index,
        });
      },
      onSilent: (node: CampaignNode, chapter: number, index: number) => {
        if (node.reward?.bits) repo.credit('bits', node.reward.bits, 'manual');
        if (node.reward?.impulse) repo.credit('impulse', node.reward.impulse, 'manual');
        if (node.reward?.card) repo.unlockCard(node.reward.card);
        if (node.reward?.hero) repo.unlockHero(node.reward.hero);
        const ch = chapterOf(CAMPAIGN, chapter);
        const last = index + 1 >= (ch?.nodes.length ?? 0);
        repo.campaignAdvance(
          last ? Math.min(12, chapter + 1) : chapter,
          last ? 0 : index + 1,
          node.id
        );
        camMount?.open();
      },
      onEnding: (key: string) => {
        repo.campaignSetEnding(key);
        const end = endingOf(CAMPAIGN, key);
        if (end) repo.claimStatus(end.status);
        camMount?.open();
      },
      onReset: () => {
        repo.campaignReset();
        camMount?.open();
      },
      onClose: () => {
        camOpen = false;
        camMount = null;
        camHost!.hidden = true;
        camHost!.innerHTML = '';
        showHub();
      },
    });
    camMount.open();
  }

  function openEconomy(): void {
    ecoOpen = true;
    setOverlay('none');
    eco.open();
  }

  function openAchievements(): void {
    achOpen = true;
    setOverlay('none');
    ach.open();
  }

  function openSocial(): void {
    socOpen = true;
    setOverlay('none');
    soc.open();
  }

  function openAdmin(): void {
    adminOpen = true;
    paused = true;
    adminHost!.hidden = false;
    setOverlay('none');
    admin.open();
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

  function modeButtons(): string {
    const p = progress();
    return MODES.map((m: ModeDef) => {
      const unlocked = modeUnlocked(m, p);
      const label = unlocked ? m.name : `${m.name} · ${T.modesLocked} ${m.unlock?.chapter ?? 1}`;
      return `<button class="btn ghost" data-mode="${m.id}" ${unlocked ? '' : 'disabled'} style="opacity:${
        unlocked ? '1' : '0.4'
      }">
        ${label}<br><span style="font-size:10px;opacity:.55">${modeNetLabel(m)}</span>
      </button>`;
    }).join('');
  }

  function showHub(): void {
    if (anyPanel()) return;
    const p = progress();
    const top = highestCleared(CAMPAIGN, p);
    const finished = isCampaignFinished(CAMPAIGN, p);
    const w = repo.wallet();

    const heroes = unlockedHeroes()
      .map(
        (hh) =>
          `<button class="card ${heroId === hh.id ? 'rare' : ''}" data-hero="${hh.id}" style="min-height:56px">
             <div class="n">${hh.name}</div>
             <div class="d">${hh.rig.palette} · ${hh.archetype}</div>
           </button>`
      )
      .join('');

    setOverlay(
      'hub',
      `<div class="stamp" data-admin-gate>${T.title}</div>
       <div class="title">${T.title}</div>
       <div class="sub">${T.tagline}</div>
       <div class="sub">${nodeProgressLabel(p)} · глав закрыто ${top}/12 · импульсы ${w.impulse}</div>
       <div class="row">
         <button class="btn" id="openCampaign">${T.contourOpen}</button>
         <button class="btn ghost" id="openTree">${T.treeOpen} · ${repo.state.prog.nodes.length}</button>
         <button class="btn ghost" id="openEco">${T.econOpen} · ${w.bits}</button>
         <button class="btn ghost" id="openAch">${T.achOpen} · ${repo.state.achieved.length}</button>
         <button class="btn ghost" id="openSoc">Связи</button>
       </div>
       ${finished ? '<div class="sub" style="color:#39FF88">контур пройден</div>' : ''}
       <div class="sub">${T.modesTitle} · ${T.modesLead}</div>
       <div class="cards">${heroes}</div>
       <div class="row" id="modes">${modeButtons()}</div>
       <div class="sub">${
         errors.length ? 'Опись контента: ' + errors.length + ' замечаний' : 'Опись контента цела'
       }</div>`
    );

    bindAdminGate();

    overlay!.querySelector<HTMLButtonElement>('#openCampaign')?.addEventListener('click', () => {
      if (!guardOk()) return;
      openCampaign();
    });
    overlay!.querySelector<HTMLButtonElement>('#openTree')?.addEventListener('click', () => {
      if (!guardOk()) return;
      openTree();
    });
    overlay!.querySelector<HTMLButtonElement>('#openEco')?.addEventListener('click', () => {
      if (!guardOk()) return;
      openEconomy();
    });
    overlay!.querySelector<HTMLButtonElement>('#openAch')?.addEventListener('click', () => {
      if (!guardOk()) return;
      openAchievements();
    });
    overlay!.querySelector<HTMLButtonElement>('#openSoc')?.addEventListener('click', () => {
      if (!guardOk()) return;
      openSocial();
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
        const id = btn.dataset.mode ?? 'flow';
        const mode = MODES.find((m) => m.id === id);
        if (!mode || !modeUnlocked(mode, progress())) return;
        passPending = null;
        startRun(id);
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
        (c, i) => `<button class="card ${c.rarity}" data-i="${i}">
          <div class="n">${c.name}</div><div class="d">${c.desc}</div></button>`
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
    const mode = MODES.find((m) => m.id === s.modeId);
    const win = r.status === 'won';

    if (lastCommitted !== s) {
      lastCommitted = s;
      commitRun(r, { mode: s.modeId, seed: s.seed }, pendingCampaign ?? undefined);
    }

    if (mode?.net === 'pass' && win) {
      if (!passPending) {
        passPending = { score: r.score, heroId: s.heroId, seed: s.seed };
        setOverlay(
          'result',
          `<div class="stamp">${T.title}</div>
           <div class="title">${T.modesPassFirst}</div>
           <div class="stat">${r.score}</div>
           <div class="sub">${T.modesPassHandoff}</div>
           <button class="btn" id="passNext">${T.modesPassSecond}</button>
           <button class="btn ghost" id="hubNow">${T.toHub}</button>`
        );
        overlay!.querySelector<HTMLButtonElement>('#passNext')?.addEventListener('click', () => {
          if (!guardOk()) return;
          const first = passPending;
          passPending = null;
          state = createRun(first?.seed ?? 1, s.modeId, { heroId: s.heroId });
          lastCommitted = null;
          setOverlay('none');
        });
        overlay!.querySelector<HTMLButtonElement>('#hubNow')?.addEventListener('click', () => {
          if (!guardOk()) return;
          passPending = null;
          state = null;
          showHub();
        });
        return;
      }

      const firstScore = passPending.score;
      const best = Math.max(firstScore, r.score);
      passPending = null;
      setOverlay(
        'result',
        `<div class="stamp">${T.title}</div>
         <div class="title">${T.modesPassResult}</div>
         <div class="stat">${best}</div>
         <div class="sub">первый ${firstScore} · второй ${r.score}</div>
         <div class="row">
           <button class="btn" id="again">${T.again}</button>
           <button class="btn ghost" id="hubNow">${T.toHub}</button>
         </div>`
      );
      overlay!.querySelector<HTMLButtonElement>('#again')?.addEventListener('click', () => {
        if (!guardOk()) return;
        state = createRun(Math.floor(Math.random() * 1e9), s.modeId, { heroId: s.heroId });
        lastCommitted = null;
        setOverlay('none');
      });
      overlay!.querySelector<HTMLButtonElement>('#hubNow')?.addEventListener('click', () => {
        if (!guardOk()) return;
        state = null;
        showHub();
      });
      return;
    }

    const w = repo.wallet();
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
         <button class="btn ghost" id="hubNow">${T.toHub}</button>
       </div>`
    );
    overlay!.querySelector<HTMLButtonElement>('#again')?.addEventListener('click', () => {
      if (!guardOk()) return;
      state = createRun(Math.floor(Math.random() * 1e9), s.modeId, {
        heroId: s.heroId,
        lastRun: s.taken,
        bonusOps: s.treeOps,
        unlockedCards: s.unlocked,
      });
      lastCommitted = null;
      setOverlay('none');
    });
    overlay!.querySelector<HTMLButtonElement>('#hubNow')?.addEventListener('click', () => {
      if (!guardOk()) return;
      state = null;
      showHub();
    });
  }

  pauseBtn.addEventListener('click', () => {
    if (anyPanel()) return;
    if (!state || state.status !== 'running' || state.offers) return;
    paused = true;
    showPause();
  });

  skillBtn.addEventListener('click', () => {
    if (anyPanel()) return;
    if (!state || paused || state.status !== 'running' || state.offers) return;
    wantActive = true;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (anyPanel()) return;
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

    if (!anyPanel() && state && !paused && state.status === 'running' && !state.offers) {
      const input: Input = { mx: joy.x, my: joy.y, active: wantActive };
      wantActive = false;
      stepRun(state, input, dt);
    }

    draw(ctx!, state, canvas!.clientWidth, canvas!.clientHeight, now);

    if (state && !anyPanel()) {
      const act = ACTIVE_BY_ID.get(state.activeId);
      skillEl.style.opacity = state.activeCd > 0 ? '0.4' : '1';
      skillEl.textContent = act ? act.name.slice(0, 4) : '—';
      const boss = state.bossId ? ` · ${T.bossTitle}` : '';
      hud!.innerHTML = `<span>Слой ${state.level}${boss}</span><span>Биты ${state.bits}</span><span>${Math.max(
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

  showHub();
  requestAnimationFrame(frame);
}
