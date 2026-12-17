import enemyJson from '../content/enemies.json';
import cardJson from '../content/cards.json';
import modeJson from '../content/modes.json';
import mutatorJson from '../content/mutators.json';
import bossJson from '../content/bosses.json';
import attackJson from '../content/attacks.json';
import activeJson from '../content/actives.json';
import paletteJson from '../content/palettes.json';
import rigJson from '../content/rig.json';
import fxJson from '../content/fx.json';
import treeTplJson from '../content/tree/template.json';
import campaignJson from '../content/campaign.json';
import {
  ARCHETYPES, RAW_HEROES, baseHeroes, loadPublished, mergeCampaign, mergeCards,
  mergeEnemies, mergeHeroes, mergeModes,
} from '../content/runtime';
import { buildCodex } from './codex';
import { heroPower } from './heroes';
import { buildTree, type TreeData } from './tree';
import { silentCount, totalNodes } from './campaign';
import type {
  ActiveDef, AttackDef, BossDef, CampaignData, CardDef, CodexEntry, EnemyDef,
  FxSet, HeroDef, ModeDef, MutatorDef, PaletteDef, TreeNode, TreeTemplate,
} from './types';

export const BASE_ENEMIES = enemyJson as unknown as EnemyDef[];
export const BASE_CARDS = cardJson as unknown as CardDef[];
export const BASE_MODES = modeJson as unknown as ModeDef[];
export const MUTATORS = mutatorJson as unknown as MutatorDef[];
export const BOSSES = bossJson as unknown as BossDef[];
export const ATTACKS = attackJson as unknown as AttackDef[];
export const ACTIVES = activeJson as unknown as ActiveDef[];
export const PALETTES = paletteJson as unknown as PaletteDef[];
export const BASE_CAMPAIGN = campaignJson as unknown as CampaignData;
export const RIG = rigJson as unknown as {
  nodes: string[];
  partSizes: Record<string, number>;
  swayHz: number;
  strideHz: number;
  bobHz: number;
};
export const FX = fxJson as unknown as FxSet;
export const TREE_TEMPLATE = treeTplJson as unknown as TreeTemplate;

export const PACK = loadPublished();
export const CONTENT_VERSION = PACK?.version ?? 0;

export const ENEMIES = mergeEnemies(BASE_ENEMIES, PACK);
export const CARDS = mergeCards(BASE_CARDS, PACK);
export const HEROES = mergeHeroes(baseHeroes(), PACK);
export const MODES = mergeModes(BASE_MODES, PACK);
export const CAMPAIGN = mergeCampaign(BASE_CAMPAIGN, PACK);
export const CODEX: CodexEntry[] = buildCodex(ENEMIES, BOSSES);
export const TREE: TreeData = buildTree(TREE_TEMPLATE, CARDS);

export const ENEMY_BY_ID = new Map<string, EnemyDef>(ENEMIES.map((e) => [e.id, e]));
export const CARD_BY_ID = new Map<string, CardDef>(CARDS.map((c) => [c.id, c]));
export const MODE_BY_ID = new Map<string, ModeDef>(MODES.map((m) => [m.id, m]));
export const BOSS_BY_ID = new Map<string, BossDef>(BOSSES.map((b) => [b.id, b]));
export const ATTACK_BY_ID = new Map<string, AttackDef>(ATTACKS.map((a) => [a.id, a]));
export const CODEX_BY_ID = new Map<string, CodexEntry>(CODEX.map((c) => [c.id, c]));
export const HERO_BY_ID = new Map<string, HeroDef>(HEROES.map((hh) => [hh.id, hh]));
export const ACTIVE_BY_ID = new Map<string, ActiveDef>(ACTIVES.map((a) => [a.id, a]));
export const PALETTE_BY_ID = new Map<string, PaletteDef>(PALETTES.map((p) => [p.id, p]));

const STAT_KEYS = new Set([
  'hp', 'speed', 'dmg', 'rate', 'area', 'range',
  'crit', 'pickup', 'armor', 'luck', 'mass', 'regen',
]);

const BEHAVIOR_IDS = new Set([
  'seek_direct', 'seek_slow', 'dash_burst', 'hop', 'patrol',
  'turret', 'ambush', 'kite', 'hazard', 'support', 'spawner', 'splitter',
]);

const ARENA_MODS = new Set(['flicker', 'shrink', 'ice', 'reverse', 'deform', 'clean', 'dark']);
const NETS = new Set(['none', 'seed', 'pass']);
const WINS = new Set(['extract', 'survive', 'score', 'boss', 'records']);
const LB = new Set(['none', 'daily', 'weekly', 'all']);
const GHOSTS = new Set(['none', 'replay', 'bot']);
const FX_RENDERERS = new Set(['glitchIn', 'glitchOut', 'rift', 'materialize', 'bootUp', 'dissolve', 'fade']);
const RIG_HEADS = new Set(['hex', 'dot', 'ring', 'poly']);
const RIG_TORSOS = new Set(['taper', 'block', 'thin']);
const RIG_CORES = new Set(['ring', 'dot', 'broken']);
const NODE_KINDS = new Set(['battle', 'elite', 'boss', 'silent']);
const SILENT_KINDS = new Set(['record', 'choose', 'rest']);

