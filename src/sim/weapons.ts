import raw from '../content/weapons.json';
import type { CardDef, HeroDef, WeaponDef, WeaponKind } from './types';

const KEY = 'neudalen.weapons.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

const BASE = raw as unknown as WeaponDef[];

export interface WeaponOverride {
  name?: string;
  dmgMul?: number;
  rateMul?: number;
  rangeMul?: number;
  targets?: number;
  chain?: number;
  anim?: { color?: string; swingMs?: number; radius?: number; thickness?: number };
  lore?: [string, string];
}

export function loadWeaponOverrides(): Record<string, WeaponOverride> {
  const store = ls();
  if (!store) return {};
  try {
    const s = store.getItem(KEY);
    if (!s) return {};
    const p = JSON.parse(s) as unknown;
    return p && typeof p === 'object' ? (p as Record<string, WeaponOverride>) : {};
  } catch {
    return {};
  }
}

export function saveWeaponOverrides(map: Record<string, WeaponOverride>): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(map));
  } catch {
    /* канал недоступен */
  }
}

function apply(o: WeaponOverride | undefined, base: WeaponDef): WeaponDef {
  if (!o) return base;
  return {
    ...base,
    name: o.name ?? base.name,
    dmgMul: typeof o.dmgMul === 'number' ? o.dmgMul : base.dmgMul,
    rateMul: typeof o.rateMul === 'number' ? o.rateMul : base.rateMul,
    rangeMul: typeof o.rangeMul === 'number' ? o.rangeMul : base.rangeMul,
    targets: typeof o.targets === 'number' ? o.targets : base.targets,
    chain: typeof o.chain === 'number' ? o.chain : base.chain,
    lore: o.lore ?? base.lore,
    anim: {
      ...base.anim,
      color: o.anim?.color ?? base.anim.color,
      swingMs: typeof o.anim?.swingMs === 'number' ? o.anim.swingMs : base.anim.swingMs,
      radius: typeof o.anim?.radius === 'number' ? o.anim.radius : base.anim.radius,
      thickness: typeof o.anim?.thickness === 'number' ? o.anim.thickness : base.anim.thickness,
    },
  };
}

export const WEAPONS: WeaponDef[] = BASE.map((w) => apply(loadWeaponOverrides()[w.id], w));
export const WEAPON_BY_ID = new Map<string, WeaponDef>(WEAPONS.map((w) => [w.id, w]));

export function weaponForArchetype(archetype: string): WeaponDef {
  const list = WEAPONS.filter((w) => w.archetype === archetype && w.rarity === 'common');
  return list[0] ?? WEAPONS[0]!;
}

export function weaponForHero(hero: HeroDef | null): WeaponDef {
  if (hero?.weaponId && WEAPON_BY_ID.has(hero.weaponId)) return WEAPON_BY_ID.get(hero.weaponId)!;
  if (!hero) return WEAPONS[0]!;
  return weaponForArchetype(hero.archetype);
}

export function weaponForCard(card: CardDef | null): WeaponDef | null {
  if (!card?.weaponId) return null;
  return WEAPON_BY_ID.get(card.weaponId) ?? null;
}

export interface Resonance {
  active: boolean;
  mul: number;
  chain: number;
  note: string;
}

export function resonance(weapon: WeaponDef, families: string[]): Resonance {
  const hit = weapon.resonanceTags.find((t) => families.includes(t));
  if (!hit) return { active: false, mul: 1, chain: 0, note: '' };
  return { active: true, mul: 1.08, chain: 1, note: `резонанс · ${hit}` };
}

/**
 * Реальная дальность удара в юнитах арены.
 * Базовая дальность носителя (240) масштабируется до 110–190 юнитов:
 * это примерно 6–10 корпусов героя, а не треть экрана.
 */
export function weaponRange(baseRange: number, w: WeaponDef): number {
  const raw2 = 34 + baseRange * 0.3 * w.rangeMul;
  return Math.round(Math.max(90, Math.min(190, raw2)));
}

export function weaponRate(base: number, w: WeaponDef): number {
  return base * w.rateMul;
}

export function weaponKindLabel(k: WeaponKind): string {
  if (k === 'arc') return 'дуга';
  if (k === 'thrust') return 'выпад';
  if (k === 'beam') return 'луч';
  if (k === 'orbit') return 'орбита';
  if (k === 'chain') return 'цепь';
  return 'залп';
}

export function weaponGlyph(w: WeaponDef): string {
  if (w.kind === 'beam') return '│';
  if (w.kind === 'arc') return '⌐';
  if (w.kind === 'orbit') return '◎';
  if (w.kind === 'chain') return '⌇';
  if (w.kind === 'thrust') return '↗';
  return '⁘';
}

export function validateWeapons(): string[] {
  const errs: string[] = [];
  const seen = new Set<string>();
  for (const w of WEAPONS) {
    if (seen.has(w.id)) errs.push(`дубль оружия: ${w.id}`);
    seen.add(w.id);
    if (w.dmgMul <= 0) errs.push(`оружие ${w.id}: урон ≤ 0`);
    if (w.rateMul <= 0) errs.push(`оружие ${w.id}: частота ≤ 0`);
    if (w.targets < 1) errs.push(`оружие ${w.id}: целей меньше одной`);
    if (w.anim.swingMs < 60) errs.push(`оружие ${w.id}: анимация короче 60 мс`);
    if (w.lore.length !== 2) errs.push(`оружие ${w.id}: нужно две строки лора`);
  }
  const archetypes = [
    'scan', 'inject', 'overclock', 'guard', 'courier',
    'dispatch', 'crypt', 'salvage', 'resonate', 'archive',
  ];
  for (const a of archetypes) {
    if (!WEAPONS.some((w) => w.archetype === a)) errs.push(`архетип ${a} без оружия`);
  }
  return errs;
}
