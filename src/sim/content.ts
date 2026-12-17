import enemyJson from '../content/enemies.json';
import cardJson from '../content/cards.json';
import modeJson from '../content/modes.json';
import mutatorJson from '../content/mutators.json';
import bossJson from '../content/bosses.json';
import attackJson from '../content/attacks.json';
import { loadPublished, mergeCards, mergeEnemies } from '../content/runtime';
import { buildCodex } from './codex';
import type { AttackDef, BossDef, CardDef, CodexEntry, EnemyDef, ModeDef, MutatorDef } from './types';

export const BASE_ENEMIES = enemyJson as unknown as EnemyDef[];
export const BASE_CARDS = cardJson as unknown as CardDef[];
export const MODES = modeJson as unknown as ModeDef[];
export const MUTATORS = mutatorJson as unknown as MutatorDef[];
export const BOSSES = bossJson as unknown as BossDef[];
export const ATTACKS = attackJson as unknown as AttackDef[];

export const PACK = loadPublished();
export const CONTENT_VERSION = PACK?.version ?? 0;

export const ENEMIES = mergeEnemies(BASE_ENEMIES, PACK);
export const CARDS = mergeCards(BASE_CARDS, PACK);
export const CODEX: CodexEntry[] = buildCodex(ENEMIES, BOSSES);

export const ENEMY_BY_ID = new Map<string, EnemyDef>(ENEMIES.map((e) => [e.id, e]));
export const CARD_BY_ID = new Map<string, CardDef>(CARDS.map((c) => [c.id, c]));
export const MODE_BY_ID = new Map<string, ModeDef>(MODES.map((m) => [m.id, m]));
export const BOSS_BY_ID = new Map<string, BossDef>(BOSSES.map((b) => [b.id, b]));
export const ATTACK_BY_ID = new Map<string, AttackDef>(ATTACKS.map((a) => [a.id, a]));
export const CODEX_BY_ID = new Map<string, CodexEntry>(CODEX.map((c) => [c.id, c]));

const STAT_KEYS = new Set([
  'hp', 'speed', 'dmg', 'rate', 'area', 'range',
  'crit', 'pickup', 'armor', 'luck', 'mass', 'regen',
]);

const BEHAVIOR_IDS = new Set([
  'seek_direct', 'seek_slow', 'dash_burst', 'hop', 'patrol',
  'turret', 'ambush', 'kite', 'hazard', 'support', 'spawner', 'splitter',
]);

const ARENA_MODS = new Set(['flicker', 'shrink', 'ice', 'reverse', 'deform', 'clean', 'dark']);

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

  return errs;
}
