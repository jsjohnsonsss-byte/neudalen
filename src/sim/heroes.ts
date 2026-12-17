import type { ActiveDef, ArchetypeDef, HeroDef, HeroStats, RigParams, StatKey } from './types';
import { STAT_BOUNDS } from './stats';

const KEYS: StatKey[] = [
  'hp', 'speed', 'dmg', 'rate', 'area', 'range',
  'crit', 'pickup', 'armor', 'luck', 'mass', 'regen',
];

export interface RawHero {
  id: string;
  name: string;
  archetype: string;
  index: number;
  rarity: HeroDef['rarity'];
  unlock: HeroDef['unlock'];
  tag: string;
  mul: Partial<Record<StatKey, number>>;
  passive: HeroDef['passive'];
  activeId: string;
  startItem: string;
  rig: RigParams;
  lore: [string, string];
}

function clampStat(k: StatKey, v: number): number {
  const b = STAT_BOUNDS[k];
  const rounded = k === 'rate' || k === 'area' || k === 'crit' || k === 'armor' ? Number(v.toFixed(3)) : Math.round(v);
  return Math.min(b.max, Math.max(b.min, rounded));
}

export function resolveHero(raw: RawHero, arch: ArchetypeDef | undefined): HeroDef {
  const base: HeroStats = arch
    ? { ...arch.stats }
    : { hp: 100, speed: 150, dmg: 12, rate: 1.6, area: 1, range: 240, crit: 0.05, pickup: 90, armor: 0, luck: 0, mass: 50, regen: 0 };

  const stats = { ...base };
  for (const k of KEYS) {
    const m = raw.mul[k];
    if (typeof m === 'number' && Number.isFinite(m) && m > 0) {
      stats[k] = clampStat(k, base[k] * m);
    }
  }

  return {
    id: raw.id,
    name: raw.name,
    archetype: raw.archetype,
    index: raw.index,
    rarity: raw.rarity,
    unlock: raw.unlock,
    tag: raw.tag,
    mul: raw.mul,
    stats,
    passive: raw.passive,
    activeId: raw.activeId,
    startItem: raw.startItem,
    rig: raw.rig,
    lore: raw.lore,
  };
}

export function heroPower(s: HeroStats): number {
  return (
    s.hp * 0.4 +
    s.speed * 0.3 +
    s.dmg * 2 +
    s.rate * 8 +
    s.area * 10 +
    s.range * 0.12 +
    s.crit * 80 +
    s.pickup * 0.05 +
    s.armor * 60 +
    s.luck * 0.5 +
    s.mass * 0.1 +
    s.regen * 2
  );
}

export function pickActive(list: Map<string, ActiveDef>, id: string): ActiveDef | null {
  return list.get(id) ?? null;
}
