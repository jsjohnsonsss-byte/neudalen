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
import achievementsTplJson from '../content/progress/achievements.template.json';
import statusesTplJson from '../content/progress/statuses.template.json';
import artifactsTplJson from '../content/artifacts/template.json';
import itemJson from '../content/items.json';
import {
  ARCHETYPES, BASE_LOTTERY, BASE_SHOP, BASE_VIP, BASE_WHEEL, RAW_HEROES,
  baseHeroes, loadPublished, mergeArtifacts, mergeCampaign, mergeCards,
  mergeEnemies, mergeHeroes, mergeLottery, mergeModes, mergeShop, mergeVip,
  mergeWheel,
} from '../content/runtime';
import { buildCodex } from './codex';
import { heroPower } from './heroes';
import { buildTree, type TreeData } from './tree';
import { buildAchievements, type AchData } from './achievements';
import { buildStatuses, type StatusData } from './statuses';
import { buildArtifacts, countsByTier } from './artifacts';
import { silentCount, totalNodes } from './campaign';
import { wheelEv } from './wheel';
import type {
  AchievementDef, AchievementTemplate, ActiveDef, ArtifactDef, ArtifactDrop,
  ArtifactTemplate, AttackDef, BossDef, CampaignData, CardDef, CodexEntry,
  EnemyDef, FxSet, HeroDef, LotteryDef, ModeDef, MutatorDef, PaletteDef,
  ShopDef, StatusDef, StatusTemplate, TreeNode, TreeTemplate, VipDef, WheelDef,
} from './types';

export { ARCHETYPES, RAW_HEROES };

export const BASE_ENEMIES = enemyJson as unknown as EnemyDef[];
export const BASE_CARDS = cardJson as unknown as CardDef[];
export const BASE_MODES = modeJson as unknown as ModeDef[];
export const MUTATORS = mutatorJson as unknown as MutatorDef[];
export const BOSSES = bossJson as unknown as BossDef[];
export const ATTACKS = attackJson as unknown as AttackDef[];
export const ACTIVES = activeJson as unknown as ActiveDef[];
export const PALETTES = paletteJson as unknown as PaletteDef[];
export const BASE_CAMPAIGN = campaignJson as unknown as CampaignData;
export const ACH_TPL = achievementsTplJson as unknown as AchievementTemplate;
export const STATUS_TPL = statusesTplJson as unknown as StatusTemplate;
export const ART_TPL = artifactsTplJson as unknown as ArtifactTemplate;
export const RIG = rigJson as unknown as {
  nodes: string[];
  partSizes: Record<string, number>;
  swayHz: number;
  strideHz: number;
  bobHz: number;
};
export const FX = fxJson as unknown as FxSet;
export const TREE_TEMPLATE = treeTplJson as unknown as TreeTemplate;

const ITEM_IDS = new Set<string>((itemJson as { id: string }[]).map((i) => i.id));

export const PACK = loadPublished();
export const CONTENT_VERSION = PACK?.version ?? 0;

export const ENEMIES = mergeEnemies(BASE_ENEMIES, PACK);
export const CARDS = mergeCards(BASE_CARDS, PACK);
export const HEROES = mergeHeroes(baseHeroes(), PACK);
export const MODES = mergeModes(BASE_MODES, PACK);
export const CAMPAIGN = mergeCampaign(BASE_CAMPAIGN, PACK);
export const CODEX: CodexEntry[] = buildCodex(ENEMIES, BOSSES);
export const TREE: TreeData = buildTree(TREE_TEMPLATE, CARDS, HEROES);
export const ARTIFACTS = mergeArtifacts(buildArtifacts(ART_TPL), PACK);
export const WHEEL: WheelDef = mergeWheel(BASE_WHEEL, PACK);
export const VIP: VipDef = mergeVip(BASE_VIP, PACK);
export const SHOP: ShopDef = mergeShop(BASE_SHOP, PACK);
export const LOTTERY: LotteryDef = mergeLottery(BASE_LOTTERY, PACK);