export function defaultHeroId(): string {
  const d = HEROES.find((hh) => hh.unlock.type === 'default');
  return d?.id ?? HEROES[0]?.id ?? 'hero_scan_01';
}

export function defaultUnlockedCards(): string[] {
  return CARDS.filter((c) => c.default === true).map((c) => c.id);
}

export function validateContent(): string[] {
  const errs: string[] = [];
  const seen = new Set<string>();

  for (const e of ENEMIES) {
    if (seen.has(e.id)) errs.push(`дубль id сущности: ${e.id}`);
    seen.add(e.id);
    if (!e.hp || e.hp <= 0) errs.push(`битые характеристики (hp): ${e.id}`);
    if (e.speed < 0) errs.push(`скорость < 0: ${e.id}`);
    if (!e.radius || e.radius <= 0) errs.push(`радиус <= 0: ${e.id}`);
    if (!Array.isArray(e.tags)) errs.push(`нет тегов: ${e.id}`);
    if (e.behavior && !BEHAVIOR_IDS.has(e.behavior)) errs.push(`неизвестное поведение ${e.behavior}: ${e.id}`);
  }

  for (const c of CARDS) {
    if (seen.has(c.id)) errs.push(`дубль id сущности: ${c.id}`);
    seen.add(c.id);
    if (c.stack < 1) errs.push(`stack < 1: ${c.id}`);
    for (const o of c.ops) {
      if (!STAT_KEYS.has(String(o.stat))) errs.push(`неизвестный стат ${String(o.stat)} в ${c.id}`);
      if (!Number.isFinite(o.value)) errs.push(`нечисловое значение в ${c.id}`);
    }
  }

  for (const m of MODES) {
    if (m.enemyPool.length === 0) errs.push(`пустой пул врагов: ${m.id}`);
    for (const id of m.enemyPool) {
      if (!ENEMY_BY_ID.has(id)) errs.push(`ссылка на несуществующего врага ${id} в режиме ${m.id}`);
    }
    if (m.winSec > m.durationSec) errs.push(`winSec > durationSec: ${m.id}`);
    if (m.net && !NETS.has(m.net)) errs.push(`неизвестный сетевой режим ${String(m.net)}: ${m.id}`);
    if (m.win && !WINS.has(m.win.type)) errs.push(`неизвестное условие победы ${String(m.win.type)}: ${m.id}`);
    if (m.leaderboard && !LB.has(m.leaderboard)) errs.push(`неизвестный лидерборд ${String(m.leaderboard)}: ${m.id}`);
    if (m.ghost && !GHOSTS.has(m.ghost)) errs.push(`неизвестный призрак ${String(m.ghost)}: ${m.id}`);
    const ch = m.unlock?.chapter ?? 1;
    if (ch < 1 || ch > 12) errs.push(`глава открытия вне 1…12: ${m.id}`);
  }

  for (const mu of MUTATORS) {
    if (!Number.isFinite(mu.hpMul) || mu.hpMul <= 0) errs.push(`битый hpMul: ${mu.id}`);
  }

  for (const b of BOSSES) {
    if (seen.has(b.id)) errs.push(`дубль id босса: ${b.id}`);
    seen.add(b.id);
    if (b.chapter < 1 || b.chapter > 12) errs.push(`глава вне 1…12: ${b.id}`);
    if (b.phases.length !== 3) errs.push(`фаз должно быть 3: ${b.id}`);
    let prev = 1.01;
    for (const p of b.phases) {
      if (p.attacks.length < 2) errs.push(`в фазе меньше двух атак: ${b.id}`);
      for (const a of p.attacks) {
        if (!ATTACK_BY_ID.has(a)) errs.push(`босс ${b.id} ссылается на неизвестную атаку ${a}`);
      }
      if (p.hpFraction > prev) errs.push(`порядок фаз нарушен: ${b.id}`);
      prev = p.hpFraction;
      if (p.arenaMod && !ARENA_MODS.has(p.arenaMod)) errs.push(`неизвестная арена-модификация ${p.arenaMod}: ${b.id}`);
    }
    if (!b.intro || b.intro.length !== 2) errs.push(`у босса должно быть две строки вступления: ${b.id}`);
  }

  if (CODEX.length !== ENEMIES.length + BOSSES.length) {
    errs.push(`кодекс не совпадает с описью: ${CODEX.length} из ${ENEMIES.length + BOSSES.length}`);
  }

  for (const a of ACTIVES) {
    for (const o of a.ops) {
      if (!STAT_KEYS.has(String(o.stat))) errs.push(`актив ${a.id} меняет неизвестный стат ${String(o.stat)}`);
    }
    if (a.durationSec <= 0) errs.push(`актив ${a.id} без длительности`);
  }

  if (PALETTES.length < 8) errs.push(`палитр меньше восьми: ${PALETTES.length}`);

  const fxRenderers = [
    FX.default, FX.hero, FX.boss, FX.despawn, FX.lowFx,
    ...Object.values(FX.byFamily).filter((x): x is NonNullable<typeof x> => Boolean(x)),
  ];
  for (const f of fxRenderers) {
    if (!FX_RENDERERS.has(f.renderer)) errs.push(`неизвестный рендерер эффекта: ${f.renderer}`);
    if (f.durMs <= 0) errs.push(`эффект ${f.renderer} без длительности`);
  }

  for (const hh of HEROES) {
    if (seen.has(hh.id)) errs.push(`дубль id носителя: ${hh.id}`);
    seen.add(hh.id);
    if (!ARCHETYPES.some((a) => a.id === hh.archetype)) {
      errs.push(`носитель ${hh.id} ссылается на неизвестный архетип ${hh.archetype}`);
    }
    if (!ACTIVE_BY_ID.has(hh.activeId)) errs.push(`носитель ${hh.id} ссылается на неизвестный актив ${hh.activeId}`);
    if (!PALETTE_BY_ID.has(hh.rig.palette)) errs.push(`носитель ${hh.id} использует неизвестную палитру ${hh.rig.palette}`);
    if (!RIG_HEADS.has(hh.rig.head)) errs.push(`носитель ${hh.id}: неизвестная форма головы`);
    if (!RIG_TORSOS.has(hh.rig.torso)) errs.push(`носитель ${hh.id}: неизвестная форма торса`);
    if (!RIG_CORES.has(hh.rig.core)) errs.push(`носитель ${hh.id}: неизвестное ядро`);
    for (const k of Object.keys(hh.stats) as (keyof typeof hh.stats)[]) {
      if (!Number.isFinite(hh.stats[k])) errs.push(`носитель ${hh.id}: нечисловой стат ${String(k)}`);
    }
  }

  if (HEROES.length !== 50) errs.push(`носителей в описи: ${HEROES.length} из 50`);
  if (ARCHETYPES.length !== 10) errs.push(`архетипов: ${ARCHETYPES.length} из 10`);

  for (const a of ARCHETYPES) {
    const count = HEROES.filter((hh) => hh.archetype === a.id).length;
    if (count !== 5) errs.push(`архетип ${a.id} имеет ${count} носителей вместо 5`);
  }

  const powers = HEROES.map((hh) => heroPower(hh.stats));
  if (powers.length > 0) {
    const max = Math.max(...powers);
    const min = Math.min(...powers);
    if (min > 0 && max / min > 1.18) {
      errs.push(`разброс бюджета носителей слишком велик: ${(max / min).toFixed(2)} (предел 1.18)`);
    }
  }

  const byArchetype = new Map<string, HeroDef[]>();
  for (const hh of HEROES) {
    const list = byArchetype.get(hh.archetype) ?? [];
    list.push(hh);
    byArchetype.set(hh.archetype, list);
  }
  for (const [id, list] of byArchetype) {
    const idx = list.map((x) => x.index).sort((a, b) => a - b);
    if (idx.join(',') !== '1,2,3,4,5') errs.push(`архетип ${id}: индексы носителей ${idx.join(',')}`);
  }

  for (const e of validateTree()) errs.push(e);
  for (const e of validateModes()) errs.push(e);
  for (const e of validateCampaign()) errs.push(e);

  void RAW_HEROES;
  return errs;
}

