import type {
  ArtifactDef, ArtifactDrop, CampaignData, CardDef, EnemyDef, HeroDef,
  LotteryDef, ModeDef, ShopDef, VipDef, WheelDef,
} from '../sim/types';
import { resolveHero, type RawHero } from '../sim/heroes';
import matrixJson from './matrix.json';
import modifierJson from './modifiers.json';
import archetypeJson from './archetypes.json';
import heroJson from './heroes.json';
import wheelJson from './wheel.json';
import vipJson from './vip.json';
import shopJson from './shop.json';
import lotteryJson from './lottery.json';
import type { ArchetypeDef } from '../sim/types';

export interface MatrixDef {
  elements: string[];
  vs: Record<string, Record<string, number>>;
}

export interface ModifierRule {
  id: string;
  note?: string;
  when: Record<string, number | string>;
  apply: { stat: string; op: 'add' | 'mul' | 'set'; value: number }[];
}

export type SpriteMode = 'procedural' | 'uploaded';

export interface ContentPack {
  version: number;
  publishedAt: number;
  enemies: Record<string, Partial<EnemyDef>>;
  enemiesAdded: EnemyDef[];
  enemiesRemoved: string[];
  cards: Record<string, Partial<CardDef>>;
  cardsAdded: CardDef[];
  heroes: Record<string, Partial<HeroDef>>;
  heroesAdded: HeroDef[];
  modes: Record<string, Partial<ModeDef>>;
  campaign: CampaignData | null;
  artifacts: Record<string, Partial<ArtifactDef>>;
  drops: Record<string, ArtifactDrop>;
  wheel: WheelDef | null;
  vip: VipDef | null;
  shop: ShopDef | null;
  lottery: LotteryDef | null;
  ach: Record<string, { name?: string; gte?: number }>;
  statuses: Record<string, { name?: string; gte?: number }>;
  matrix: MatrixDef;
  modifiers: ModifierRule[];
  sprites: Record<string, string>;
  spriteMode: Record<string, SpriteMode>;
}

const PUBLISHED = 'neudalen.content.published';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export const BASE_MATRIX = matrixJson as unknown as MatrixDef;
export const BASE_MODIFIERS = modifierJson as unknown as ModifierRule[];
export const ARCHETYPES = archetypeJson as unknown as ArchetypeDef[];
export const RAW_HEROES = heroJson as unknown as RawHero[];
export const BASE_WHEEL = wheelJson as unknown as WheelDef;
export const BASE_VIP = vipJson as unknown as VipDef;
export const BASE_SHOP = shopJson as unknown as ShopDef;
export const BASE_LOTTERY = lotteryJson as unknown as LotteryDef;

export function baseHeroes(): HeroDef[] {
  return RAW_HEROES.map((rh) => resolveHero(rh, ARCHETYPES.find((a) => a.id === rh.archetype)));
}

export function basePack(): ContentPack {
  return {
    version: 0,
    publishedAt: 0,
    enemies: {},
    enemiesAdded: [],
    enemiesRemoved: [],
    cards: {},
    cardsAdded: [],
    heroes: {},
    heroesAdded: [],
    modes: {},
    campaign: null,
    artifacts: {},
    drops: {},
    wheel: null,
    vip: null,
    shop: null,
    lottery: null,
    ach: {},
    statuses: {},
    matrix: JSON.parse(JSON.stringify(BASE_MATRIX)) as MatrixDef,
    modifiers: JSON.parse(JSON.stringify(BASE_MODIFIERS)) as ModifierRule[],
    sprites: {},
    spriteMode: {},
  };
}

