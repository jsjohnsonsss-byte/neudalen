import type { BehaviorId } from './types';

export interface BehaviorDef {
  id: BehaviorId;
  speedMul: number;
  keepDist: number;
  aggro: number;
  dash?: { windupMs: number; burstMs: number; speedMul: number; cdMs: number };
  hop?: { periodMs: number; onMs: number };
  shot?: { range: number; cdMs: number; speed: number; dmgMul: number };
  spawnOnDeath?: { count: number; hpMul: number };
}

export const BEHAVIORS: BehaviorDef[] = [
  { id: 'seek_direct', speedMul: 1, keepDist: 0, aggro: 9999 },
  { id: 'seek_slow', speedMul: 0.85, keepDist: 0, aggro: 9999 },
  {
    id: 'dash_burst',
    speedMul: 0.6,
    keepDist: 0,
    aggro: 9999,
    dash: { windupMs: 420, burstMs: 260, speedMul: 3.2, cdMs: 2200 },
  },
  { id: 'hop', speedMul: 1.1, keepDist: 0, aggro: 9999, hop: { periodMs: 900, onMs: 520 } },
  { id: 'patrol', speedMul: 0.9, keepDist: 0, aggro: 520 },
  {
    id: 'turret',
    speedMul: 0,
    keepDist: 0,
    aggro: 9999,
    shot: { range: 340, cdMs: 1400, speed: 300, dmgMul: 0.9 },
  },
  { id: 'ambush', speedMul: 0.25, keepDist: 0, aggro: 300 },
  {
    id: 'kite',
    speedMul: 0.9,
    keepDist: 220,
    aggro: 9999,
    shot: { range: 320, cdMs: 1800, speed: 280, dmgMul: 0.8 },
  },
  { id: 'hazard', speedMul: 0.35, keepDist: 0, aggro: 9999 },
  { id: 'support', speedMul: 0.8, keepDist: 200, aggro: 9999 },
  {
    id: 'spawner',
    speedMul: 0.5,
    keepDist: 240,
    aggro: 9999,
    spawnOnDeath: { count: 2, hpMul: 0.4 },
  },
  {
    id: 'splitter',
    speedMul: 1,
    keepDist: 0,
    aggro: 9999,
    spawnOnDeath: { count: 2, hpMul: 0.45 },
  },
];

export const BEHAVIOR_BY_ID = new Map<string, BehaviorDef>(BEHAVIORS.map((b) => [b.id, b]));

export const DEFAULT_BEHAVIOR: BehaviorDef = BEHAVIOR_BY_ID.get('seek_direct')!;