function validateTree(): string[] {
  const errs: string[] = [];
  const total = TREE.nodes.size;
  if (total !== 1000) errs.push(`узлов в древе: ${total} из 1000`);

  for (const br of TREE_TEMPLATE.branches) {
    const list = TREE.byBranch.get(br.id) ?? [];
    if (list.length !== 100) errs.push(`ветвь ${br.id}: узлов ${list.length} из 100`);
  }

  for (let tier = 1; tier <= 10; tier++) {
    let tierCount = 0;
    let tierLeaf = 0;
    let tierChoice = 0;
    for (const [, list] of TREE.byBranch) {
      const nodes: TreeNode[] = list.filter((n) => n.tier === tier);
      tierCount += nodes.length;
      for (const n of nodes) {
        if (n.type === 'leaf') tierLeaf += 1;
        if (n.type === 'mod' || n.type === 'card' || n.type === 'capstone') tierChoice += 1;
        if (n.cost < 1) errs.push(`узел без цены: ${n.id}`);
        for (const r of n.requires) {
          if (!TREE.nodes.has(r)) errs.push(`узел ${n.id} ссылается на несуществующее требование ${r}`);
        }
        if (n.cardId && !CARD_BY_ID.has(n.cardId)) errs.push(`узел ${n.id} ссылается на неизвестную карту ${n.cardId}`);
        if (n.heroId && !HERO_BY_ID.has(n.heroId)) errs.push(`узел ${n.id} ссылается на неизвестного носителя ${n.heroId}`);
      }
      const crosses = nodes.filter((n) => n.type === 'cross').length;
      if (crosses !== 1) errs.push(`ветвь ${nodes[0]?.branch ?? '?'} ярус ${tier}: развилок ${crosses}`);
    }
    if (tierCount !== 100) errs.push(`ярус ${tier}: узлов ${tierCount} из 100`);
    if (tierLeaf / Math.max(1, tierCount) > 0.4) errs.push(`ярус ${tier}: листовых больше 40%`);
    if (tierChoice === 0) errs.push(`ярус ${tier}: нет ни одного узла правила или записи`);
  }

  return errs;
}