const ACH_RAW = buildAchievements(ACH_TPL);
export const ACHIEVEMENTS: AchievementDef[] = ACH_RAW.list.map((a) => {
  const o = PACK?.ach?.[a.id];
  return o ? { ...a, ...o } : a;
});
export const ACH: AchData = {
  list: ACHIEVEMENTS,
  byId: new Map(ACHIEVEMENTS.map((a) => [a.id, a])),
  byChain: (() => {
    const m = new Map<string, AchievementDef[]>();
    for (const a of ACHIEVEMENTS) {
      const b = m.get(a.chain) ?? [];
      b.push(a);
      m.set(a.chain, b);
    }
    return m;
  })(),
  visible: ACHIEVEMENTS.filter((a) => !a.hidden),
};

const ST_RAW = buildStatuses(STATUS_TPL);
export const STATUSES: StatusDef[] = ST_RAW.list.map((s) => {
  const o = PACK?.statuses?.[s.id];
  return o ? { ...s, ...o } : s;
});
export const STATUS_DATA: StatusData = {
  list: STATUSES,
  byId: new Map(STATUSES.map((s) => [s.id, s])),
  byRank: (() => {
    const m = new Map<number, StatusDef[]>();
    for (const s of STATUSES) {
      const b = m.get(s.rank) ?? [];
      b.push(s);
      m.set(s.rank, b);
    }
    return m;
  })(),
};

export const DROPS: Record<string, ArtifactDrop> = (() => {
  const out: Record<string, ArtifactDrop> = {};
  for (const b of BOSSES) {
    const pool = ARTIFACTS.map((a) => ({ tier: a.tier, w: a.dropWeight, itemId: a.id }));
    out[b.id] = { bossId: b.id, firstKill: 'uncommon', pityAfter: 40, table: pool };
  }
  for (const [k, v] of Object.entries(PACK?.drops ?? {})) out[k] = v;
  return out;
})();

export const ENEMY_BY_ID = new Map<string, EnemyDef>(ENEMIES.map((e) => [e.id, e]));
export const CARD_BY_ID = new Map<string, CardDef>(CARDS.map((c) => [c.id, c]));
export const MODE_BY_ID = new Map<string, ModeDef>(MODES.map((m) => [m.id, m]));
export const BOSS_BY_ID = new Map<string, BossDef>(BOSSES.map((b) => [b.id, b]));
export const ATTACK_BY_ID = new Map<string, AttackDef>(ATTACKS.map((a) => [a.id, a]));
export const CODEX_BY_ID = new Map<string, CodexEntry>(CODEX.map((c) => [c.id, c]));
export const HERO_BY_ID = new Map<string, HeroDef>(HEROES.map((hh) => [hh.id, hh]));
export const ACTIVE_BY_ID = new Map<string, ActiveDef>(ACTIVES.map((a) => [a.id, a]));
export const PALETTE_BY_ID = new Map<string, PaletteDef>(PALETTES.map((p) => [p.id, p]));
export const ACH_BY_ID = new Map<string, AchievementDef>(ACHIEVEMENTS.map((a) => [a.id, a]));
export const STATUS_BY_ID = new Map<string, StatusDef>(STATUSES.map((s) => [s.id, s]));
export const ARTIFACT_BY_ID = new Map<string, ArtifactDef>(ARTIFACTS.map((a) => [a.id, a]));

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

function isKnownItem(id: string): boolean {
  return ARTIFACT_BY_ID.has(id) || ITEM_IDS.has(id);
}

function isCosmetic(id: string): boolean {
  return id.startsWith('art_') || id.startsWith('cos_');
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
    if (min > 0 && max / min > 1.3) {
      errs.push(`разброс бюджета носителей слишком велик: ${(max / min).toFixed(2)} (предел 1.30)`);
    }
  }

  for (const e of validateTree()) errs.push(e);
  for (const e of validateModes()) errs.push(e);
  for (const e of validateCampaign()) errs.push(e);
  for (const e of validateProgress()) errs.push(e);
  for (const e of validateEconomy()) errs.push(e);

  return errs;
}

