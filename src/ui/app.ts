import {
  createRun, stepRun, pickCard, rerollOffers, runResult, runDuration, runWinAt,
  tryActive, type Input, type RunState, type DamageBreak,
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
import { cardEffectLine, cardKind } from '../sim/cardText';
import { equippedDef, type Equipped } from '../sim/cosmetics';
import { WEAPON_BY_ID, weaponForHero, weaponGlyph } from '../sim/weapons';
import { ampOf } from '../sim/amps';
import { effectFor } from '../sim/weaponEffects';
import { allSynergies } from '../sim/synergy';
import {
  seasonCurrency, seasonCurrencyName, seasonDaysLeft, seasonName, loadSeasonState,
} from '../sim/seasonRuntime';
import { botScoreAt, botTarget, mySide, type LiveRoom } from '../sim/live';
import { LiveStore } from '../store/liveStore';
import { treeBonusOps, type TreeData } from '../sim/tree';
import {
  chapterOf, endingOf, highestCleared, isCampaignFinished,
  modeUnlocked, nodeProgressLabel,
} from '../sim/campaign';
import { commitRun } from '../store/progress';
import { getRepo } from '../store/index';
import { CosmeticStore } from '../store/cosmeticStore';
import { GAME_TAGLINE, GAME_TITLE } from '../version';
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
import { track } from '../sim/analytics';
import type { CombatEvent } from '../sim/events';
import type { CampaignNode } from '../sim/types';

interface Joy { id: number; ox: number; oy: number; x: number; y: number; active: boolean }
type OverlayKind = 'hub' | 'draft' | 'result' | 'pause' | 'none';

const STICK_RADIUS = 44;
const KF_LIFE_MS = 4200;
const KF_MAX = 4;

const FAMILY_LABEL: Record<string, string> = {
  malware: 'вирус', garbage: 'мусор', daemons: 'демон', threads: 'поток',
  bots: 'бот', firewall: 'фаервол', glitch: 'глюк', cryptid: 'архив', admin: 'админ',
};

const SYN_NAME: Record<string, string> = (() => {
  const out: Record<string, string> = {};
  for (const s of allSynergies()) out[s.id] = s.name;
  return out;
})();

function injectStyle(): void {
  if (document.getElementById('appExt')) return;
  const st = document.createElement('style');
  st.id = 'appExt';
  st.textContent = `
  .kf{position:absolute;right:12px;top:calc(112px + env(safe-area-inset-top));width:164px;
    z-index:5;pointer-events:none;display:flex;flex-direction:column;gap:4px;align-items:flex-end}
  .kfRow{display:inline-flex;align-items:baseline;gap:6px;font-size:10px;padding:4px 9px;
    border-radius:9px;background:rgba(12,17,25,.82);border:1px solid var(--line-soft);
    color:var(--txt);max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .kfRow .fam{color:var(--txt-mute);font-size:9px}
  .kfRow.boss{border-color:rgba(255,198,92,.6);color:var(--warn)}
  .kfRow.out{opacity:0;transition:opacity .35s ease}
  .ghost{position:absolute;left:16px;right:16px;z-index:5;
    top:calc(150px + env(safe-area-inset-top));pointer-events:none}
  .ghostTrack{position:relative;height:6px;border-radius:4px;background:rgba(30,42,58,.9);
    border:1px solid var(--line-soft);overflow:hidden}
  .ghostTrack i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#25B96E,#46F090)}
  .ghostTrack b{position:absolute;top:-2px;width:3px;height:10px;background:var(--warn);border-radius:2px}
  .ghostLbl{margin-top:4px;font-size:10px;color:var(--txt-mute)}
  .wStrip{display:flex;gap:5px;align-items:center;flex-wrap:wrap;margin-top:2px}
  .wSlot{display:inline-flex;align-items:center;gap:5px;font-size:10px;padding:3px 8px;
    border-radius:8px;background:rgba(12,17,25,.8);border:1px solid var(--line-soft);color:var(--txt-mute)}
  .wSlot b{color:var(--ok);font-weight:600}
  .wSlot.eff{border-color:rgba(108,140,255,.4);color:var(--combo)}
  .wSlot.syn{border-color:rgba(70,240,144,.45);color:#CFFFE0}
  .wSlot .ic{font-size:12px;line-height:1}
  .loot{position:absolute;left:14px;right:14px;z-index:5;bottom:calc(104px + env(safe-area-inset-bottom));
    display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:none}
  .lootRow{font-size:11px;padding:7px 12px;border-radius:12px;
    background:rgba(12,17,25,.92);border:1px solid rgba(70,240,144,.4);color:var(--ok)}
  .pcTop{display:flex;gap:8px;align-items:baseline;justify-content:space-between}
  .pcTop .n{font-size:14px}
  .pcRar{font-size:8px;letter-spacing:.14em;text-transform:uppercase;color:var(--txt-mute)}
  .pcEff{font-size:11px;color:var(--ok);line-height:1.5;background:rgba(70,240,144,.07);
    border:1px solid rgba(70,240,144,.22);border-radius:10px;padding:7px 10px;margin-top:2px}
  .pcSyn{font-size:10px;color:var(--combo);line-height:1.4;margin-top:3px}
  .pcTag{font-size:9px;letter-spacing:.06em;color:var(--txt-mute);margin-top:2px}
  .brk{display:grid;gap:4px;margin-top:2px}
  .brkRow{display:flex;align-items:baseline;gap:8px;font-size:11px;
    padding:6px 10px;border-radius:10px;background:rgba(12,17,25,.6);
    border:1px solid var(--line-soft)}
  .brkRow .k{flex:1;color:var(--txt-mute)}
  .brkRow .v{color:var(--txt)}
  .brkRow.top{border-color:rgba(70,240,144,.4)}
  .brkRow.top .v{color:var(--ok)}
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
      <button class="round" id="pause" aria-label="пауза">II</button>
      <button class="round" id="exit" aria-label="выход">выход</button>
      <button class="round" id="skill" disabled>—</button>
      <div class="overlay" id="overlay"></div>
      <div id="tree" style="position:absolute;inset:0;z-index:16" hidden></div>
      <div id="cam" style="position:absolute;inset:0;z-index:17" hidden></div>
      <div id="eco" style="position:absolute;inset:0;z-index:18" hidden></div>
      <div id="ach" style="position:absolute;inset:0;z-index:18" hidden></div>
      <div id="cdx" style="position:absolute;inset:0;z-index:18" hidden></div>
      <div id="sea" style="position:absolute;inset:0;z-index:18" hidden></div>
      <div id="auc" style="position:absolute;inset:0;z-index:19" hidden></div>
      <div id="liveP" style="position:absolute;inset:0;z-index:19" hidden></div>
      <div id="soc" style="position:absolute;inset:0;z-index:19" hidden></div>
      <div id="prof" style="position:absolute;inset:0;z-index:19" hidden></div>
      <div id="modesP" style="position:absolute;inset:0;z-index:19" hidden></div>
      <div id="heroesP" style="position:absolute;inset:0;z-index:19" hidden></div>
      <div id="admin" style="position:absolute;inset:0;z-index:20;overflow-y:auto" hidden></div>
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
  const exitBtn = q<HTMLButtonElement>('exit');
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
    !exitBtn || !adminHost || !treeHost || !camHost || !ecoHost || !achHost || !cdxHost ||
    !seaHost || !aucHost || !liveHost || !socHost || !profHost || !modesHost || !heroesHost ||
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

  function syncControls(): void {
    const playing = !!state && !anyPanel() && overlayKind === 'none' && !paused;
    pauseBtn!.style.display = playing ? 'grid' : 'none';
    muteBtn!.style.display = playing ? 'grid' : 'none';
    skillEl.style.display = playing ? 'grid' : 'none';
    exitBtn!.style.display = playing ? 'grid' : 'none';
    if (!playing) {
      stickEl!.style.display = 'none';
      joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0, active: false };
    }
  }

  function setOverlay(kind: OverlayKind, html = '', guardMs = 0): void {
    overlayKind = kind;
    guardUntil = performance.now() + Math.max(0, guardMs);

    if (kind === 'none') {
      overlay!.classList.add('hidden');
      overlay!.innerHTML = '';
      stickEl!.style.display = 'none';
      kfEl!.style.display = state && !anyPanel() ? 'flex' : 'none';
    } else {
      overlay!.classList.remove('hidden');
      overlay!.innerHTML = html;
      stickEl!.style.display = 'none';
      kfEl!.style.display = 'none';
      overlay!.scrollTop = 0;
    }
    syncControls();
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

  const eco = mountEconomy(ecoHost, { onClose: () => { closePanel('eco'); showHub(); } });
  const ach = mountAchievements(achHost, { onClose: () => { closePanel('ach'); showHub(); } });
  const cdx = mountCodex(cdxHost, { onClose: () => { closePanel('cdx'); showHub(); } });
  const sea = mountSeasonPanel(seaHost, { onClose: () => { closePanel('sea'); showHub(); } });
  const auc = mountAuction(aucHost, { onClose: () => { closePanel('auc'); showHub(); } });
  const soc = mountSocial(socHost, { onClose: () => { closePanel('soc'); showHub(); } });

  let live: ReturnType<typeof mountLive> | null = null;
  let modesPanel: ReturnType<typeof mountModes> | null = null;
  let heroesPanel: ReturnType<typeof mountHeroes> | null = null;
  let prof: ReturnType<typeof mountProfile> | null = null;
  let treeMount: ReturnType<typeof mountTree> | null = null;
  let camMount: ReturnType<typeof mountCampaign> | null = null;

  function heroById(id: string) {
    return HEROES.find((hh) => hh.id === id) ?? null;
  }

  function progress() {
    return repo.campaignGet();
  }

  function artifactFamilies(): string[] {
    const me = repo.state.player.id;
    const map: Record<string, string> = {
      art_warden_veil: 'firewall', art_rust_water: 'garbage', art_first_word: 'cryptid',
    };
    const out = new Set<string>();
    for (const it of repo.state.items) {
      if (it.ownerId !== me) continue;
      const fam = map[it.defId];
      if (fam) out.add(fam);
    }
    return Array.from(out);
  }

  function closePanel(
    which: 'tree' | 'cam' | 'eco' | 'ach' | 'cdx' | 'sea' | 'auc' | 'live' |
      'soc' | 'prof' | 'modes' | 'heroes'
  ): void {
    if (which === 'tree') { treeOpen = false; treeMount = null; treeHost!.hidden = true; treeHost!.innerHTML = ''; }
    if (which === 'cam') { camOpen = false; camMount = null; camHost!.hidden = true; camHost!.innerHTML = ''; }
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
    track('run_start', 0, modeId);
    syncControls();
  }

  function leaveToHub(): void {
    state = null;
    paused = false;
    liveRoom = null;
    passPending = null;
    ghostEl!.style.display = 'none';
    setOverlay('none');
    showHub();
  }

  function openPanel(kind: 'tree' | 'cam' | 'eco' | 'ach' | 'cdx' | 'sea' | 'auc' | 'live' | 'soc' | 'prof' | 'modes' | 'heroes'): void {
    if (kind === 'tree') treeOpen = true;
    if (kind === 'cam') camOpen = true;
    if (kind === 'eco') ecoOpen = true;
    if (kind === 'ach') achOpen = true;
    if (kind === 'cdx') cdxOpen = true;
    if (kind === 'sea') seaOpen = true;
    if (kind === 'auc') aucOpen = true;
    if (kind === 'live') liveOpen = true;
    if (kind === 'soc') socOpen = true;
    if (kind === 'prof') profOpen = true;
    if (kind === 'modes') modesOpen = true;
    if (kind === 'heroes') heroesOpen = true;
    setOverlay('none');
    syncControls();
  }

  function openTree(): void {
    openPanel('tree');
    treeHost!.hidden = false;
    treeMount = mountTree(treeHost!, {
      tree: TREE as TreeData,
      heroArchetype: heroById(heroId)?.archetype ?? '',
      getOwned: () => repo.state.prog.nodes ?? [],
      getBoughtAt: () => repo.state.prog.nodeAt ?? {},
      getImpulses: () => repo.wallet().impulse,
      onBuy: (node) => {
        try {
          repo.buyNode(node.id, node.cost);
        } catch (e) {
          return { ok: false, error: e instanceof Error ? e.message : 'не хватает импульсов' };
        }
        if (node.cardId) repo.unlockCard(node.cardId);
        if (node.heroId) repo.unlockHero(node.heroId);
        track('tree_buy', node.cost, node.id);
        return { ok: true };
      },
      onRespec: (node, refund) => {
        try {
          if (!repo.refundNode(node.id, refund)) return { ok: false, error: 'зависимые узлы' };
        } catch (e) {
          return { ok: false, error: e instanceof Error ? e.message : 'не вышло' };
        }
        return { ok: true };
      },
      onClose: () => { closePanel('tree'); showHub(); },
    });
    treeMount.open();
  }

  function openCampaign(): void {
    openPanel('cam');
    camHost!.hidden = false;
    camMount = mountCampaign(camHost!, {
      data: CAMPAIGN,
      modes: MODES,
      progress: progress(),
      onEnter: (node: CampaignNode, chapter: number, index: number) => {
        closePanel('cam');
        startRun(node.mode ?? 'campaign', {
          bossId: node.boss, nodeId: node.id, chapter, node: index,
        });
      },
      onSilent: (node: CampaignNode, chapter: number, index: number) => {
        if (node.reward?.bits) repo.credit('bits', node.reward.bits, 'manual');
        if (node.reward?.impulse) repo.credit('impulse', node.reward.impulse, 'manual');
        if (node.reward?.card) repo.unlockCard(node.reward.card);
        if (node.reward?.hero) repo.unlockHero(node.reward.hero);
        const ch = chapterOf(CAMPAIGN, chapter);
        const last = index + 1 >= (ch?.nodes.length ?? 0);
        repo.campaignAdvance(last ? Math.min(12, chapter + 1) : chapter, last ? 0 : index + 1, node.id);
        camMount?.open();
      },
      onEnding: (key: string) => {
        repo.campaignSetEnding(key);
        const end = endingOf(CAMPAIGN, key);
        if (end) repo.claimStatus(end.status);
        camMount?.open();
      },
      onReset: () => { repo.campaignReset(); camMount?.open(); },
      onClose: () => { closePanel('cam'); showHub(); },
    });
    camMount.open();
  }

  function openModes(): void {
    openPanel('modes');
    modesHost!.hidden = false;
    modesPanel = mountModes(modesHost!, {
      onStart: (modeId) => { closePanel('modes'); liveRoom = null; startRun(modeId); },
      onClose: () => { closePanel('modes'); showHub(); },
    });
    modesPanel.open();
  }

  function openHeroes(): void {
    openPanel('heroes');
    heroesHost!.hidden = false;
    heroesPanel = mountHeroes(heroesHost!, {
      current: heroId,
      onPick: (id) => { heroId = id; closePanel('heroes'); showHub(); },
      onClose: () => { closePanel('heroes'); showHub(); },
    });
    heroesPanel.open();
  }

  function openEconomy(): void { openPanel('eco'); ecoHost!.hidden = false; eco.open(); }
  function openAchievements(): void { openPanel('ach'); achHost!.hidden = false; ach.open(); }
  function openCodex(): void { openPanel('cdx'); cdxHost!.hidden = false; cdx.open(); }
  function openSeason(): void { openPanel('sea'); seaHost!.hidden = false; sea.open(); }
  function openAuction(): void { openPanel('auc'); aucHost!.hidden = false; auc.open(); }
  function openSocial(): void { openPanel('soc'); socHost!.hidden = false; soc.open(); }

  function openLive(): void {
    openPanel('live');
    liveHost!.hidden = false;
    live = mountLive(liveHost!, {
      onStart: (room) => {
        closePanel('live');
        liveRoom = room;
        const me = repo.state.player;
        if (mySide(room, me.id) === 'guest') liveStore.join(room.id, me.id, me.nick);
        track('live_start', 0, room.modeId);
        startRun(room.modeId, { seed: room.seed });
      },
      onClose: () => { closePanel('live'); showHub(); },
    });
    live.open();
  }

  function openProfile(): void {
    openPanel('prof');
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
    track('admin_open');
    syncControls();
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
    const eff = effectFor(wp);

    setOverlay(
      'hub',
      `<div class="ovWrap">
        <div class="brand" data-act="admin-gate">${GAME_TITLE}</div>
        <div class="brandSub">${GAME_TAGLINE}</div>

        <div class="pillRow">
          <span class="chip">${nodeProgressLabel(p)}</span>
          <span class="chip">глав <b>${top}</b>/12</span>
          <span class="chip">импульсы <b>${w.impulse}</b></span>
          <span class="chip">биты <b>${w.bits}</b></span>
        </div>

        <button class="btn primary" data-act="campaign">
          войти в узел
          <span class="sub">${finished ? 'контур пройден' : 'глава ' + p.chapter + ' · узел ' + (p.node + 1)}</span>
        </button>

        <div class="head">разделы</div>
        <div class="nav">
          <button class="tile" data-act="modes"><b>▷</b><span>срезы</span><em>${MODES.length}</em></button>
          <button class="tile" data-act="heroes"><b>☗</b><span>носитель</span><em>${hero ? hero.name : '—'}</em></button>
          <button class="tile" data-act="tree"><b>◈</b><span>тракт</span><em>${nodes.length}</em></button>
          <button class="tile" data-act="eco"><b>⌬</b><span>оборот</span><em>${w.bits}</em></button>
          <button class="tile" data-act="ach"><b>✦</b><span>заслуги</span><em>${achieved.length}</em></button>
          <button class="tile" data-act="cdx"><b>▦</b><span>опись</span><em>${codexOpen ? 'есть' : '—'}</em></button>
          <button class="tile" data-act="prof"><b>◐</b><span>профиль</span><em>${cosCount}</em></button>
          <button class="tile" data-act="auc"><b>⇄</b><span>аукцион</span><em>лоты</em></button>
          <button class="tile" data-act="live"><b>⌁</b><span>канал</span><em>seed</em></button>
          <button class="tile" data-act="sea"><b>◷</b><span>сезон</span><em>${seaCur}</em></button>
          <button class="tile" data-act="soc"><b>✉</b><span>связи</span><em>почта</em></button>
        </div>

        <div class="head">носитель и оружие</div>
        <button class="modeCard" data-act="heroes">
          <div class="g">
            <div class="n">${hero ? hero.name : 'не выбран'} · ${weaponGlyph(wp)} ${wp.name}</div>
            <div class="d">${eff.label}: ${eff.note}</div>
          </div>
          <div class="n" style="color:var(--txt-mute);font-size:12px">›</div>
        </button>

        <div class="head">сезон</div>
        <button class="modeCard" data-act="sea">
          <div class="g">
            <div class="n">${seasonName()}</div>
            <div class="d">${seasonCurrencyName()} ${seaCur} · осталось ${seaLeft} дн.</div>
          </div>
          <div class="n" style="color:var(--txt-mute);font-size:12px">›</div>
        </button>

        <div class="head">итоги</div>
        <div class="pillRow">
          <span class="chip">статусов <b>${statuses.length}</b></span>
          <span class="chip" data-act="admin-hold">${me.nick} · ${me.code}</span>
        </div>

        ${errors.length ? `<div class="notice">контент: ${errors.length} замечаний — 5 тапов по названию или удержание чипа.</div>` : ''}
      </div>`,
      160
    );
  }

  function showPause(): void {
    if (!state) return;
    const left = Math.max(0, Math.round(runDuration(state) - state.t));
    paused = true;
    setOverlay(
      'pause',
      `<div class="sheetWrap"><div class="sheet">
        <div class="sheetT">пауза</div>
        <div class="sheetSub">слой ${state.level} · биты ${state.bits} · до выхода ${left} с</div>
        <div class="divider"></div>
        <button class="btn primary" data-act="resume">продолжить</button>
        <button class="btn ghost" data-act="mute-row">${isMuted() ? 'звук: выключен' : 'звук: включён'}</button>
        <button class="btn bad" data-act="leave">выйти в хаб</button>
        <div class="sheetSub">выход обрывает срез. вынесенное в опись остаётся.</div>
      </div></div>`,
      0
    );
  }

  function showDraft(s: RunState): void {
    if (!s.offers || s.offers.length === 0) {
      setOverlay('none');
      return;
    }

    const cards = s.offers
      .map((c, i) => {
        const wcard = c.weaponId ? WEAPON_BY_ID.get(c.weaponId) : null;
        const syn = c.tags.includes('element.fire')
          ? 'с огнём и площадью поджигает соседей'
          : c.tags.includes('element.ice')
            ? 'с подвижностью оставляет холодный след'
            : c.tags.includes('element.volt')
              ? 'с частотой перескакивает по целям'
              : '';
        return `<button class="pickCard ${c.rarity}" data-act="pick" data-i="${i}">
          <div class="pcTop"><div class="n">${c.name}</div><div class="pcRar">${c.rarity}</div></div>
          <div class="d">${c.desc}</div>
          <div class="pcEff">${cardEffectLine(c)}</div>
          ${syn ? `<div class="pcSyn">связка: ${syn}</div>` : ''}
          ${wcard ? `<div class="pcTag">второе оружие: ${wcard.name}</div>` : ''}
          <div class="pcTag">${cardKind(c)} · ${c.tags.slice(0, 3).join(' · ') || 'без тегов'}</div>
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
        <div class="divider"></div>
        <button class="btn ghost" data-act="reroll" ${s.rerollsLeft > 0 ? '' : 'disabled'}>${
        s.rerollsLeft > 0 ? 'сменить предложение' : 'рероллов нет'
      }</button>
      </div></div>`,
      0
    );
  }

  function dmgRows(d: DamageBreak | undefined): string {
    if (!d) return '';
    const rows: [string, number][] = [
      ['прямой урон', Math.round(d.direct)],
      ['огонь и поджоги', Math.round(d.burn)],
      ['цепь', Math.round(d.chain)],
    ];
    const top = Math.max(...rows.map((r) => r[1]), 1);
    return `<div class="brk">${rows
      .map(
        ([k, v]) =>
          `<div class="brkRow ${v >= top && v > 0 ? 'top' : ''}"><span class="k">${k}</span><span class="v">${v}</span></div>`
      )
      .join('')}
      <div class="brkRow"><span class="k">разрывов</span><span class="v">${d.crits}</span></div>
      <div class="brkRow"><span class="k">подожжено полем</span><span class="v">${d.fieldBurns}</span></div>
    </div>`;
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

    if (mode?.net === 'pass' && win && !passPending) {
      passPending = { score: r.score, heroId: s.heroId, seed: s.seed };
      setOverlay(
        'result',
        `<div class="sheetWrap"><div class="sheet">
          <div class="sheetT">первый заход</div>
          <div class="scoreBig">${r.score}</div>
          <div class="sheetSub">передай телефон второму</div>
          <button class="btn primary" data-act="pass-next">второй заход</button>
          <button class="btn bad" data-act="leave">в хаб</button>
        </div></div>`,
        0
      );
      return;
    }

    if (mode?.net === 'pass' && passPending) {
      const first = passPending.score;
      const best = Math.max(first, r.score);
      passPending = null;
      setOverlay(
        'result',
        `<div class="sheetWrap"><div class="sheet">
          <div class="sheetT">итог двоих</div>
          <div class="scoreBig">${best}</div>
          <div class="sheetSub">первый ${first} · второй ${r.score}</div>
          <button class="btn primary" data-act="again">ещё срез</button>
          <button class="btn bad" data-act="leave">в хаб</button>
        </div></div>`,
        0
      );
      return;
    }

    const w = repo.wallet();
    const seaCur = seasonCurrency();
    const synNames = (r.syn ?? []).map((id) => SYN_NAME[id] ?? id);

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
        ${synNames.length ? `<div class="pillRow">${synNames
              .map((n) => `<span class="chip ok">${n}</span>`)
              .join('')}</div>` : ''}
        ${dmgRows(r.dmg)}
        <div class="sheetSub">в описи ${w.bits} бит · ${w.impulse} импульсов · сезон ${seaCur}</div>
        ${liveRoom ? `<div class="sheetSub">канал: твой счёт ${r.score} · призрак ${botTarget(liveRoom)}</div>` : ''}
        <button class="btn primary" data-act="again">ещё срез</button>
        <button class="btn ghost" data-act="leave">в хаб</button>
      </div></div>`,
      0
    );
  }

  overlay!.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement | null;
    const btn = t ? t.closest<HTMLElement>('[data-act]') : null;
    if (!btn) return;
    const act = btn.getAttribute('data-act') ?? '';
    if (act === 'admin-gate' || act === 'admin-hold') return;
    if (overlayKind === 'hub' && !guardOk()) return;

    ev.stopPropagation();

    switch (act) {
      case 'resume': paused = false; setOverlay('none'); break;
      case 'mute-row': toggleMuted(); updateMuteLabel(); showPause(); break;
      case 'leave': leaveToHub(); break;
      case 'again': {
        if (!state) return;
        const seed = liveRoom ? liveRoom.seed : Math.floor(Math.random() * 1e9);
        const prev = state;
        state = createRun(seed, prev.modeId, {
          heroId: prev.heroId, lastRun: prev.taken, bonusOps: prev.treeOps,
          unlockedCards: prev.unlocked, artifactFamilies: artifactFamilies(),
        });
        resetRunVisuals();
        lastCommitted = null;
        paused = false;
        setOverlay('none');
        kfEl!.style.display = 'flex';
        if (liveRoom) ghostEl!.style.display = 'block';
        break;
      }
      case 'pass-next': {
        const first = passPending;
        if (!state || !first) return;
        passPending = null;
        state = createRun(first.seed, state.modeId, { heroId: first.heroId });
        visual.reset(); fx.clear(); resetAudio();
        kfEl!.innerHTML = ''; lootEl!.innerHTML = ''; lastLootSeen = 0;
        lastCommitted = null; paused = false;
        setOverlay('none');
        kfEl!.style.display = 'flex';
        break;
      }
      case 'pick': {
        if (!state) return;
        const idx = Number(btn.getAttribute('data-i') ?? '0');
        const card = state.offers?.[idx];
        pickCard(state, idx);
        if (card) track('draft_pick', 0, card.id);
        if (!state.offers || state.offers.length === 0) setOverlay('none');
        else showDraft(state);
        break;
      }
      case 'reroll': {
        if (!state) return;
        const ok = rerollOffers(state);
        if (!ok || !state.offers || state.offers.length === 0) setOverlay('none');
        else showDraft(state);
        break;
      }
      case 'campaign': openCampaign(); break;
      case 'modes': openModes(); break;
      case 'heroes': openHeroes(); break;
      case 'tree': openTree(); break;
      case 'eco': openEconomy(); break;
      case 'ach': openAchievements(); break;
      case 'cdx': openCodex(); break;
      case 'prof': openProfile(); break;
      case 'auc': openAuction(); break;
      case 'live': openLive(); break;
      case 'sea': openSeason(); break;
      case 'soc': openSocial(); break;
      default: break;
    }
  });

  let gateTaps = 0;
  let gateLast = 0;
  let holdTimer = 0;

  overlay!.addEventListener('pointerdown', (ev) => {
    const t = ev.target as HTMLElement | null;
    const hold = t ? t.closest<HTMLElement>('[data-act="admin-hold"]') : null;
    if (hold) {
      window.clearTimeout(holdTimer);
      holdTimer = window.setTimeout(() => openAdmin(), 700);
    }
    const gate = t ? t.closest<HTMLElement>('[data-act="admin-gate"]') : null;
    if (gate) {
      const now = performance.now();
      if (now - gateLast > 1200) gateTaps = 0;
      gateLast = now;
      gateTaps += 1;
      if (gateTaps >= 5) { gateTaps = 0; openAdmin(); }
    }
  });

  overlay!.addEventListener('pointerup', () => window.clearTimeout(holdTimer));
  overlay!.addEventListener('pointercancel', () => window.clearTimeout(holdTimer));
  overlay!.addEventListener('pointerleave', () => window.clearTimeout(holdTimer));

  exitBtn.addEventListener('click', () => leaveToHub());

  pauseBtn.addEventListener('click', () => {
    if (anyPanel()) return;
    if (!state) return;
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
    try { canvas!.setPointerCapture(e.pointerId); } catch { /* канал ввода */ }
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
    window.setTimeout(() => {
      if (row.parentNode) row.parentNode.removeChild(row);
    }, KF_LIFE_MS);
  }

  function pushLoot(text: string): void {
    const row = document.createElement('div');
    row.className = 'lootRow';
    row.textContent = text;
    lootEl!.prepend(row);
    while (lootEl!.children.length > 3) lootEl!.removeChild(lootEl!.lastChild as Node);
    window.setTimeout(() => {
      if (row.parentNode) row.parentNode.removeChild(row);
    }, 3200);
  }

  function drainEvents(s: RunState): void {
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
        if (l) pushLoot(l.text);
      }
      lastLootSeen = s.loot.length;
      play('levelup');
    }
  }

  function updateGhost(s: RunState): void {
    if (!liveRoom) { ghostEl!.style.display = 'none'; return; }
    const dur = runDuration(s);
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
    const total = runDuration(s);
    const left = Math.max(0, Math.round(total - s.t));
    const hpPct = Math.max(0, Math.min(100, Math.round((s.player.hp / s.player.stats.hp) * 100)));
    const xpPct = Math.max(0, Math.min(100, Math.round((s.xp / Math.max(1, s.xpNeed)) * 100)));
    const bossTag = s.bossId ? '<span class="chip warn">надзиратель</span>' : '';
    const liveTag = liveRoom ? '<span class="chip season">канал</span>' : '';
    const combo = visual.combo;
    const comboTag = combo >= 5 ? `<span class="chip combo">×${combo}</span>` : '';
    const seasonTag =
      s.season.spawnMul !== 1 || s.season.hpMul !== 1
        ? `<span class="chip season">сезон</span>`
        : '';

    const hero = heroById(s.heroId);
    const w1 = weaponForHero(hero);
    const w2 = s.weapon2Id ? WEAPON_BY_ID.get(s.weapon2Id) : null;
    const a1 = ampOf(s.amps, w1.id);
    const eff = effectFor(w1);
    const rampTag =
      s.ramp > 0.5
        ? `<span class="wSlot eff">разгон ×${(1 + Math.min(1.2, s.ramp * eff.value)).toFixed(2)}</span>`
        : '';
    const synTags = s.syn
      .map((id) => `<span class="wSlot syn">${SYN_NAME[id] ?? id}</span>`)
      .join('');

    hud!.innerHTML = `
      <div class="hudRow">
        <span class="chip">слой <b>${s.level}</b></span>
        <span class="chip">биты <b>${s.bits}</b></span>
        <span class="chip">${left} с</span>
        ${bossTag}${liveTag}${comboTag}${seasonTag}
      </div>
      <div class="hp ${hpPct < 35 ? 'low' : ''}"><i style="width:${hpPct}%"></i></div>
      <div class="xp"><i style="width:${xpPct}%"></i></div>
      <div class="wStrip">
        <span class="wSlot"><span class="ic">${weaponGlyph(w1)}</span>${w1.name} <b>${a1.simple}</b></span>
        <span class="wSlot eff">${eff.label}</span>
        ${w2 ? `<span class="wSlot"><span class="ic">${weaponGlyph(w2)}</span>${w2.name}</span>` : ''}
        ${s.resNote ? `<span class="wSlot">${s.resNote}</span>` : ''}
        ${rampTag}
        ${synTags}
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

    if (state) { drainEvents(state); fx.update(dt); }
    visual.update(dt);

    const playing = !!state && !anyPanel() && overlayKind === 'none' && !paused;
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