export function normalizePack(raw: unknown): ContentPack | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<ContentPack>;
  if (typeof p.version !== 'number' || !p.matrix || !Array.isArray(p.modifiers)) return null;
  const base = basePack();
  return {
    version: p.version,
    publishedAt: p.publishedAt ?? 0,
    enemies: p.enemies ?? base.enemies,
    enemiesAdded: p.enemiesAdded ?? [],
    enemiesRemoved: p.enemiesRemoved ?? [],
    cards: p.cards ?? base.cards,
    cardsAdded: p.cardsAdded ?? [],
    heroes: p.heroes ?? {},
    heroesAdded: p.heroesAdded ?? [],
    modes: p.modes ?? {},
    campaign: p.campaign ?? null,
    artifacts: p.artifacts ?? {},
    drops: p.drops ?? {},
    wheel: p.wheel ?? null,
    vip: p.vip ?? null,
    shop: p.shop ?? null,
    lottery: p.lottery ?? null,
    ach: p.ach ?? {},
    statuses: p.statuses ?? {},
    matrix: p.matrix,
    modifiers: p.modifiers,
    sprites: p.sprites ?? {},
    spriteMode: p.spriteMode ?? {},
  };
}

export function loadPublished(): ContentPack | null {
  const store = ls();
  if (!store) return null;
  try {
    const raw = store.getItem(PUBLISHED);
    if (!raw) return null;
    return normalizePack(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function savePublished(p: ContentPack): boolean {
  const store = ls();
  if (!store) return false;
  try {
    store.setItem(PUBLISHED, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

export function mergeEnemies(base: EnemyDef[], pack: ContentPack | null): EnemyDef[] {
  const removed = new Set(pack?.enemiesRemoved ?? []);
  const out: EnemyDef[] = base
    .filter((e) => !removed.has(e.id))
    .map((e) => {
      const p = pack?.enemies?.[e.id];
      return p ? ({ ...e, ...p } as EnemyDef) : e;
    });
  if (pack?.enemiesAdded) {
    for (const e of pack.enemiesAdded) {
      if (removed.has(e.id)) continue;
      if (!out.some((x) => x.id === e.id)) out.push(e);
    }
  }
  return out;
}

export function mergeCards(base: CardDef[], pack: ContentPack | null): CardDef[] {
  const out: CardDef[] = base.map((c) => {
    const p = pack?.cards?.[c.id];
    return p ? ({ ...c, ...p } as CardDef) : c;
  });
  if (pack?.cardsAdded) {
    for (const c of pack.cardsAdded) if (!out.some((x) => x.id === c.id)) out.push(c);
  }
  return out;
}

export function mergeHeroes(base: HeroDef[], pack: ContentPack | null): HeroDef[] {
  const out: HeroDef[] = base.map((hh) => {
    const p = pack?.heroes?.[hh.id];
    return p ? ({ ...hh, ...p } as HeroDef) : hh;
  });
  if (pack?.heroesAdded) {
    for (const hh of pack.heroesAdded) if (!out.some((x) => x.id === hh.id)) out.push(hh);
  }
  return out;
}

export function mergeModes(base: ModeDef[], pack: ContentPack | null): ModeDef[] {
  return base.map((m) => {
    const p = pack?.modes?.[m.id];
    return p ? ({ ...m, ...p } as ModeDef) : m;
  });
}

export function mergeCampaign(base: CampaignData, pack: ContentPack | null): CampaignData {
  return pack?.campaign ?? base;
}

export function mergeArtifacts(base: ArtifactDef[], pack: ContentPack | null): ArtifactDef[] {
  return base.map((a) => {
    const p = pack?.artifacts?.[a.id];
    return p ? ({ ...a, ...p } as ArtifactDef) : a;
  });
}

export function mergeWheel(base: WheelDef, pack: ContentPack | null): WheelDef {
  return pack?.wheel ?? base;
}

export function mergeVip(base: VipDef, pack: ContentPack | null): VipDef {
  return pack?.vip ?? base;
}

export function mergeShop(base: ShopDef, pack: ContentPack | null): ShopDef {
  return pack?.shop ?? base;
}

export function mergeLottery(base: LotteryDef, pack: ContentPack | null): LotteryDef {
  return pack?.lottery ?? base;
}
