import enemyJson from '../content/enemies.json';
import cardJson from '../content/cards.json';
import modeJson from '../content/modes.json';
import mutatorJson from '../content/mutators.json';
import type { CardDef, EnemyDef, ModeDef, MutatorDef } from './types';

export const ENEMIES = enemyJson as unknown as EnemyDef[];
export const CARDS = cardJson as unknown as CardDef[];
export const MODES = modeJson as unknown as ModeDef[];
export const MUTATORS = mutatorJson as unknown as MutatorDef[];

export const ENEMY_BY_ID = new Map<string, EnemyDef>(ENEMIES.map((e) => [e.id, e]));
export const CARD_BY_ID = new Map<string, CardDef>(CARDS.map((c) => [c.id, c]));
export const MODE_BY_ID = new Map<string, ModeDef>(MODES.map((m) => [m.id, m]));

export function validateContent(): string[] {
  const errs: string[] = [];
  const seen = new Set<string>();

  for (const e of ENEMIES) {
    if (seen.has(e.id)) errs.push(`дубль id сущности: ${e.id}`);
    seen.add(e.id);
    if (e.hp <= 0 || e.speed < 0 || e.radius <= 0) errs.push(`битые характеристики: ${e.id}`);
    if (!Array.isArray(e.tags)) errs.push(`нет тегов: ${e.id}`);
  }

  for (const c of CARDS) {
    if (seen.has(c.id)) errs.push(`дубль id сущности: ${c.id}`);
    seen.add(c.id);
    if (c.stack < 1) errs.push(`stack < 1: ${c.id}`);
    for (const o of c.ops) {
      if (!(o.stat in { hp: 1, speed: 1, dmg: 1, rate: 1, area: 1, range: 1, crit: 1, pickup: 1, armor: 1, luck: 1, mass: 1, regen: 1 })) {
        errs.push(`неизвестный стат ${String(o.stat)} в ${c.id}`);
      }
      if (!Number.isFinite(o.value)) errs.push(`нечисловое значение в ${c.id}`);
    }
  }

  for (const m of MODES) {
    if (m.enemyPool.length === 0) errs.push(`пустой пул врагов: ${m.id}`);
    for (const id of m.enemyPool) if (!ENEMY_BY_ID.has(id)) errs.push(`ссылка на несуществующего врага ${id} в режиме ${m.id}`);
    if (m.winSec > m.durationSec) errs.push(`winSec > durationSec: ${m.id}`);
  }

  for (const mu of MUTATORS) {
    if (!Number.isFinite(mu.hpMul) || mu.hpMul <= 0) errs.push(`битый hpMul: ${mu.id}`);
  }

  return errs;
}
