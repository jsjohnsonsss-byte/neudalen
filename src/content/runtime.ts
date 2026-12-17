import type { CardDef, EnemyDef } from '../sim/types';
import matrixJson from './matrix.json';
import modifierJson from './modifiers.json';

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
  cards: Record<string, Partial<CardDef>>;
  cardsAdded: CardDef[];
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

export function basePack(): ContentPack {
  return {
    version: 0,
    publishedAt: 0,
    enemies: {},
    enemiesAdded: [],
    cards: {},
    cardsAdded: [],
    matrix: JSON.parse(JSON.stringify(BASE_MATRIX)) as MatrixDef,
    modifiers: JSON.parse(JSON.stringify(BASE_MODIFIERS)) as ModifierRule[],
    sprites: {},
    spriteMode: {},
  };
}

export function loadPublished(): ContentPack | null {
  const store = ls();
  if (!store) return null;
  try {
    const raw = store.getItem(PUBLISHED);
    if (!raw) return null;
    const p = JSON.parse(raw) as ContentPack;
    if (!p || typeof p.version !== 'number' || !p.matrix || !Array.isArray(p.modifiers)) return null;
    return p;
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

export function clearPublished(): void {
  ls()?.removeItem(PUBLISHED);
}

export function mergeEnemies(base: EnemyDef[], pack: ContentPack | null): EnemyDef[] {
  const out: EnemyDef[] = base.map((e) => {
    const p = pack?.enemies?.[e.id];
    return p ? ({ ...e, ...p } as EnemyDef) : e;
  });
  if (pack?.enemiesAdded) {
    for (const e of pack.enemiesAdded) {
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
    for (const c of pack.cardsAdded) {
      if (!out.some((x) => x.id === c.id)) out.push(c);
    }
  }
  return out;
}
