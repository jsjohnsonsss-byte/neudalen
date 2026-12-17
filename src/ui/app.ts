import {
  createRun, stepRun, pickCard, rerollOffers, runResult, tryActive,
  type Input, type RunState,
} from '../sim/run';
import { draw, drawChrome, cameraFor, NO_SHAKE, type Shake } from '../render/render';
import { VisualState } from '../render/visual';
import {
  CosmeticFx, drawAura, drawFilter, drawNameplate, drawPet, drawSpawnFx, drawTrail,
} from '../render/cosmetics';
import {
  ACTIVE_BY_ID, CAMPAIGN, HEROES, MODE_BY_ID, MODES, TREE,
  defaultHeroId, defaultUnlockedCards, validateContent,
} from '../sim/content';
import { equippedDef, type Equipped } from '../sim/cosmetics';
import {
  seasonCurrency, seasonCurrencyName, seasonDaysLeft, seasonName, loadSeasonState,
} from '../sim/seasonRuntime';
import { botScoreAt, botTarget, mySide, winnerOf, type LiveRoom } from '../sim/live';
import { LiveStore } from '../store/liveStore';
import { treeBonusOps, type TreeData } from '../sim/tree';
import {
  chapterOf, endingOf, highestCleared, isCampaignFinished,
  modeNetLabel, modeUnlocked, nodeProgressLabel,
} from '../sim/campaign';
import { commitRun } from '../store/progress';
import { getRepo } from '../store/index';
import { CosmeticStore } from '../store/cosmeticStore';
import { T } from '../content/strings';
import { mountAdmin } from '../admin/index';
import { mountTree } from './tree';
import { mountCampaign } from './campaign';
import { mountEconomy } from './economy';
import { mountAchievements } from './achievements';
import { mountCodex } from './codex';
import { mountSocial } from './social';
import { mountProfile } from './profile';
import { mountSeasonPanel } from './seasonPanel';
import { mountAuction } from './auction';
import { mountLive } from './live';
import { ensureAudio, isMuted, play, resetAudio, toggleMuted } from '../audio/audio';
import type { CombatEvent } from '../sim/events';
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

const STICK_RADIUS = 44;
const KF_LIFE_MS = 4200;
const KF_MAX = 4;

const FAMILY_LABEL: Record<string, string> = {
  malware: 'вирус',
  garbage: 'мусор',
  daemons: 'демон',
  threads: 'поток',
  bots: 'бот',
  firewall: 'фаервол',
  glitch: 'глюк',
  cryptid: 'архив',
  admin: 'админ',
};

function injectStyle(): void {
  if (document.getElementById('appExt')) return;
  const st = document.createElement('style');
  st.id = 'appExt';
  st.textContent = `
  .kf {
    position: absolute; right: 12px;
    top: calc(96px + env(safe-area-inset-top));
    width: 172px; z-index: 5; pointer-events: none;
    display: flex; flex-direction: column; gap: 4px; align-items: flex-end;
  }
  .kfRow {
    display: inline-flex; align-items: baseline; gap: 6px;
    font-size: 11px; padding: 3px 8px; border-radius: 4px;
    background: rgba(18, 24, 38, .82);
    border: 1px solid var(--stroke-soft, #1B2233);
    color: var(--text-primary, #E6EDF3);
    animation: kfIn .18s ease-out;
    transition: opacity .35s ease;
    max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .kfRow .fam { color: var(--text-dim, #8C97A8); font-size: 10px; }
  .kfRow.boss { border-color: rgba(232,196,106,.6); color: var(--accent-warn, #E8C46A); }
  .kfRow.out { opacity: 0; }
  @keyframes kfIn { from { transform: translateX(18px); opacity: 0; } to { transform: none; opacity: 1; } }

  .round#mute {
    top: calc(10px + env(safe-area-inset-top));
    right: 76px; width: 44px; height: 44px; border-radius: 22px; font-size: 15px;
  }
  .chip.combo { color: var(--accent-ok, #39FF88); border-color: rgba(57,255,136,.45); }
  .chip.season { color: var(--accent-warn, #E8C46A); border-color: rgba(232,196,106,.4); }

  .ghost { position: absolute; left: 12px; right: 12px; z-index: 5;
    top: calc(78px + env(safe-area-inset-top)); pointer-events: none; }
  .ghostTrack { position: relative; height: 5px; border-radius: 3px;
    background: rgba(42,52,70,.9); border: 1px solid var(--stroke-soft, #1B2233); }
  .ghostTrack i { position: absolute; left: 0; top: 0; bottom: 0;
    background: linear-gradient(90deg,#1FBF66,#39FF88); border-radius: 3px; }
  .ghostTrack b { position: absolute; top: -3px; width: 3px; height: 11px;
    background: var(--accent-warn, #E8C46A); border-radius: 2px; }
  .ghostLbl { margin-top: 3px; font-size: 10px; letter-spacing: .04em;
    color: var(--text-dim, #8C97A8); }
  `;
  document.head.appendChild(st);
}

