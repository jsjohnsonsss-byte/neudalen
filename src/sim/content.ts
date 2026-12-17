import enemyJson from '../content/enemies.json';
import cardJson from '../content/cards.json';
import modeJson from '../content/modes.json';
import mutatorJson from '../content/mutators.json';
import { loadPublished, mergeCards, mergeEnemies } from '../content/runtime';
import type { CardDef, EnemyDef, ModeDef, MutatorDef } from './types';

export const BASE_ENEMIES = enemyJson as unknown as EnemyDef[];
export const BASE_CARDS = cardJson as unknown as CardDef[];
export const MODES = modeJson as unknown as ModeDef[];
export const MUTATORS = mutatorJson as unknown as MutatorDef[];

export const PACK = loadPublished();
export const CONTENT_VERSION = PACK?.version ?? 0;

export const ENEMIES = mergeEnemies(BASE_ENEMIES, PACK);
export const CARDS = mergeCards(BASE_CARDS, PACK);

export const ENEMY_BY_ID = new Map<string, EnemyDef>(ENEMIES.map((e) => [e.id, e]));
export const CARD_BY_ID = new Map<string, CardDef>(CARDS.map((c) => [c.id, c]));
export const MODE_BY_ID = new Map<string, ModeDef>(MODES.map((m) => [m.id, m]));

const STAT_KEYS = new Set([
  'hp', 'speed', 'dmg', 'rate', 'area', 'range',
  'crit', 'pickup', 'armor', 'luck', 'mass', 'regen',
]);

export function validateContent(): string[] {
  const errs: string[] = [];
  const seen = new Set<string>();

  for (const e of ENEMIES) {
    if (seen.has(e.id)) errs.push(`дубль id сущности: ${e.id}`);
    seen.add(e.id);
    if (!e.hp || e.hp <= 0) errs.push(`битые характеристики: ${e.id}`);
    if (e.speed < 0) errs.push(`скорость < 0: ${e.id}`);
    if (!e.radius || e.radius <= 0) errs.push(`радиус <= 0: ${e.id}`);
    if (!Array.isArray(e.tags)) errs.push(`нет тегов: ${e.id}`);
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
  }

  for (const mu of MUTATORS) {
    if (!Number.isFinite(mu.hpMul) || mu.hpMul <= 0) errs.push(`битый hpMul: ${mu.id}`);
  }

  return errs;
}
