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
  ACTIVE_BY_ID, ARTIFACT_BY_ID, CAMPAIGN, HEROES, MODE_BY_ID, MODES, TREE,
  defaultHeroId, defaultUnlockedCards, validateContent,
} from '../sim/content';
import { cardEffectLine, cardKind } from '../sim/cardText';
import { equippedDef, type Equipped } from '../sim/cosmetics';
import { WEAPON_BY_ID, weaponForHero } from '../sim/weapons';
import { ampOf, AMP_TPL } from '../sim/amps';
import {
  seasonCurrency, seasonCurrencyName, seasonDaysLeft, seasonName, loadSeasonState,
} from '../sim/seasonRuntime';
import { botScoreAt, botTarget, mySide, winnerOf, type LiveRoom } from '../sim/live';
import { LiveStore } from '../store/liveStore';
import { treeBonusOps, type TreeData } from '../sim/tree';
import {
  chapterOf, endingOf, highestCleared, isCampaignFinished, nodeProgressLabel,
} from '../sim/campaign';
import { commitRun } from '../store/progress';
import { getRepo } from '../store/index';
import { CosmeticStore } from '../store/cosmeticStore';
import { GAME_TAGLINE, GAME_TITLE } from '../version';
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
import { mountModes } from './modes';
import { mountHeroes } from './heroes';
import { ensureAudio, isMuted, play, resetAudio, toggleMuted } from '../audio/audio';
import type { CombatEvent } from '../sim/events';
import type { CampaignNode, LootDrop } from '../sim/types';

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
  .kf{position:absolute;right:12px;top:calc(118px + env(safe-area-inset-top));width:164px;
    z-index:5;pointer-events:none;display:flex;flex-direction:column;gap:4px;align-items:flex-end}
  .kfRow{display:inline-flex;align-items:baseline;gap:6px;font-size:10px;padding:4px 9px;
    border-radius:9px;background:rgba(12,17,25,.82);border:1px solid var(--line-soft);
    color:var(--txt);max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .kfRow .fam{color:var(--txt-mute);font-size:9px}
  .kfRow.boss{border-color:rgba(255,198,92,.6);color:var(--warn)}
  .kfRow.out{opacity:0;transition:opacity .35s ease}
  .round#mute{top:calc(10px + env(safe-area-inset-top));right:74px;width:44px;height:44px;
    border-radius:22px;font-size:14px}
  .ghost{position:absolute;left:16px;right:16px;z-index:5;
    top:calc(104px + env(safe-area-inset-top));pointer-events:none}
  .ghostTrack{position:relative;height:6px;border-radius:4px;background:rgba(30,42,58,.9);
    border:1px solid var(--line-soft);overflow:hidden}
  .ghostTrack i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#25B96E,#46F090)}
  .ghostTrack b{position:absolute;top:-2px;width:3px;height:10px;background:var(--warn);border-radius:2px}
  .ghostLbl{margin-top:4px;font-size:10px;color:var(--txt-mute)}

  .xpWrap{height:4px;border-radius:3px;background:#101827;border:1px solid var(--line-soft);
    overflow:hidden;margin-top:4px}
  .xpWrap i{display:block;height:100%;width:0;background:linear-gradient(90deg,#6C8CFF,#8FA6C4)}

  .wStrip{display:flex;gap:5px;align-items:center}
  .wSlot{display:inline-flex;align-items:center;gap:5px;font-size:10px;padding:3px 8px;
    border-radius:8px;background:rgba(12,17,25,.8);border:1px solid var(--line-soft);
    color:var(--txt-mute)}
  .wSlot b{color:var(--ok);font-weight:600}
  .wSlot .ic{font-size:12px;line-height:1}

  .loot{position:absolute;left:14px;right:14px;z-index:6;bottom:calc(96px + env(safe-area-inset-bottom));
    display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:none}
  .lootRow{font-size:11px;padding:7px 12px;border-radius:12px;
    background:rgba(12,17,25,.92);border:1px solid rgba(70,240,144,.4);color:var(--ok);
    animation:lootIn .22s ease-out}
  @keyframes lootIn{from{transform:translateY(10px);opacity:0}to{transform:none;opacity:1}}

  .pcTop{display:flex;gap:8px;align-items:baseline;justify-content:space-between}
  .pcTop .n{font-size:14px}
  .pcRar{font-size:8px;letter-spacing:.14em;text-transform:uppercase;color:var(--txt-mute)}
  .pcEff{font-size:11px;color:var(--ok);line-height:1.5;background:rgba(70,240,144,.07);
    border:1px solid rgba(70,240,144,.22);border-radius:10px;padding:7px 10px;margin-top:2px}
  .pcTag{font-size:9px;letter-spacing:.06em;color:var(--txt-mute);margin-top:2px}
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
      <div class="loot" id="loot"></div>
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
      <div id="modesP" style="position:absolute;inset:0;z-index:19;background:var(--bg-base)" hidden></div>
      <div id="heroesP" style="position:absolute;inset:0;z-index:19;background:var(--bg-base)" hidden></div>
      <div id="admin" style="position:absolute;inset:0;z-index:20;background:var(--bg-base);overflow:auto" hidden></div>
    </div>`;

  const q = <T extends HTMLElement>(id: string): T | null => root.querySelector<T>(`#${id}`);

  const canvas = q<HTMLCanvasElement>('game');
  const hud = q<HTMLElement>('hud');
  const kfEl = q<HTMLElement>('kf');
  const lootEl = q<HTMLElement>('loot');
  const overlay = q<HTMLElement>('overlay');
  const pauseBtn = q<HTMLButtonElement>('pause');
  const skillBtn = q<HTMLButtonElement>('skill');
  const muteBtn = q<HTMLButtonElement>('mute');
  const adminHost = q<HTMLElement>('admin');
  const treeHost = q<HTMLElement>('tree');
  const camHost = q<HTMLElement>('cam');
  const ecoHost = q<HTMLElement>('eco');
  const achHost = q<HTMLElement>('ach');
  const cdxHost = q<HTMLElement>('cdx');
  const seaHost = q<HTMLElement>('sea');
  const aucHost = q<HTMLElement>('auc');
  const liveHost = q<HTMLElement>('liveP');
  const socHost = q<HTMLElement>('soc');
  const profHost = q<HTMLElement>('prof');
  const modesHost = q<HTMLElement>('modesP');
  const heroesHost = q<HTMLElement>('heroesP');
  const stickEl = q<HTMLElement>('stick');
  const knobEl = q<HTMLElement>('knob');
  const ghostEl = q<HTMLElement>('ghost');
  const ghostMe = q<HTMLElement>('ghostMe');
  const ghostBot = q<HTMLElement>('ghostBot');
  const ghostLbl = q<HTMLElement>('ghostLbl');

  if (
    !canvas || !hud || !kfEl || !lootEl || !overlay || !pauseBtn || !skillBtn || !muteBtn ||
    !adminHost || !treeHost || !camHost || !ecoHost || !achHost || !cdxHost ||
    !seaHost || !aucHost || !liveHost || !socHost || !profHost || !modesHost ||
    !heroesHost || !stickEl || !knobEl || !ghostEl || !ghostMe || !ghostBot || !ghostLbl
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
  let modesOpen = false;
  let heroesOpen = false;
  let overlayKind: OverlayKind = 'none';
  let guardUntil = 0;
  let lastCommitted: RunState | null = null;
  let joy: Joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0, active: false };
  let passPending: { score: number; heroId: string; seed: number } | null = null;
  let pendingCampaign: { chapter: number; node: number } | null = null;
  let liveRoom: LiveRoom | null = null;
  let lastLootSeen = 0;

  function anyPanel(): boolean {
    return (
      adminOpen || treeOpen || camOpen || ecoOpen || achOpen || cdxOpen ||
      seaOpen || aucOpen || liveOpen || socOpen || profOpen || modesOpen || heroesOpen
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

  const eco = mountEconomy(ecoHost, { onClose: () => { ecoOpen = false; ecoHost.hidden = true; ecoHost.innerHTML = ''; showHub(); } });
  const ach = mountAchievements(achHost, { onClose: () => { achOpen = false; achHost.hidden = true; achHost.innerHTML = ''; showHub(); } });
  const cdx = mountCodex(cdxHost, { onClose: () => { cdxOpen = false; cdxHost.hidden = true; cdxHost.innerHTML = ''; showHub(); } });
  const sea = mountSeasonPanel(seaHost, { onClose: () => { seaOpen = false; seaHost.hidden = true; seaHost.innerHTML = ''; showHub(); } });
  const auc = mountAuction(aucHost, { onClose: () => { aucOpen = false; aucHost.hidden = true; aucHost.innerHTML = ''; showHub(); } });
  const soc = mountSocial(socHost, { onClose: () => { socOpen = false; socHost.hidden = true; socHost.innerHTML = ''; showHub(); } });

  let live: ReturnType<typeof mountLive> | null = null;
  let modesPanel: ReturnType<typeof mountModes> | null = null;
  let heroesPanel: ReturnType<typeof mountHeroes> | null = null;
  let prof: ReturnType<typeof mountProfile> | null = null;

  function heroById(id: string) {
    return HEROES.find((hh) => hh.id === id) ?? null;
  }

  function progress() {
    return repo.campaignGet();
  }

  function artifactFamilies(): string[] {
    const me = repo.state.player.id;
    const out = new Set<string>();
    for (const it of repo.state.items) {
      if (it.ownerId !== me) continue;
      const def = ARTIFACT_BY_ID.get(it.defId);
      if (def) out.add(def.family);
    }
    return Array.from(out);
  }

  function setOverlay(kind: OverlayKind, html = '', guardMs = 0): void {
    overlayKind = kind;
    guardUntil = performance.now() + Math.max(0, guardMs);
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
    return performance.now() >= guardUntil;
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
    lootEl!.innerHTML = '';
    lastLootSeen = 0;
    ghostEl!.style.display = 'none';
  }

  function startRun(
    modeId: string,
    extra?: { bossId?: string; nodeId?: string; chapter?: number; node?: number; seed?: number }
  ): void {
    const owned = new Set(repo.state.prog.nodes ?? []);
    const bonusOps = treeBonusOps(TREE as TreeData, owned);
    const unlocked = Array.from(new Set([...defaultUnlockedCards(), ...(repo.state.prog.cards ?? [])]));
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
      artifactFamilies: artifactFamilies(),
    });
    resetRunVisuals();
    lastCommitted = null;
    paused = false;
    setOverlay('none');
    kfEl!.style.display = 'flex';
    if (liveRoom) ghostEl!.style.display = 'block';
  }

  function closePanel(which: 'tree'|'cam'|'eco'|'ach'|'cdx'|'sea'|'auc'|'live'|'soc'|'prof'|'modes'|'heroes'): void {
    if (which === 'tree') { treeOpen = false; treeHost!.hidden = true; treeHost!.innerHTML = ''; }
    if (which === 'cam') { camOpen = false; camHost!.hidden = true; camHost!.innerHTML = ''; }
    if (which === 'eco') { ecoOpen = false; ecoHost!.hidden = true; ecoHost!.innerHTML = ''; }
    if (which === 'ach') { achOpen = false; achHost!.hidden = true; achHost!.innerHTML = ''; }
    if (which === 'cdx') { cdxOpen = false; cdxHost!.hidden = true; cdxHost!.innerHTML = ''; }
    if (which === 'sea') { seaOpen = false; seaHost!.hidden = true; seaHost!.innerHTML = ''; }
    if (which === 'auc') { aucOpen = false; aucHost!.hidden = true; aucHost!.innerHTML = ''; }
    if (which === 'live') { liveOpen = false; live = null; liveHost!.hidden = true; liveHost!.innerHTML = ''; }
    if (which === 'soc') { socOpen = false; socHost!.hidden = true; socHost!.innerHTML = ''; }
    if (which === 'prof') { profOpen = false; prof = null; profHost!.hidden = true; profHost!.innerHTML = ''; }
    if (which === 'modes') { modesOpen = false; modesPanel = null; modesHost!.hidden = true; modesHost!.innerHTML = ''; }
    if (which === 'heroes') { heroesOpen = false; heroesPanel = null; heroesHost!.hidden = true; heroesHost!.innerHTML = ''; }
  }

  function openTree(): void {
    treeOpen = true;
    setOverlay('none');
    treeHost!.hidden = false;
    const m = mountTree(treeHost!, {
      tree: TREE as TreeData,
      heroArchetype: heroById(heroId)?.archetype ?? '',
      getOwned: () => repo.state.prog.nodes ?? [],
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
      onClose: () => { closePanel('tree'); showHub(); },
    });
    m.open();
  }

  function openCampaign(): void {
    camOpen = true;
    setOverlay('none');
    camHost!.hidden = false;
    const m = mountCampaign(camHost!, {
      data: CAMPAIGN,
      modes: MODES,
      progress: progress(),
      onEnter: (node: CampaignNode, chapter: number, index: number) => {
        closePanel('cam');
        startRun(node.mode ?? 'campaign', { bossId: node.boss, nodeId: node.id, chapter, node: index });
      },
      onSilent: (node: CampaignNode, chapter: number, index: number) => {
        if (node.reward?.bits) repo.credit('bits', node.reward.bits, 'manual');
        if (node.reward?.impulse) repo.credit('impulse', node.reward.impulse, 'manual');
        if (node.reward?.card) repo.unlockCard(node.reward.card);
        if (node.reward?.hero) repo.unlockHero(node.reward.hero);
        const ch = chapterOf(CAMPAIGN, chapter);
        const last = index + 1 >= (ch?.nodes.length ?? 0);
        repo.campaignAdvance(last ? Math.min(12, chapter + 1) : chapter, last ? 0 : index + 1, node.id);
        camOpen && showHub();
      },
      onEnding: (key: string) => {
        repo.campaignSetEnding(key);
        const end = endingOf(CAMPAIGN, key);
        if (end) repo.claimStatus(end.status);
        closePanel('cam');
        showHub();
      },
      onReset: () => {
        repo.campaignReset();
        closePanel('cam');
        showHub();
      },
      onClose: () => { closePanel('cam'); showHub(); },
    });
    m.open();
  }

  function openModes(): void {
    modesOpen = true;
    setOverlay('none');
    modesHost!.hidden = false;
    modesPanel = mountModes(modesHost!, {
      onStart: (modeId) => { closePanel('modes'); liveRoom = null; startRun(modeId); },
      onClose: () => { closePanel('modes'); showHub(); },
    });
    modesPanel.open();
  }

  function openHeroes(): void {
    heroesOpen = true;
    setOverlay('none');
    heroesHost!.hidden = false;
    heroesPanel = mountHeroes(heroesHost!, {
      current: heroId,
      onPick: (id) => { heroId = id; closePanel('heroes'); showHub(); },
      onClose: () => { closePanel('heroes'); showHub(); },
    });
    heroesPanel.open();
  }

  function openEconomy(): void { ecoOpen = true; setOverlay('none'); ecoHost!.hidden = false; eco.open(); }
  function openAchievements(): void { achOpen = true; setOverlay('none'); achHost!.hidden = false; ach.open(); }
  function openCodex(): void { cdxOpen = true; setOverlay('none'); cdxHost!.hidden = false; cdx.open(); }
  function openSeason(): void { seaOpen = true; setOverlay('none'); seaHost!.hidden = false; sea.open(); }
  function openAuction(): void { aucOpen = true; setOverlay('none'); aucHost!.hidden = false; auc.open(); }
  function openSocial(): void { socOpen = true; setOverlay('none'); socHost!.hidden = false; soc.open(); }

  function openLive(): void {
    liveOpen = true;
    setOverlay('none');
    liveHost!.hidden = false;
    live = mountLive(liveHost!, {
      onStart: (room) => {
        closePanel('live');
        liveRoom = room;
        const me = repo.state.player;
        if (mySide(room, me.id) === 'guest') liveStore.join(room.id, me.id, me.nick);
        startRun(room.modeId, { seed: room.seed });
      },
      onClose: () => { closePanel('live'); showHub(); },
    });
    live.open();
  }

  function openProfile(): void {
    profOpen = true;
    setOverlay('none');
    profHost!.hidden = false;
    prof = mountProfile(profHost!, { heroId, onClose: () => { closePanel('prof'); showHub(); } });
    prof.open();
  }

  function openAdmin(): void {
    adminOpen = true;
    paused = true;
    adminHost!.hidden = false;
    setOverlay('none');
    admin.open();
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

  function bindLongPress(): void {
    const chip = overlay!.querySelector<HTMLElement>('[data-admin-hold]');
    if (!chip) return;
    let timer = 0;
    const start = (): void => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => openAdmin(), 700);
    };
    const stop = (): void => window.clearTimeout(timer);
    chip.addEventListener('pointerdown', start);
    chip.addEventListener('pointerup', stop);
    chip.addEventListener('pointercancel', stop);
    chip.addEventListener('pointerleave', stop);
  }

  function showHub(): void {
    if (anyPanel()) return;
    const p = progress();
    const top = highestCleared(CAMPAIGN, p);
    const finished = isCampaignFinished(CAMPAIGN, p);
    const w = repo.wallet();
    const cosCount = cosStore.owned().length;
    const st = repo.state.stats ?? {};
    const achieved = repo.state.achieved ?? [];
    const nodes = repo.state.prog.nodes ?? [];
    const statuses = repo.state.prog.statuses ?? [];
    const codexOpen = (st['kills.total'] ?? 0) > 0;
    const seaCur = seasonCurrency();
    const seaLeft = seasonDaysLeft(loadSeasonState());
    const me = repo.state.player;
    const hero = heroById(heroId);
    const wp = weaponForHero(hero);

    setOverlay(
      'hub',
      `<div class="ovWrap">
        <div class="brand" data-admin-gate>${GAME_TITLE}</div>
        <div class="brandSub">${GAME_TAGLINE}</div>

        <div class="pillRow">
          <span class="chip">${nodeProgressLabel(p)}</span>
          <span class="chip">глав <b>${top}</b>/12</span>
          <span class="chip">импульсы <b>${w.impulse}</b></span>
          <span class="chip">биты <b>${w.bits}</b></span>
        </div>

        <button class="btn primary" id="openCampaign">
          войти в узел
          <span class="sub">${finished ? 'контур пройден' : 'глава ' + p.chapter + ' · узел ' + (p.node + 1)}</span>
        </button>

        <div class="head">разделы</div>
        <div class="nav">
          <button class="tile" id="openModes"><b>▷</b><span>срезы</span><em>${MODES.length} режимов</em></button>
          <button class="tile" id="openHeroes"><b>☗</b><span>носитель</span><em>${hero ? hero.name : '—'}</em></button>
          <button class="tile" id="openTree"><b>◈</b><span>тракт</span><em>${nodes.length} узлов</em></button>
          <button class="tile" id="openEco"><b>⌬</b><span>оборот</span><em>${w.bits} бит</em></button>
          <button class="tile" id="openAch"><b>✦</b><span>заслуги</span><em>${achieved.length} взято</em></button>
          <button class="tile" id="openCdx"><b>▦</b><span>опись</span><em>${codexOpen ? 'открыта' : 'пусто'}</em></button>
          <button class="tile" id="openProf"><b>◐</b><span>профиль</span><em>${cosCount} оформл.</em></button>
          <button class="tile" id="openAuc"><b>⇄</b><span>аукцион</span><em>лоты</em></button>
          <button class="tile" id="openLive"><b>⌁</b><span>канал</span><em>общий seed</em></button>
          <button class="tile" id="openSea"><b>◷</b><span>сезон</span><em>${seaCur} ${seasonCurrencyName()}</em></button>
          <button class="tile" id="openSoc"><b>✉</b><span>связи</span><em>почта · клан</em></button>
        </div>

        <div class="head">оружие носителя</div>
        <div class="wStrip">
          <span class="wSlot"><span class="ic">${wp.anim.kind === 'beam' ? '│' : wp.anim.kind === 'arc' ? '⌐' : wp.anim.kind === 'orbit' ? '◎' : wp.anim.kind === 'chain' ? '⌇' : wp.anim.kind === 'thrust' ? '↗' : '⁘'}</span>
            ${wp.name}</span>
          <span class="wSlot">усилитель <b>${ampOf(state ? state.amps : {}, wp.id).simple}/${AMP_TPL.simple.levels}</b></span>
          <span class="wSlot">резонанс <b>${artifactFamilies().some((f) => wp.resonanceTags.includes(f)) ? 'да' : 'нет'}</b></span>
        </div>

        <div class="head">итоги</div>
        <div class="pillRow">
          <span class="chip">статусов <b>${statuses.length}</b></span>
          <span class="chip" data-admin-hold>${me.nick} · ${me.code}</span>
          <span class="chip">${seasonName()} · ${seaLeft} дн.</span>
        </div>

        ${errors.length ? `<div class="notice">контент: ${errors.length} замечаний — 5 тапов по названию или удержание чипа с кодом.</div>` : ''}
      </div>`,
      160
    );

    bindAdminGate();
    bindLongPress();

    const on = (sel: string, fn: () => void): void => {
      overlay!.querySelector<HTMLButtonElement>(sel)?.addEventListener('click', () => {
        if (!guardOk()) return;
        fn();
      });
    };

    on('#openCampaign', openCampaign);
    on('#openModes', openModes);
    on('#openHeroes', openHeroes);
    on('#openTree', openTree);
    on('#openEco', openEconomy);
    on('#openAch', openAchievements);
    on('#openCdx', openCodex);
    on('#openProf', openProfile);
    on('#openAuc', openAuction);
    on('#openLive', openLive);
    on('#openSea', openSeason);
    on('#openSoc', openSocial);
  }

  function showPause(): void {
    if (!state) return;
    const mode = MODE_BY_ID.get(state.modeId);
    const left = Math.max(0, Math.round((mode?.durationSec ?? 180) - state.t));
    setOverlay(
      'pause',
      `<div class="sheetWrap"><div class="sheet">
        <div class="sheetT">пауза</div>
        <div class="sheetSub">слой ${state.level} · биты ${state.bits} · до выхода ${left} с</div>
        <div class="divider"></div>
        <button class="btn primary" id="resume">продолжить</button>
        <button class="btn ghost" id="muteRow">${isMuted() ? 'звук: выключен' : 'звук: включён'}</button>
        <button class="btn bad" id="leave">выйти в хаб</button>
      </div></div>`,
      0
    );

    overlay!.querySelector<HTMLButtonElement>('#resume')?.addEventListener('click', () => {
      paused = false;
      setOverlay('none');
    });
    overlay!.querySelector<HTMLButtonElement>('#muteRow')?.addEventListener('click', () => {
      toggleMuted();
      updateMuteLabel();
      showPause();
    });
    overlay!.querySelector<HTMLButtonElement>('#leave')?.addEventListener('click', () => {
      state = null;
      paused = false;
      liveRoom = null;
      ghostEl!.style.display = 'none';
      showHub();
    });
  }

  function showDraft(s: RunState): void {
    if (!s.offers || s.offers.length === 0) {
      setOverlay('none');
      return;
    }

    const cards = s.offers
      .map((c, i) => {
        const effect = cardEffectLine(c);
        const kind = cardKind(c);
        const wcard = c.weaponId ? WEAPON_BY_ID.get(c.weaponId) : null;
        return `<button class="pickCard ${c.rarity}" data-i="${i}">
          <div class="pcTop"><div class="n">${c.name}</div><div class="pcRar">${c.rarity}</div></div>
          <div class="d">${c.desc}</div>
          <div class="pcEff">${effect}</div>
          ${wcard ? `<div class="pcTag">второе оружие: ${wcard.name}</div>` : ''}
          <div class="pcTag">${kind} · ${c.tags.slice(0, 3).join(' · ') || 'без тегов'}</div>
        </button>`;
      })
      .join('');

    setOverlay(
      'draft',
      `<div class="sheetWrap"><div class="sheet">
        <div class="sheetT">выбери запись</div>
        <div class="sheetSub">слой ${s.level} · рероллов ${s.rerollsLeft}</div>
        <div class="divider"></div>
        ${cards}
        <button class="btn ghost" id="reroll" ${s.rerollsLeft > 0 ? '' : 'disabled'}>${
        s.rerollsLeft > 0 ? 'сменить предложение' : 'рероллов нет'
      }</button>
      </div></div>`,
      0
    );

    overlay!.querySelectorAll<HTMLButtonElement>('[data-i]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pickCard(s, Number(btn.dataset.i ?? '0'));
        setOverlay('none');
      });
    });

    const rb = overlay!.querySelector<HTMLButtonElement>('#reroll');
    rb?.addEventListener('click', () => {
      if (s.rerollsLeft <= 0) return;
      const ok = rerollOffers(s);
      if (!ok || !s.offers || s.offers.length === 0) {
        setOverlay('none');
        return;
      }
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
    const verdict = win ? (win === 'draw' ? 'ровно' : win === side ? 'победа' : 'поражение') : 'без итога';
    return `<div class="sheetSub">канал: ты ${myScore} · соперник ${oppScore || bot} · ${verdict}</div>`;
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
          liveStore.pushHistory(updated, myScore, botTarget(updated), myScore >= botTarget(updated));
        }
      }
      commitRun(r, { mode: s.modeId, seed: s.seed }, pendingCampaign ?? undefined);
    }

    if (mode?.net === 'pass' && win) {
      if (!passPending) {
        passPending = { score: r.score, heroId: s.heroId, seed: s.seed };
        setOverlay(
          'result',
          `<div class="sheetWrap"><div class="sheet">
            <div class="sheetT">первый заход</div>
            <div class="scoreBig">${r.score}</div>
            <div class="sheetSub">передай телефон второму</div>
            <button class="btn primary" id="passNext">второй заход</button>
            <button class="btn ghost" id="hubNow">в хаб</button>
          </div></div>`,
          0
        );
        overlay!.querySelector<HTMLButtonElement>('#passNext')?.addEventListener('click', () => {
          const first = passPending;
          passPending = null;
          state = createRun(first?.seed ?? 1, s.modeId, { heroId: s.heroId });
          resetRunVisuals();
          lastCommitted = null;
          setOverlay('none');
          kfEl!.style.display = 'flex';
        });
        overlay!.querySelector<HTMLButtonElement>('#hubNow')?.addEventListener('click', () => {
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
        `<div class="sheetWrap"><div class="sheet">
          <div class="sheetT">итог двоих</div>
          <div class="scoreBig">${best}</div>
          <div class="sheetSub">первый ${firstScore} · второй ${r.score}</div>
          <button class="btn primary" id="again">ещё срез</button>
          <button class="btn ghost" id="hubNow">в хаб</button>
        </div></div>`,
        0
      );
      overlay!.querySelector<HTMLButtonElement>('#again')?.addEventListener('click', () => {
        state = createRun(Math.floor(Math.random() * 1e9), s.modeId, { heroId: s.heroId });
        resetRunVisuals();
        lastCommitted = null;
        setOverlay('none');
        kfEl!.style.display = 'flex';
      });
      overlay!.querySelector<HTMLButtonElement>('#hubNow')?.addEventListener('click', () => {
        state = null;
        showHub();
      });
      return;
    }

    const w = repo.wallet();
    setOverlay(
      'result',
      `<div class="sheetWrap"><div class="sheet">
        <div class="sheetT">${win ? 'срез вынесен' : 'сессия прервана'}</div>
        <div class="scoreBig">${r.score}</div>
        <div class="pillRow">
          <span class="chip">биты <b>${r.bits}</b></span>
          <span class="chip">убито <b>${r.kills}</b></span>
          <span class="chip">слой <b>${r.level}</b></span>
        </div>
        <div class="sheetSub">${win ? 'вынесенное сохранилось' : 'невынесенное утрачено'}${
        r.mutator ? ' · мутатор ' + r.mutator : ''
      }</div>
        ${liveSummaryHtml()}
        <div class="sheetSub">в описи ${w.bits} бит · ${w.impulse} импульсов</div>
        <button class="btn primary" id="again">ещё срез</button>
        <button class="btn ghost" id="hubNow">в хаб</button>
      </div></div>`,
      0
    );
    overlay!.querySelector<HTMLButtonElement>('#again')?.addEventListener('click', () => {
      const seed = liveRoom ? liveRoom.seed : Math.floor(Math.random() * 1e9);
      state = createRun(seed, s.modeId, {
        heroId: s.heroId,
        lastRun: s.taken,
        bonusOps: s.treeOps,
        unlockedCards: s.unlocked,
        artifactFamilies: artifactFamilies(),
      });
      resetRunVisuals();
      lastCommitted = null;
      setOverlay('none');
      kfEl!.style.display = 'flex';
      if (liveRoom) ghostEl!.style.display = 'block';
    });
    overlay!.querySelector<HTMLButtonElement>('#hubNow')?.addEventListener('click', () => {
      state = null;
      liveRoom = null;
      ghostEl!.style.display = 'none';
      showHub();
    });
  }

  pauseBtn.addEventListener('click', () => {
    if (anyPanel()) return;
    if (!state) return;
    paused = true;
    showPause();
  });

  skillBtn.addEventListener('click', () => {
    if (anyPanel()) return;
    if (!state || paused || state.offers) return;
    if (state.status !== 'running') return;
    wantActive = true;
  });

  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    if (anyPanel()) return;
    if (!state || paused || state.offers) return;
    if (state.status !== 'running') return;
    if (joy.active) return;
    joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, active: true };
    stickEl!.style.display = 'block';
    stickEl!.style.left = `${e.clientX}px`;
    stickEl!.style.top = `${e.clientY}px`;
    knobEl!.style.transform = 'translate(0px, 0px)';
    try { canvas!.setPointerCapture(e.pointerId); } catch { /* ignore */ }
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
    while (kfEl!.children.length > KF_MAX) kfEl!.removeChild(kfEl!.lastChild as Node);
    window.setTimeout(() => row.classList.add('out'), KF_LIFE_MS - 800);
    window.setTimeout(() => { if (row.parentNode) row.parentNode.removeChild(row); }, KF_LIFE_MS);
  }

  function pushLoot(l: LootDrop): void {
    const row = document.createElement('div');
    row.className = 'lootRow';
    row.textContent = l.text;
    lootEl!.prepend(row);
    while (lootEl!.children.length > 3) lootEl!.removeChild(lootEl!.lastChild as Node);
    window.setTimeout(() => { if (row.parentNode) row.parentNode.removeChild(row); }, 3200);
  }

  function drainEvents(s: RunState): void {
    if (s.events.length === 0 && s.loot.length === 0) return;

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

    if (s.loot.length > lastLootSeen) {
      for (let i = lastLootSeen; i < s.loot.length; i++) {
        const l = s.loot[i];
        if (l) pushLoot(l);
      }
      lastLootSeen = s.loot.length;
      play('levelup');
    }
  }

  function updateGhost(s: RunState): void {
    if (!liveRoom) { ghostEl!.style.display = 'none'; return; }
    const mode = MODE_BY_ID.get(s.modeId);
    const dur = mode?.durationSec ?? 180;
    const bot = botScoreAt(liveRoom, s.t, dur);
    const target = Math.max(botTarget(liveRoom), 1);
    ghostEl!.style.display = 'block';
    ghostMe!.style.width = `${Math.min(100, (s.score / target) * 100).toFixed(1)}%`;
    ghostBot!.style.left = `${Math.min(100, (bot / target) * 100).toFixed(1)}%`;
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
    if (plate) drawNameplate(ctx!, plate, s.player.x, s.player.y, repo.state.player.nick, now, cam.scale);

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
    const xpPct = Math.max(0, Math.min(100, Math.round((s.xp / Math.max(1, s.xpNeed)) * 100)));
    const bossTag = s.bossId ? '<span class="chip warn">надзиратель</span>' : '';
    const liveTag = liveRoom ? '<span class="chip season">канал</span>' : '';
    const combo = visual.combo;
    const comboTag = combo >= 5 ? `<span class="chip combo">×${combo}</span>` : '';

    const hero = heroById(s.heroId);
    const w1 = weaponForHero(hero);
    const w2 = s.weapon2Id ? WEAPON_BY_ID.get(s.weapon2Id) : null;
    const a1 = ampOf(s.amps, w1.id);

    hud!.innerHTML = `
      <div class="hudRow">
        <span class="chip">слой <b>${s.level}</b></span>
        <span class="chip">биты <b>${s.bits}</b></span>
        <span class="chip">${left} с</span>
        ${bossTag}
        ${liveTag}
        ${comboTag}
      </div>
      <div class="hp ${hpPct < 35 ? 'low' : ''}"><i style="width:${hpPct}%"></i></div>
      <div class="xpWrap"><i style="width:${xpPct}%"></i></div>
      <div class="wStrip">
        <span class="wSlot"><span class="ic">${w1.icon}</span>${w1.name} <b>${a1.simple}</b></span>
        ${w2 ? `<span class="wSlot"><span class="ic">${w2.icon}</span>${w2.name}</span>` : ''}
        ${s.resNote ? `<span class="wSlot">${s.resNote}</span>` : ''}
      </div>`;

    const act = ACTIVE_BY_ID.get(s.activeId);
    if (act) {
      const ready = s.activeCd <= 0;
      skillEl.disabled = !ready;
      skillEl.textContent = ready ? act.name.slice(0, 6) : `${Math.ceil(s.activeCd)}`;
    } else {
      skillEl.disabled = true;
      skillEl.textContent = '—';
    }
  }

  let last = performance.now();
  function frame(now: number): void {
    const dt = Math.min(33, now - last);
    last = now;

    if (!anyPanel() && state && !paused && !state.offers && state.status === 'running') {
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