export function mountApp(root: HTMLElement): void {
  injectStyle();

  const errors = validateContent();
  const repo = getRepo();
  const cosStore = new CosmeticStore();
  const fx = new CosmeticFx();
  const liveStore = new LiveStore();

  root.innerHTML = `
    <div class="wrap">
      <canvas id="game"></canvas>
      <div class="hud" id="hud"></div>
      <div class="ghost" id="ghost" style="display:none">
        <div class="ghostTrack"><i id="ghostMe" style="width:0%"></i><b id="ghostBot" style="left:0%"></b></div>
        <div class="ghostLbl" id="ghostLbl"></div>
      </div>
      <div class="kf" id="kf"></div>
      <div class="stick" id="stick" style="display:none"><div class="knob" id="knob"></div></div>
      <button class="round" id="mute" aria-label="звук">♪</button>
      <button class="round" id="pause">II</button>
      <button class="round" id="skill" disabled>—</button>
      <div class="overlay" id="overlay"></div>
      <div id="tree" style="position:absolute;inset:0;z-index:16;background:var(--bg-base);overflow:auto" hidden></div>
      <div id="cam" style="position:absolute;inset:0;z-index:17;background:var(--bg-base)" hidden></div>
      <div id="eco" style="position:absolute;inset:0;z-index:18;background:var(--bg-base)" hidden></div>
      <div id="ach" style="position:absolute;inset:0;z-index:18;background:var(--bg-base)" hidden></div>
      <div id="cdx" style="position:absolute;inset:0;z-index:18;background:var(--bg-base)" hidden></div>
      <div id="sea" style="position:absolute;inset:0;z-index:18;background:var(--bg-base)" hidden></div>
      <div id="auc" style="position:absolute;inset:0;z-index:19;background:var(--bg-base)" hidden></div>
      <div id="liveP" style="position:absolute;inset:0;z-index:19;background:var(--bg-base)" hidden></div>
      <div id="soc" style="position:absolute;inset:0;z-index:19;background:var(--bg-base)" hidden></div>
      <div id="prof" style="position:absolute;inset:0;z-index:19;background:var(--bg-base)" hidden></div>
      <div id="admin" style="position:absolute;inset:0;z-index:20;background:var(--bg-base);overflow:auto" hidden></div>
    </div>`;

  const canvas = root.querySelector<HTMLCanvasElement>('#game');
  const hud = root.querySelector<HTMLElement>('#hud');
  const kfEl = root.querySelector<HTMLElement>('#kf');
  const overlay = root.querySelector<HTMLElement>('#overlay');
  const pauseBtn = root.querySelector<HTMLButtonElement>('#pause');
  const skillBtn = root.querySelector<HTMLButtonElement>('#skill');
  const muteBtn = root.querySelector<HTMLButtonElement>('#mute');
  const adminHost = root.querySelector<HTMLElement>('#admin');
  const treeHost = root.querySelector<HTMLElement>('#tree');
  const camHost = root.querySelector<HTMLElement>('#cam');
  const ecoHost = root.querySelector<HTMLElement>('#eco');
  const achHost = root.querySelector<HTMLElement>('#ach');
  const cdxHost = root.querySelector<HTMLElement>('#cdx');
  const seaHost = root.querySelector<HTMLElement>('#sea');
  const aucHost = root.querySelector<HTMLElement>('#auc');
  const liveHost = root.querySelector<HTMLElement>('#liveP');
  const socHost = root.querySelector<HTMLElement>('#soc');
  const profHost = root.querySelector<HTMLElement>('#prof');
  const stickEl = root.querySelector<HTMLElement>('#stick');
  const knobEl = root.querySelector<HTMLElement>('#knob');
  const ghostEl = root.querySelector<HTMLElement>('#ghost');
  const ghostMe = root.querySelector<HTMLElement>('#ghostMe');
  const ghostBot = root.querySelector<HTMLElement>('#ghostBot');
  const ghostLbl = root.querySelector<HTMLElement>('#ghostLbl');

  if (
    !canvas || !hud || !kfEl || !overlay || !pauseBtn || !skillBtn || !muteBtn ||
    !adminHost || !treeHost || !camHost || !ecoHost || !achHost || !cdxHost ||
    !seaHost || !aucHost || !liveHost || !socHost || !profHost ||
    !stickEl || !knobEl || !ghostEl || !ghostMe || !ghostBot || !ghostLbl
  ) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const skillEl: HTMLButtonElement = skillBtn;
  const visual = new VisualState();

  let heroId = repo.state.prog.heroes[0] ?? defaultHeroId();
  let wantActive = false;
  let state: RunState | null = null;
  let paused = false;
  let adminOpen = false;
  let treeOpen = false;
  let camOpen = false;
  let ecoOpen = false;
  let achOpen = false;
  let cdxOpen = false;
  let seaOpen = false;
  let aucOpen = false;
  let liveOpen = false;
  let socOpen = false;
  let profOpen = false;
  let overlayKind: OverlayKind = 'none';
  let screenEnteredAt = performance.now();
  let lastCommitted: RunState | null = null;
  let joy: Joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0, active: false };
  let passPending: { score: number; heroId: string; seed: number } | null = null;
  let pendingCampaign: { chapter: number; node: number } | null = null;
  let liveRoom: LiveRoom | null = null;

  function anyPanel(): boolean {
    return (
      adminOpen || treeOpen || camOpen || ecoOpen || achOpen ||
      cdxOpen || seaOpen || aucOpen || liveOpen || socOpen || profOpen
    );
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

  const cdx = mountCodex(cdxHost, {
    onClose: () => {
      cdxOpen = false;
      cdxHost.hidden = true;
      cdxHost.innerHTML = '';
      showHub();
    },
  });

  const sea = mountSeasonPanel(seaHost, {
    onClose: () => {
      seaOpen = false;
      seaHost.hidden = true;
      seaHost.innerHTML = '';
      showHub();
    },
  });

  const auc = mountAuction(aucHost, {
    onClose: () => {
      aucOpen = false;
      aucHost.hidden = true;
      aucHost.innerHTML = '';
      showHub();
    },
  });

  let live: ReturnType<typeof mountLive> | null = null;

  const soc = mountSocial(socHost, {
    onClose: () => {
      socOpen = false;
      socHost.hidden = true;
      socHost.innerHTML = '';
      showHub();
    },
  });

  let prof: ReturnType<typeof mountProfile> | null = null;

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
      stickEl!.style.display = 'none';
      kfEl!.style.display = 'none';
      return;
    }
    overlay!.classList.remove('hidden');
    overlay!.innerHTML = html;
    stickEl!.style.display = 'none';
    kfEl!.style.display = 'none';
    overlay!.scrollTop = 0;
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

  function updateMuteLabel(): void {
    muteBtn!.textContent = isMuted() ? '▢' : '♪';
  }
  updateMuteLabel();

  muteBtn.addEventListener('click', () => {
    toggleMuted();
    updateMuteLabel();
    ensureAudio();
  });

  function resetRunVisuals(): void {
    visual.reset();
    fx.clear();
    resetAudio();
    kfEl!.innerHTML = '';
    ghostEl!.style.display = 'none';
  }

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
    resetRunVisuals();
    lastCommitted = null;
    paused = false;
    setOverlay('none');
    kfEl!.style.display = 'flex';
    if (liveRoom) {
      ghostEl!.style.display = 'block';
    }
  }

  let treeMount: ReturnType<typeof mountTree> | null = null;
  let camMount: ReturnType<typeof mountCampaign> | null = null;

  function openTree(): void {
    treeOpen = true;
    setOverlay('none');
    treeHost!.hidden = false;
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
    camHost!.hidden = false;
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
    ecoHost!.hidden = false;
    eco.open();
  }

  function openAchievements(): void {
    achOpen = true;
    setOverlay('none');
    achHost!.hidden = false;
    ach.open();
  }

  function openCodex(): void {
    cdxOpen = true;
    setOverlay('none');
    cdxHost!.hidden = false;
    cdx.open();
  }

  function openSeason(): void {
    seaOpen = true;
    setOverlay('none');
    seaHost!.hidden = false;
    sea.open();
  }

  function openAuction(): void {
    aucOpen = true;
    setOverlay('none');
    aucHost!.hidden = false;
    auc.open();
  }

  function openLive(): void {
    liveOpen = true;
    setOverlay('none');
    liveHost!.hidden = false;
    live = mountLive(liveHost!, {
      onStart: (room) => {
        liveOpen = false;
        live = null;
        liveHost!.hidden = true;
        liveHost!.innerHTML = '';
        liveRoom = room;
        const me = repo.state.player;
        const side = mySide(room, me.id);
        if (side === 'guest') {
          liveStore.join(room.id, me.id, me.nick);
        }
        startRun(room.modeId, { seed: room.seed });
      },
      onClose: () => {
        liveOpen = false;
        live = null;
        liveHost!.hidden = true;
        liveHost!.innerHTML = '';
        showHub();
      },
    });
    live.open();
  }

  function openSocial(): void {
    socOpen = true;
    setOverlay('none');
    socHost!.hidden = false;
    soc.open();
  }

  function openProfile(): void {
    profOpen = true;
    setOverlay('none');
    profHost!.hidden = false;
    prof = mountProfile(profHost!, {
      heroId,
      onClose: () => {
        profOpen = false;
        prof = null;
        profHost!.hidden = true;
        profHost!.innerHTML = '';
        showHub();
      },
    });
    prof.open();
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
      return `<button class="card ${unlocked ? '' : 'common'}" data-mode="${m.id}" ${
        unlocked ? '' : 'disabled'
      } style="opacity:${unlocked ? '1' : '0.42'};min-height:64px">
        <div class="n">${label}</div>
        <div class="d">${modeNetLabel(m)} · ${Math.round(m.durationSec / 60)} мин</div>
      </button>`;
    }).join('');
  }

  function showHub(): void {
    if (anyPanel()) return;
    const p = progress();
    const top = highestCleared(CAMPAIGN, p);
    const finished = isCampaignFinished(CAMPAIGN, p);
    const w = repo.wallet();
    const cosCount = cosStore.owned().length;
    const st = repo.state.stats;
    const codexOpen =
      (st['kills.total'] ?? 0) > 0 || (st['campaign.chapter'] ?? 1) > 1 ? ' · есть' : '';

    const seaCur = seasonCurrency();
    const seaLeft = seasonDaysLeft(loadSeasonState());

    const heroes = unlockedHeroes()
      .map(
        (hh) =>
          `<button class="card ${heroId === hh.id ? 'picked rare' : ''}" data-hero="${hh.id}">
             <div class="n">${hh.name}</div>
             <div class="d">${hh.archetype} · ${hh.rig.palette}</div>
           </button>`
      )
      .join('');

    setOverlay(
      'hub',
      `<div class="stamp" data-admin-gate>${T.title}</div>
       <div class="title">${T.title}</div>
       <div class="sub">${T.tagline}</div>

       <div class="hudRow" style="justify-content:center">
         <span class="chip">${nodeProgressLabel(p)}</span>
         <span class="chip">глав <b>${top}</b>/12</span>
         <span class="chip">импульсы <b>${w.impulse}</b></span>
         <span class="chip">биты <b>${w.bits}</b></span>
       </div>

       <div class="hudRow" style="justify-content:center">
         <span class="chip season" id="openSeasonChip">${seasonName()} · ${seasonCurrencyName()} <b>${seaCur}</b> · ${seaLeft} дн.</span>
       </div>

       <div class="divider"></div>

       <button class="btn" id="openCampaign">${T.contourOpen}</button>
       <div class="row">
         <button class="btn ghost" id="openTree">${T.treeOpen} · ${repo.state.prog.nodes.length}</button>
         <button class="btn ghost" id="openEco">${T.econOpen}</button>
         <button class="btn ghost" id="openAch">${T.achOpen} · ${repo.state.achieved.length}</button>
         <button class="btn ghost" id="openCdx">Опись${codexOpen}</button>
         <button class="btn ghost" id="openProf">Профиль · ${cosCount}</button>
         <button class="btn ghost" id="openAuc">Аукцион</button>
         <button class="btn ghost" id="openLive">Канал</button>
         <button class="btn ghost" id="openSea">Сезон</button>
         <button class="btn ghost" id="openSoc">Связи</button>
       </div>

       ${finished ? '<div class="chip">контур пройден</div>' : ''}

       <div class="divider"></div>

       <div class="sub">носитель</div>
       <div class="cards">${heroes}</div>

       <div class="divider"></div>

       <div class="sub">${T.modesLead}</div>
       <div class="row" id="modes">${modeButtons()}</div>

       ${
         errors.length
           ? `<div class="notice">Опись контента: ${errors.length} замечаний — открой админку (5 тапов по названию выше) и нажми «Проверить».</div>`
           : ''
       }`
    );

    bindAdminGate();

    overlay!.querySelector<HTMLButtonElement>('#openSeasonChip')?.addEventListener('click', () => {
      if (!guardOk()) return;
      openSeason();
    });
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
    overlay!.querySelector<HTMLButtonElement>('#openCdx')?.addEventListener('click', () => {
      if (!guardOk()) return;
      openCodex();
    });
    overlay!.querySelector<HTMLButtonElement>('#openProf')?.addEventListener('click', () => {
      if (!guardOk()) return;
      openProfile();
    });
    overlay!.querySelector<HTMLButtonElement>('#openAuc')?.addEventListener('click', () => {
      if (!guardOk()) return;
      openAuction();
    });
    overlay!.querySelector<HTMLButtonElement>('#openLive')?.addEventListener('click', () => {
      if (!guardOk()) return;
      openLive();
    });
    overlay!.querySelector<HTMLButtonElement>('#openSea')?.addEventListener('click', () => {
      if (!guardOk()) return;
      openSeason();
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
        liveRoom = null;
        startRun(id);
      });
    });
  }

  function showPause(): void {
    setOverlay(
      'pause',
      `<div class="stamp">${T.title}</div>
       <div class="title">${T.pauseTitle}</div>
       <div class="divider"></div>
       <button class="btn" id="resume">${T.pauseResume}</button>
       <button class="btn ghost" id="muteRow">${isMuted() ? 'звук выключен' : 'звук включён'}</button>
       <button class="btn ghost" id="leave">${T.pauseLeave}</button>`
    );
    overlay!.querySelector<HTMLButtonElement>('#resume')?.addEventListener('click', () => {
      if (!guardOk()) return;
      paused = false;
      setOverlay('none');
    });
    overlay!.querySelector<HTMLButtonElement>('#muteRow')?.addEventListener('click', () => {
      toggleMuted();
      updateMuteLabel();
      showPause();
    });
    overlay!.querySelector<HTMLButtonElement>('#leave')?.addEventListener('click', () => {
      if (!guardOk()) return;
      state = null;
      paused = false;
      liveRoom = null;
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
       <div class="sub">слой ${s.level} · рероллов ${s.rerollsLeft}</div>
       <div class="divider"></div>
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

  function liveSummaryHtml(): string {
    if (!liveRoom) return '';
    const me = repo.state.player;
    const side = mySide(liveRoom, me.id) ?? 'host';
    const myScore = side === 'host' ? liveRoom.hostScore : liveRoom.guestScore;
    const oppScore = side === 'host' ? liveRoom.guestScore : liveRoom.hostScore;
    const bot = botTarget(liveRoom);
    const win = winnerOf(liveRoom);
    return `<div class="sub">канал: ты <b>${myScore}</b> · соперник <b>${
      oppScore || bot
    }</b>${win ? ' · ' + (win === 'draw' ? 'ровно' : win === side ? 'победа' : 'поражение') : ''}</div>`;
  }

  function showResult(s: RunState): void {
    const r = runResult(s);
    const mode = MODES.find((m) => m.id === s.modeId);
    const win = r.status === 'won';

    if (lastCommitted !== s) {
      lastCommitted = s;

      if (liveRoom) {
        const me = repo.state.player;
        const side = mySide(liveRoom, me.id) ?? 'host';
        const updated = liveStore.record(liveRoom.id, side, r.score);
        if (updated) {
          liveRoom = updated;
          const myScore = side === 'host' ? updated.hostScore : updated.guestScore;
          const botScore = botTarget(updated);
          liveStore.pushHistory(updated, myScore, botScore, myScore >= botScore);
        }
      }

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
          resetRunVisuals();
          lastCommitted = null;
          setOverlay('none');
          kfEl!.style.display = 'flex';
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
        resetRunVisuals();
        lastCommitted = null;
        setOverlay('none');
        kfEl!.style.display = 'flex';
      });
      overlay!.querySelector<HTMLButtonElement>('#hubNow')?.addEventListener('click', () => {
        if (!guardOk()) return;
        state = null;
        showHub();
      });
      return;
    }

    const w = repo.wallet();
    const seaCur = seasonCurrency();
    const seaName = seasonCurrencyName();

    setOverlay(
      'result',
      `<div class="stamp">${T.title}</div>
       <div class="title">${win ? T.winTitle : T.loseTitle}</div>
       <div class="stat">${r.score}</div>
       <div class="divider"></div>
       <div class="hudRow" style="justify-content:center">
         <span class="chip">биты <b>${r.bits}</b></span>
         <span class="chip">убито <b>${r.kills}</b></span>
         <span class="chip">слой <b>${r.level}</b></span>
       </div>
       <div class="sub">${win ? T.winBody : T.loseBody}${
        r.mutator ? '<br>мутатор: ' + r.mutator : ''
      }</div>
       ${liveSummaryHtml()}
       <div class="sub">в описи: <b>${w.bits}</b> бит · <b>${w.impulse}</b> импульсов</div>
       <div class="sub">сезон: <b>${seaCur}</b> ${seaName}</div>
       <div class="row">
         <button class="btn" id="again">${T.again}</button>
         <button class="btn ghost" id="hubNow">${T.toHub}</button>
       </div>`
    );
    overlay!.querySelector<HTMLButtonElement>('#again')?.addEventListener('click', () => {
      if (!guardOk()) return;
      const seed = liveRoom ? liveRoom.seed : Math.floor(Math.random() * 1e9);
      state = createRun(seed, s.modeId, {
        heroId: s.heroId,
        lastRun: s.taken,
        bonusOps: s.treeOps,
        unlockedCards: s.unlocked,
      });
      resetRunVisuals();
      lastCommitted = null;
      setOverlay('none');
      kfEl!.style.display = 'flex';
      if (liveRoom) ghostEl!.style.display = 'block';
    });
    overlay!.querySelector<HTMLButtonElement>('#hubNow')?.addEventListener('click', () => {
      if (!guardOk()) return;
      state = null;
      liveRoom = null;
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
    ensureAudio();
    if (anyPanel()) return;
    if (!state || paused || state.status !== 'running' || state.offers) return;
    if (joy.active) return;
    joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, active: true };
    stickEl!.style.display = 'block';
    stickEl!.style.left = `${e.clientX}px`;
    stickEl!.style.top = `${e.clientY}px`;
    knobEl!.style.transform = 'translate(0px, 0px)';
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
    const len = Math.hypot(dx, dy) || 0.0001;
    const k = len > STICK_RADIUS ? STICK_RADIUS / len : 1;
    joy.x = (dx * k) / STICK_RADIUS;
    joy.y = (dy * k) / STICK_RADIUS;
    knobEl!.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  });

  const endJoy = (e: PointerEvent): void => {
    if (e.pointerId !== joy.id) return;
    joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0, active: false };
    stickEl!.style.display = 'none';
    knobEl!.style.transform = 'translate(0px, 0px)';
  };
  canvas.addEventListener('pointerup', endJoy);
  canvas.addEventListener('pointercancel', endJoy);
  canvas.addEventListener('pointerleave', endJoy);

  function pushKillfeed(ev: Extract<CombatEvent, { kind: 'kill' }>): void {
    const row = document.createElement('div');
    row.className = `kfRow${ev.boss ? ' boss' : ''}`;
    const fam = FAMILY_LABEL[ev.family] ?? ev.family;
    row.innerHTML = ev.boss
      ? `<span>${ev.name}</span>`
      : `<span>${ev.name}</span><span class="fam">${fam}</span>`;
    kfEl!.prepend(row);
    while (kfEl!.children.length > KF_MAX) {
      kfEl!.removeChild(kfEl!.lastChild as Node);
    }
    window.setTimeout(() => row.classList.add('out'), KF_LIFE_MS - 800);
    window.setTimeout(() => {
      if (row.parentNode) row.parentNode.removeChild(row);
    }, KF_LIFE_MS);
  }

  function drainEvents(s: RunState): void {
    if (s.events.length === 0) return;

    const eq = cosStore.equipped();
    const killDef = equippedDef(eq, 'killfx');

    for (const ev of s.events) {
      if (ev.kind === 'hit') play(ev.crit ? 'crit' : 'hit');
      else if (ev.kind === 'kill') {
        play(ev.boss ? 'boss' : 'kill');
        pushKillfeed(ev);
        fx.pushKill(ev.x, ev.y, killDef);
      } else if (ev.kind === 'pickup') play('pickup');
      else if (ev.kind === 'levelup') play('levelup');
      else if (ev.kind === 'damaged') play('damaged');
      else if (ev.kind === 'skill') play('ult');
    }

    visual.applyEvents(s.events);
    s.events.length = 0;
  }

  function updateGhost(s: RunState): void {
    if (!liveRoom) {
      ghostEl!.style.display = 'none';
      return;
    }
    const mode = MODE_BY_ID.get(s.modeId);
    const dur = mode?.durationSec ?? 180;
    const bot = botScoreAt(liveRoom, s.t, dur);
    const target = Math.max(botTarget(liveRoom), 1);
    const mePct = Math.min(100, (s.score / target) * 100);
    const botPct = Math.min(100, (bot / target) * 100);

    ghostEl!.style.display = 'block';
    ghostMe!.style.width = `${mePct.toFixed(1)}%`;
    ghostBot!.style.left = `${botPct.toFixed(1)}%`;
    ghostLbl!.textContent = `ты ${s.score} · призрак ${bot} · цель ${target}`;
  }

  function cosmeticPass(s: RunState, now: number, shake: Shake): void {
    const w = canvas!.clientWidth;
    const h = canvas!.clientHeight;
    const eq: Equipped = cosStore.equipped();
    const cam = cameraFor(w, h, s);

    ctx!.save();
    ctx!.translate(cam.ox + shake.x, cam.oy + shake.y);
    ctx!.scale(cam.scale, cam.scale);

    const vx = s.player.x - s.player.lastX;
    const vy = s.player.y - s.player.lastY;

    drawTrail(ctx!, equippedDef(eq, 'trail'), s.player.x, s.player.y - 6, vx, vy, now, cam.scale);
    drawAura(ctx!, equippedDef(eq, 'aura'), s.player.x, s.player.y - 6, now, cam.scale);
    drawPet(ctx!, equippedDef(eq, 'pet'), s.player.x, s.player.y, now, cam.scale);

    const plate = equippedDef(eq, 'nameplate');
    if (plate) {
      drawNameplate(ctx!, plate, s.player.x, s.player.y, repo.state.player.nick, now, cam.scale);
    }

    const spawnDef = equippedDef(eq, 'spawnfx');
    if (spawnDef) {
      for (const e of s.enemies) {
        const age = s.t * 1000 - e.bornMs;
        if (age > 320) continue;
        drawSpawnFx(ctx!, spawnDef, e.x, e.y, age / 320, cam.scale);
      }
    }

    fx.draw(ctx!, cam.scale);

    ctx!.restore();

    drawFilter(ctx!, equippedDef(eq, 'filter'), w, h, now);
  }

  function updateHud(s: RunState): void {
    const mode = MODE_BY_ID.get(s.modeId);
    const total = mode?.durationSec ?? 180;
    const left = Math.max(0, Math.round(total - s.t));
    const hpPct = Math.max(0, Math.min(100, Math.round((s.player.hp / s.player.stats.hp) * 100)));
    const bossTag = s.bossId ? '<span class="chip warn">надзиратель</span>' : '';
    const liveTag = liveRoom ? '<span class="chip season">канал</span>' : '';
    const combo = visual.combo;
    const comboTag = combo >= 5 ? `<span class="chip combo">×${combo}</span>` : '';

    hud!.innerHTML = `
      <div class="hudRow">
        <span class="chip">слой <b>${s.level}</b></span>
        <span class="chip">биты <b>${s.bits}</b></span>
        <span class="chip">${left} с</span>
        ${bossTag}
        ${liveTag}
        ${comboTag}
      </div>
      <div class="hp ${hpPct < 35 ? 'low' : ''}"><i style="width:${hpPct}%"></i></div>`;

    const act = ACTIVE_BY_ID.get(s.activeId);
    if (act) {
      const ready = s.activeCd <= 0;
      skillEl.disabled = !ready;
      skillEl.textContent = ready ? act.name.slice(0, 5) : `${Math.ceil(s.activeCd)}`;
    } else {
      skillEl.disabled = true;
      skillEl.textContent = '—';
    }
  }

  let last = performance.now();
  function frame(now: number): void {
    const dt = Math.min(33, now - last);
    last = now;

    if (!anyPanel() && state && !paused && state.status === 'running' && !state.offers) {
      const input: Input = { mx: joy.x, my: joy.y, active: wantActive };
      wantActive = false;
      stepRun(state, input, dt);
    }

    if (state) {
      drainEvents(state);
      fx.update(dt);
    }
    visual.update(dt);

    const playing = !!state && !anyPanel() && overlayKind === 'none';
    const shake: Shake = playing ? visual.shakeOffset() : NO_SHAKE;

    draw(ctx!, state, canvas!.clientWidth, canvas!.clientHeight, now, visual, shake);

    if (state && playing) {
      cosmeticPass(state, now, shake);
      drawChrome(ctx!, state, canvas!.clientWidth, canvas!.clientHeight);
      updateGhost(state);
    } else if (!liveRoom) {
      ghostEl!.style.display = 'none';
    }

    if (state && !anyPanel()) {
      updateHud(state);
      if (state.offers && overlayKind !== 'draft') showDraft(state);
      if (state.status !== 'running' && overlayKind !== 'result') showResult(state);
    } else if (!state) {
      hud!.innerHTML = '';
    }

    requestAnimationFrame(frame);
  }

  showHub();
  requestAnimationFrame(frame);
}
