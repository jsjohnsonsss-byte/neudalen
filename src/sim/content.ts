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
import { buildTree, type TreeData } from './tree';
import { buildAchievements, type AchData } from './achievements';
import { buildStatuses, type StatusData } from './statuses';
import { buildArtifacts, countsByTier } from './artifacts';
import { silentCount, totalNodes } from './campaign';
import { wheelEv } from './wheel';
import { WEAPONS, validateWeapons } from './weapons';
import { validateWeaponEffects } from './weaponEffects';
import { validateAmps } from './amps';
import { validateLighting } from './lighting';
import { BULK_CARDS, validateBulkCards } from './cardsBulk';
import { validateSeasonPacks } from './seasonPacks';
import { validateTheme, loadTheme } from '../render/theme';
import { validateLayers } from '../render/layers';
import { LIGHTING } from '../render/stage';
import { lightLabel, lightRange } from '../render/stage';
import type {
  AchievementDef, AchievementTemplate, ActiveDef, ArtifactDef, ArtifactDrop,
  ArtifactTemplate, AttackDef, BossDef, CampaignData, CardDef, CodexEntry,
  EnemyDef, FxSet, HeroDef, LotteryDef, ModeDef, MutatorDef, PaletteDef,
  ShopDef, StatusDef, StatusTemplate, TreeNode, TreeTemplate, VipDef,
  WeaponDef, WheelDef,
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
export const FX = fxJson as unknown as FxSet;
export const TREE_TEMPLATE = treeTplJson as unknown as TreeTemplate;
export const RIG = rigJson as unknown as {
  nodes: string[];
  partSizes: Record<string, number>;
  swayHz: number;
  strideHz: number;
  bobHz: number;
};
export { WEAPONS };
export { LIGHTING };

const ITEM_IDS = new Set<string>((itemJson as { id: string }[]).map((i) => i.id));

export const PACK = loadPublished();
export const CONTENT_VERSION = PACK?.version ?? 0;

export const ENEMIES = mergeEnemies(BASE_ENEMIES, PACK);
export const CARDS = mergeCards([...BASE_CARDS, ...BULK_CARDS], PACK);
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
    const pool = ARTIFACTS.map((a) => ({ tier: a.tier, weight: a.dropWeight, itemId: a.id }));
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
    if (!Array.isArray(e.tags)) errs.push(`нет тегов: ${e.id}`);
  }

  for (const c of CARDS) {
    if (seen.has(c.id)) errs.push(`дубль id сущности: ${c.id}`);
    seen.add(c.id);
    if (c.stack < 1) errs.push(`stack < 1: ${c.id}`);
    if (!c.desc || c.desc.length < 3) errs.push(`нет описания: ${c.id}`);
    if (c.weaponId && !WEAPONS.some((w) => w.id === c.weaponId)) {
      errs.push(`карта ${c.id} ссылается на неизвестное оружие ${c.weaponId}`);
    }
  }

  if (MODES.length !== 18) errs.push(`режимов в описи: ${MODES.length} из 18`);
  if (HEROES.length !== 50) errs.push(`носителей в описи: ${HEROES.length} из 50`);
  if (TREE.nodes.size !== 1000) errs.push(`узлов в древе: ${TREE.nodes.size} из 1000`);
  if (CODEX.length !== ENEMIES.length + BOSSES.length) errs.push('кодекс не совпадает с описью');
  if (ACHIEVEMENTS.length !== 352) errs.push(`достижений: ${ACHIEVEMENTS.length} из 352`);
  if (STATUSES.length !== 360) errs.push(`статусов: ${STATUSES.length} из 360`);
  if (CARDS.length !== 150) errs.push(`карт в описи: ${CARDS.length} из 150`);

  const tiers = countsByTier(ARTIFACTS);
  if (ARTIFACTS.length !== 240) errs.push(`артефактов: ${ARTIFACTS.length} из 240`);
  if ((tiers.mythic ?? 0) !== 20) errs.push(`мифических артефактов: ${tiers.mythic ?? 0} из 20`);

  const ev = wheelEv(WHEEL);
  if (ev > 40) errs.push(`EV колеса ${ev.toFixed(1)} бит, предел 40`);

  for (const e of validateWeapons()) errs.push(e);
  for (const e of validateWeaponEffects(WEAPONS)) errs.push(e);
  for (const e of validateAmps()) errs.push(e);
  for (const e of validateLighting(LIGHTING, lightRange, lightLabel)) errs.push(e);
  for (const e of validateBulkCards()) errs.push(e);
  for (const e of validateSeasonPacks()) errs.push(e);
  for (const e of validateTheme(loadTheme())) errs.push(e);
  for (const e of validateLayers()) errs.push(e);

  const c = CAMPAIGN;
  if (c.chapters.length !== 12) errs.push(`глав в контуре: ${c.chapters.length} из 12`);
  if (silentCount(c) !== 9) errs.push(`тихих узлов: ${silentCount(c)} из 9`);
  if (totalNodes(c) !== 45) errs.push(`узлов истории: ${totalNodes(c)} из 45`);

  void ITEM_IDS;
  void WeaponGuard;
  return errs;
}

const WeaponGuard: WeaponDef | null = null;
