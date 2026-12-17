import type { ModOp, StatKey } from './types';

export type Stats = Record<StatKey, number>;

export const STAT_BOUNDS: Record<StatKey, { min: number; max: number }> = {
  hp: { min: 1, max: 5000 },
  speed: { min: 20, max: 400 },
  dmg: { min: 1, max: 2000 },
  rate: { min: 0.2, max: 8 },
  area: { min: 0.5, max: 6 },
  range: { min: 60, max: 900 },
  crit: { min: 0, max: 0.75 },
  pickup: { min: 30, max: 400 },
  armor: { min: 0, max: 0.85 },
  luck: { min: -50, max: 100 },
  mass: { min: 5, max: 400 },
  regen: { min: 0, max: 50 },
};

export const BASE_STATS: Stats = {
  hp: 100, speed: 150, dmg: 14, rate: 1.6, area: 1, range: 240,
  crit: 0.05, pickup: 90, armor: 0, luck: 0, mass: 50, regen: 0,
};

const KEYS = Object.keys(BASE_STATS) as StatKey[];

export function resolveStats(base: Stats, ops: ModOp[]): Stats {
  const out: Stats = { ...base };
  for (const o of ops) if (o.op === 'add') out[o.stat] = out[o.stat] + o.value;
  for (const o of ops) if (o.op === 'mul') out[o.stat] = out[o.stat] * o.value;
  for (const k of KEYS) {
    const b = STAT_BOUNDS[k];
    out[k] = Math.min(b.max, Math.max(b.min, out[k]));
  }
  return out;
}