function validateTree(): string[] {
  const errs: string[] = [];
  if (TREE.nodes.size !== 1000) errs.push(`узлов в древе: ${TREE.nodes.size} из 1000`);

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
        for (const r of n.requires) if (!TREE.nodes.has(r)) errs.push(`узел ${n.id} ссылается на ${r}`);
        if (n.cardId && !CARD_BY_ID.has(n.cardId)) errs.push(`узел ${n.id} ссылается на неизвестную карту ${n.cardId}`);
        if (n.heroId && !HERO_BY_ID.has(n.heroId)) errs.push(`узел ${n.id} ссылается на неизвестного носителя ${n.heroId}`);
      }
      const crossCount = nodes.filter((n) => n.type === 'cross').length;
      if (crossCount !== 1) errs.push(`ярус ${tier}: развилок ${crossCount}`);
    }
    if (tierCount !== 100) errs.push(`ярус ${tier}: узлов ${tierCount} из 100`);
    if (tierLeaf / Math.max(1, tierCount) > 0.4) errs.push(`ярус ${tier}: листовых больше 40%`);
    if (tierChoice === 0) errs.push(`ярус ${tier}: нет узла правила или записи`);
  }

  return errs;
}

function validateModes(): string[] {
  const errs: string[] = [];
  if (MODES.length !== 18) errs.push(`режимов в описи: ${MODES.length} из 18`);
  if (MODES.filter((m) => m.net === 'pass').length !== 1) errs.push('режимов «вдвоём» должно быть 1');
  if (MODES.filter((m) => m.net === 'seed').length !== 5) errs.push('сетевых режимов должно быть 5');
  return errs;
}

function validateCampaign(): string[] {
  const errs: string[] = [];
  if (CAMPAIGN.chapters.length !== 12) errs.push(`глав в контуре: ${CAMPAIGN.chapters.length} из 12`);
  if (totalNodes(CAMPAIGN) !== 45) errs.push(`узлов истории: ${totalNodes(CAMPAIGN)} из 45`);
  if (silentCount(CAMPAIGN) !== 9) errs.push(`тихих узлов: ${silentCount(CAMPAIGN)} из 9`);
  if (CAMPAIGN.endings.length !== 3) errs.push(`финалов: ${CAMPAIGN.endings.length} из 3`);

  for (const ch of CAMPAIGN.chapters) {
    if (ch.nodes.length < 3 || ch.nodes.length > 5) errs.push(`глава ${ch.id}: узлов ${ch.nodes.length}`);
    if (!ch.nodes.some((n) => n.kind === 'boss')) errs.push(`глава ${ch.id} без босса`);
    for (const n of ch.nodes) {
      if (!NODE_KINDS.has(n.kind)) errs.push(`узел ${n.id}: неизвестный вид ${n.kind}`);
      if (n.kind === 'silent' && (!n.silent || !SILENT_KINDS.has(n.silent))) errs.push(`узел ${n.id}: неизвестный тихий вид`);
      if (n.mode && !MODE_BY_ID.has(n.mode)) errs.push(`узел ${n.id}: неизвестный режим ${n.mode}`);
      if (n.boss && !BOSS_BY_ID.has(n.boss)) errs.push(`узел ${n.id}: неизвестный босс ${n.boss}`);
      if (n.kind === 'boss' && !n.boss) errs.push(`узел ${n.id}: босс без ссылки`);
    }
  }

  return errs;
}

function validateProgress(): string[] {
  const errs: string[] = [];
  if (ACHIEVEMENTS.length !== 352) errs.push(`достижений: ${ACHIEVEMENTS.length} из 352`);
  if (ACHIEVEMENTS.filter((a) => a.hidden).length !== 40) errs.push('скрытых достижений должно быть 40');
  if (STATUSES.length !== 360) errs.push(`статусов: ${STATUSES.length} из 360`);

  const achIds = new Set<string>();
  for (const a of ACHIEVEMENTS) {
    if (achIds.has(a.id)) errs.push(`дубль достижения: ${a.id}`);
    achIds.add(a.id);
    let prev = -1;
    for (const r of a.rewards) {
      if (r.type === 'status' && r.id && !STATUS_BY_ID.has(r.id)) {
        errs.push(`достижение ${a.id} выдаёт неизвестный статус ${r.id}`);
      }
      if (r.type === 'card' && r.id && !CARD_BY_ID.has(r.id)) errs.push(`достижение ${a.id} выдаёт неизвестную карту`);
      if (r.type === 'hero' && r.id && !HERO_BY_ID.has(r.id)) errs.push(`достижение ${a.id} выдаёт неизвестного носителя`);
    }
    if (a.index > 1 && a.chain !== 'secret' && a.chain !== 'milestone') {
      const chain = ACH.byChain.get(a.chain) ?? [];
      const prevDef = chain.find((c) => c.index === a.index - 1);
      if (prevDef && a.gte <= prevDef.gte) errs.push(`цепочка ${a.chain}: порог ${a.index} не растёт`);
      prev = a.gte;
    }
  }

  return errs;
}