function validateModes(): string[] {
  const errs: string[] = [];
  if (MODES.length !== 18) errs.push(`режимов в описи: ${MODES.length} из 18`);
  let passCount = 0;
  let seedCount = 0;
  for (const m of MODES) {
    if (m.net === 'pass') passCount += 1;
    if (m.net === 'seed') seedCount += 1;
  }
  if (passCount !== 1) errs.push(`режимов «вдвоём» должно быть 1, найдено ${passCount}`);
  if (seedCount !== 5) errs.push(`сетевых режимов должно быть 5, найдено ${seedCount}`);
  return errs;
}

function validateCampaign(): string[] {
  const errs: string[] = [];
  const data = CAMPAIGN;

  if (data.chapters.length !== 12) errs.push(`глав в контуре: ${data.chapters.length} из 12`);
  if (totalNodes(data) !== 45) errs.push(`узлов истории: ${totalNodes(data)} из 45`);
  if (silentCount(data) !== 9) errs.push(`тихих узлов: ${silentCount(data)} из 9`);
  if (data.endings.length !== 3) errs.push(`финалов: ${data.endings.length} из 3`);

  const chapters = new Set<number>();
  for (const ch of data.chapters) {
    chapters.add(ch.index);
    if (ch.nodes.length < 3 || ch.nodes.length > 5) {
      errs.push(`глава ${ch.id}: узлов ${ch.nodes.length}, нужно 3…5`);
    }
    if (ch.unlockMode && !MODE_BY_ID.has(ch.unlockMode)) {
      errs.push(`глава ${ch.id} открывает неизвестный режим ${ch.unlockMode}`);
    }
    const bossNodes = ch.nodes.filter((n) => n.kind === 'boss');
    if (bossNodes.length === 0) errs.push(`глава ${ch.id} без босса`);
    for (const n of ch.nodes) {
      if (!NODE_KINDS.has(n.kind)) errs.push(`узел ${n.id}: неизвестный вид ${n.kind}`);
      if (n.kind === 'silent' && (!n.silent || !SILENT_KINDS.has(n.silent))) {
        errs.push(`узел ${n.id}: неизвестный тихий вид ${String(n.silent)}`);
      }
      if (n.mode && !MODE_BY_ID.has(n.mode)) errs.push(`узел ${n.id}: неизвестный режим ${n.mode}`);
      if (n.boss && !BOSS_BY_ID.has(n.boss)) errs.push(`узел ${n.id}: неизвестный босс ${n.boss}`);
      if (n.kind === 'boss' && !n.boss) errs.push(`узел ${n.id}: босс без ссылки`);
      if (n.reward?.card && !CARD_BY_ID.has(n.reward.card)) errs.push(`узел ${n.id}: неизвестная карта в награде`);
      if (n.reward?.hero && !HERO_BY_ID.has(n.reward.hero)) errs.push(`узел ${n.id}: неизвестный носитель в награде`);
    }
  }
  for (let i = 1; i <= 12; i++) {
    if (!chapters.has(i)) errs.push(`нет главы с индексом ${i}`);
  }

  const endingKeys = new Set<string>();
  for (const e of data.endings) {
    if (endingKeys.has(e.key)) errs.push(`дубль финала: ${e.key}`);
    endingKeys.add(e.key);
    if (e.unlockMode && !MODE_BY_ID.has(e.unlockMode)) errs.push(`финал ${e.key} открывает неизвестный режим`);
  }

  return errs;
}

void MODE_BY_ID;
void LANE_PLACEHOLDER;
const LANE_PLACEHOLDER = true;