function validateEconomy(): string[] {
  const errs: string[] = [];

  const ev = wheelEv(WHEEL);
  if (ev > 40) errs.push(`EV колеса ${ev.toFixed(1)} бит на спин, предел 40`);
  if (WHEEL.slots.length !== 10) errs.push(`слотов колеса: ${WHEEL.slots.length} из 10`);
  const totalW = WHEEL.slots.reduce((a, s) => a + s.weight, 0);
  if (totalW <= 0) errs.push('у колеса нулевой суммарный вес');
  if (!WHEEL.slots.some((s) => s.id === WHEEL.pitySlot)) errs.push('слот гарантии отсутствует в колесе');
  for (const s of WHEEL.slots) {
    if (s.type === 'item' && s.itemId && !isKnownItem(s.itemId)) {
      errs.push(`колесо ссылается на неизвестный предмет ${s.itemId}`);
    }
  }

  if (VIP.power === true) errs.push('VIP не может давать боевую силу');
  for (const t of VIP.tiers) {
    for (const perk of t.perks) {
      if (VIP.forbidden.includes(perk)) errs.push(`VIP ${t.id} содержит запрещённый перк ${perk}`);
    }
    if (t.priceKeys <= 0) errs.push(`VIP ${t.id} без цены`);
  }

  for (const e of SHOP.entries) {
    if (e.priceBits <= 0 && e.priceKeys <= 0) errs.push(`позиция магазина без цены: ${e.id}`);
    if (e.priceKeys > 0 && !isCosmetic(e.itemId)) {
      errs.push(`магазин продаёт за ключи неоформление: ${e.itemId}`);
    }
    if (!isKnownItem(e.itemId)) errs.push(`магазин ссылается на неизвестный предмет: ${e.itemId}`);
  }

  const tiers = countsByTier(ARTIFACTS);
  if (ARTIFACTS.length !== 240) errs.push(`артефактов: ${ARTIFACTS.length} из 240`);
  if ((tiers.common ?? 0) !== 70) errs.push(`обычных артефактов: ${tiers.common ?? 0} из 70`);
  if ((tiers.uncommon ?? 0) !== 60) errs.push(`необычных артефактов: ${tiers.uncommon ?? 0} из 60`);
  if ((tiers.rare ?? 0) !== 50) errs.push(`редких артефактов: ${tiers.rare ?? 0} из 50`);
  if ((tiers.epic ?? 0) !== 35) errs.push(`эпических артефактов: ${tiers.epic ?? 0} из 35`);
  if ((tiers.mythic ?? 0) !== 20) errs.push(`мифических артефактов: ${tiers.mythic ?? 0} из 20`);
  if ((tiers.unique ?? 0) !== 5) errs.push(`уникальных артефактов: ${tiers.unique ?? 0} из 5`);

  for (const a of ARTIFACTS) {
    if (a.maxSupply !== null && a.maxSupply < 1) errs.push(`артефакт без тиража: ${a.id}`);
    if (a.rolls < 1) errs.push(`артефакт без роллов: ${a.id}`);
    if (a.tier === 'mythic' && a.maxSupply !== 4) errs.push(`мифик ${a.id} имеет тираж ${a.maxSupply}, нужен 4`);
    if (a.tier === 'unique' && a.maxSupply !== 1) errs.push(`уникальный ${a.id} имеет тираж ${a.maxSupply}, нужен 1`);
    if (!a.tradable) errs.push(`артефакт не передаётся: ${a.id}`);
  }

  const split = LOTTERY.splitFive + LOTTERY.splitFour + LOTTERY.splitThree;
  if (Math.abs(split - 1) > 0.0001) errs.push(`доли лотереи в сумме ${split.toFixed(3)}, нужно 1.000`);
  if (LOTTERY.minNumber !== 11111 || LOTTERY.maxNumber !== 99999) errs.push('диапазон банкноты вне 11111…99999');
  if (LOTTERY.adsPerTicket !== 3) errs.push('банкнота должна стоить 3 рекламы');
  if (LOTTERY.poolBits <= 0) errs.push('призовой фонд лотереи не задан');

  return errs;
}
