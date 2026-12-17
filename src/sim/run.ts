import { streams, type Streams } from './rng';
import { computeHit, tierWeight, CRIT_MUL } from './combat';
import { resolveStats, BASE_STATS, type Stats } from './stats';
import { ENEMY_BY_ID, MODE_BY_ID, MODES, MUTATORS, CARDS } from './content';
import { buildOffers } from './draft';
import { BEHAVIOR_BY_ID, DEFAULT_BEHAVIOR, type BehaviorDef } from './behavior';
import type { CardDef, EnemyDef, ModOp, MutatorDef } from './types';

export interface Enemy {
  uid: number;
  def: EnemyDef;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  bornMs: number;
  hitCd: number;
  status: { burnMs: number; burnValue: number } | null;
  behavior: BehaviorDef;
  windup: number;
  burst: number;
  dashCd: number;
  hopT: number;
  shotCd: number;
}

export interface Bullet {
  uid: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  lifeMs: number;
}

export interface Pickup {
  uid: number;
  x: number;
  y: number;
  bits: number;
  bornMs: number;
}

export interface Input {
  mx: number;
  my: number;
}

export interface TimelinePoint {
  t: number;
  score: number;
  hp: number;
}

export type RunStatus = 'running' | 'dead' | 'won';

export interface RunState {
  seed: number;
  modeId: string;
  t: number;
  status: RunStatus;
  arena: { w: number; h: number };
  player: { x: number; y: number; hp: number; stats: Stats; atkCd: number };
  enemies: Enemy[];
  bullets: Bullet[];
  pickups: Pickup[];
  nextUid: number;
  kills: number;
  bits: number;
  score: number;
  level: number;
  xp: number;
  xpNeed: number;
  taken: Record<string, number>;
  lastRun: Record<string, number>;
  dryDrafts: number;
  offers: CardDef[] | null;
  rerollsLeft: number;
  mutator: MutatorDef | null;
  statusOnHit: { chance: number; value: number; durationMs: number } | null;
  timeline: TimelinePoint[];
  spawnAcc: number;
  lastTimelineAt: number;
  rng: Streams;
}

const ARENA_W = 720;
const ARENA_H = 1280;

function rateAt(curve: [number, number][], t: number): number {
  if (curve.length === 0) return 0;
  const first = curve[0]!;
  if (t <= first[0]) return first[1];
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1]!;
    const b = curve[i]!;
    if (t <= b[0]) {
      const k = (t - a[0]) / Math.max(1, b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * k;
    }
  }
  return curve[curve.length - 1]![1];
}

export function createRun(
  seed: number,
  modeId: string,
  opts?: { mutatorId?: string; lastRun?: Record<string, number> }
): RunState {
  const mode = MODE_BY_ID.get(modeId) ?? MODES[0]!;
  const rng = streams(seed);
  let mutator: MutatorDef | null = null;
  if (opts?.mutatorId) mutator = MUTATORS.find((m) => m.id === opts.mutatorId) ?? null;
  else if (rng.spawn.chance(mode.mutatorChance)) mutator = rng.spawn.pick(MUTATORS);

  const stats = resolveStats(BASE_STATS, []);

  return {
    seed,
    modeId: mode.id,
    t: 0,
    status: 'running',
    arena: { w: ARENA_W, h: ARENA_H },
    player: { x: ARENA_W / 2, y: ARENA_H - 200, hp: stats.hp, stats, atkCd: 0 },
    enemies: [],
    bullets: [],
    pickups: [],
    nextUid: 1,
    kills: 0,
    bits: 0,
    score: 0,
    level: 1,
    xp: 0,
    xpNeed: 24,
    taken: {},
    lastRun: opts?.lastRun ?? {},
    dryDrafts: 0,
    offers: null,
    rerollsLeft: 2,
    mutator,
    statusOnHit: null,
    timeline: [],
    spawnAcc: 0,
    lastTimelineAt: 0,
    rng,
  };
}

function collectOps(cards: Record<string, number>): ModOp[] {
  const ops: ModOp[] = [];
  for (const [id, n] of Object.entries(cards)) {
    const def = CARDS.find((c) => c.id === id);
    if (!def) continue;
    for (let i = 0; i < n; i++) for (const o of def.ops) ops.push(o);
  }
  return ops;
}

export function recomputeStats(s: RunState): void {
  const ops = collectOps(s.taken);
  const prevMax = s.player.stats.hp;
  s.player.stats = resolveStats(BASE_STATS, ops);
  const diff = s.player.stats.hp - prevMax;
  s.player.hp = Math.min(s.player.stats.hp, s.player.hp + Math.max(0, diff));
}

export function pickCard(s: RunState, index: number): void {
  if (!s.offers) return;
  const card = s.offers[index];
  if (!card) return;
  s.taken[card.id] = (s.taken[card.id] ?? 0) + 1;
  if (card.statusOnHit) {
    s.statusOnHit = {
      chance: card.statusOnHit.chance,
      value: card.statusOnHit.value,
      durationMs: card.statusOnHit.durationMs,
    };
  }
  recomputeStats(s);
  s.offers = null;
  s.dryDrafts = 0;
}

export function rerollOffers(s: RunState): boolean {
  if (!s.offers) return false;
  if (s.rerollsLeft <= 0) return false;
  s.rerollsLeft -= 1;
  s.offers = buildOffers(CARDS, draftCtx(s), s.rng.draft);
  return true;
}

function draftCtx(s: RunState) {
  return {
    level: s.level,
    taken: s.taken,
    lastRun: s.lastRun,
    dryDrafts: s.dryDrafts,
    mainTag: 'weapon',
    luck: s.player.stats.luck,
    weights: s.mutator?.weightMul ?? {},
  };
}

function spawnEnemyAt(s: RunState, defId: string, x: number, y: number, hpMul: number): void {
  const def = ENEMY_BY_ID.get(defId);
  if (!def) return;
  const hp = Math.max(1, Math.round(def.hp * hpMul));
  s.enemies.push({
    uid: s.nextUid++,
    def,
    x,
    y,
    hp,
    maxHp: hp,
    bornMs: s.t * 1000,
    hitCd: 0,
    status: null,
    behavior: BEHAVIOR_BY_ID.get(def.behavior ?? 'seek_direct') ?? DEFAULT_BEHAVIOR,
    windup: 0,
    burst: 0,
    dashCd: 800,
    hopT: 0,
    shotCd: 600,
  });
}

function spawnEnemy(s: RunState): void {
  const mode = MODE_BY_ID.get(s.modeId);
  if (!mode) return;
  const id = s.rng.spawn.pick(mode.enemyPool);
  const side = s.rng.spawn.int(0, 3);
  const m = 40;
  let x = 0;
  let y = 0;
  if (side === 0) { x = s.rng.spawn.range(0, ARENA_W); y = -m; }
  else if (side === 1) { x = ARENA_W + m; y = s.rng.spawn.range(0, ARENA_H); }
  else if (side === 2) { x = s.rng.spawn.range(0, ARENA_W); y = ARENA_H + m; }
  else { x = -m; y = s.rng.spawn.range(0, ARENA_H); }

  const hpMul = (s.mutator?.hpMul ?? 1) * (1 + 0.12 * Math.floor(s.t / 30));
  spawnEnemyAt(s, id, x, y, hpMul);
}

function moveEnemy(e: Enemy, s: RunState, dt: number, dtMs: number): void {
  const b = e.behavior;
  const baseSpeed = e.def.speed * b.speedMul * (s.mutator?.speedMul ?? 1);
  const dx = s.player.x - e.x;
  const dy = s.player.y - e.y;
  const d = Math.hypot(dx, dy) || 0.0001;
  const ux = dx / d;
  const uy = dy / d;

  if (b.hop) {
    e.hopT = (e.hopT + dtMs) % (b.hop.periodMs * 2);
    if (e.hopT > b.hop.onMs) return;
  }

  if (b.dash) {
    if (e.burst > 0) {
      e.burst -= dtMs;
      const sp = baseSpeed * b.dash.speedMul;
      e.x += ux * sp * dt;
      e.y += uy * sp * dt;
      return;
    }
    if (e.windup > 0) {
      e.windup -= dtMs;
      if (e.windup <= 0) {
        e.burst = b.dash.burstMs;
        e.dashCd = b.dash.cdMs;
      }
      return;
    }
    e.dashCd -= dtMs;
    if (e.dashCd <= 0 && d < 420) {
      e.windup = b.dash.windupMs;
      return;
    }
  }

  if (b.shot && d < b.shot.range) {
    if (e.shotCd <= 0) {
      e.shotCd = b.shot.cdMs;
      s.bullets.push({
        uid: s.nextUid++,
        x: e.x,
        y: e.y,
        vx: ux * b.shot.speed,
        vy: uy * b.shot.speed,
        dmg: Math.max(1, Math.round(e.def.dmg * b.shot.dmgMul * 0.6)),
        lifeMs: 3000,
      });
    } else {
      e.shotCd -= dtMs;
    }
  }

  if (b.keepDist > 0) {
    if (d < b.keepDist) {
      e.x -= ux * baseSpeed * dt;
      e.y -= uy * baseSpeed * dt;
      return;
    }
    if (d > b.keepDist + 60) {
      e.x += ux * baseSpeed * dt;
      e.y += uy * baseSpeed * dt;
      return;
    }
    e.x += -uy * baseSpeed * dt * 0.5;
    e.y += ux * baseSpeed * dt * 0.5;
    return;
  }

  if (d < b.aggro) {
    e.x += ux * baseSpeed * dt;
    e.y += uy * baseSpeed * dt;
  } else {
    e.x += Math.cos(e.uid + s.t) * baseSpeed * dt * 0.4;
    e.y += Math.sin(e.uid * 2 + s.t) * baseSpeed * dt * 0.4;
  }
}

export function stepRun(s: RunState, input: Input, dtMs: number): void {
  if (s.status !== 'running' || s.offers) return;

  const dt = dtMs / 1000;
  const mode = MODE_BY_ID.get(s.modeId);
  if (!mode) return;

  s.t += dt;

  const sp = s.player.stats.speed;
  s.player.x = Math.max(30, Math.min(ARENA_W - 30, s.player.x + input.mx * sp * dt));
  s.player.y = Math.max(30, Math.min(ARENA_H - 30, s.player.y + input.my * sp * dt));

  s.spawnAcc += rateAt(mode.spawnCurve, s.t) * dt;
  while (s.spawnAcc >= 1) {
    s.spawnAcc -= 1;
    if (s.enemies.length < mode.maxConcurrent) spawnEnemy(s);
  }

  s.player.atkCd -= dt;
  if (s.player.atkCd <= 0) {
    let best: Enemy | null = null;
    let bestD = Infinity;
    for (const e of s.enemies) {
      const d = Math.hypot(e.x - s.player.x, e.y - s.player.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    if (best && bestD <= s.player.stats.range) {
      const hit = computeHit(
        {
          dmg: s.player.stats.dmg,
          critChance: s.player.stats.crit,
          critMul: CRIT_MUL,
          armor: 0,
          elementMul: 1,
        },
        s.rng.crit.f()
      );
      best.hp -= hit.amount;
      if (s.statusOnHit && s.rng.crit.chance(s.statusOnHit.chance)) {
        best.status = { burnMs: s.statusOnHit.durationMs, burnValue: s.statusOnHit.value };
      }
      s.player.atkCd = 1 / s.player.stats.rate;
    } else {
      s.player.atkCd = 0.15;
    }
  }

  for (const e of s.enemies) {
    if (e.status && e.status.burnMs > 0) {
      e.status.burnMs -= dtMs;
      e.hp -= e.status.burnValue * dt;
      if (e.status.burnMs <= 0) e.status = null;
    }

    moveEnemy(e, s, dt, dtMs);

    const d = Math.hypot(s.player.x - e.x, s.player.y - e.y) || 0.0001;
    e.hitCd -= dt;
    if (d < e.def.radius + 18 && e.hitCd <= 0 && e.def.dmg > 0) {
      const hit = computeHit(
        {
          dmg: e.def.dmg,
          critChance: 0,
          critMul: 1,
          armor: s.player.stats.armor,
          elementMul: 1,
        },
        1
      );
      s.player.hp -= hit.amount;
      e.hitCd = 0.8;
    }
  }

  for (let i = s.bullets.length - 1; i >= 0; i--) {
    const b = s.bullets[i]!;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.lifeMs -= dtMs;
    const d = Math.hypot(s.player.x - b.x, s.player.y - b.y);
    if (d < 16) {
      const hit = computeHit(
        {
          dmg: b.dmg,
          critChance: 0,
          critMul: 1,
          armor: s.player.stats.armor,
          elementMul: 1,
        },
        1
      );
      s.player.hp -= hit.amount;
      s.bullets.splice(i, 1);
      continue;
    }
    if (b.lifeMs <= 0 || b.x < -60 || b.y < -60 || b.x > ARENA_W + 60 || b.y > ARENA_H + 60) {
      s.bullets.splice(i, 1);
    }
  }

  for (let i = s.enemies.length - 1; i >= 0; i--) {
    const e = s.enemies[i]!;
    if (e.hp > 0) continue;

    s.kills += 1;
    s.score += tierWeight(e.def.tier);
    s.xp += e.def.xp;
    s.pickups.push({ uid: s.nextUid++, x: e.x, y: e.y, bits: e.def.bits, bornMs: s.t * 1000 });

    const spawn = e.behavior.spawnOnDeath;
    if (spawn && s.enemies.length < mode.maxConcurrent) {
      for (let k = 0; k < spawn.count; k++) {
        spawnEnemyAt(
          s,
          e.def.id,
          e.x + (k === 0 ? -14 : 14),
          e.y + 8,
          spawn.hpMul
        );
      }
    }
    s.enemies.splice(i, 1);
  }

  const pk = s.player.stats.pickup;
  for (let i = s.pickups.length - 1; i >= 0; i--) {
    const p = s.pickups[i]!;
    const d = Math.hypot(p.x - s.player.x, p.y - s.player.y);
    if (d < pk) {
      s.bits += p.bits;
      s.pickups.splice(i, 1);
    } else if (d < pk * 4) {
      p.x += ((s.player.x - p.x) / d) * 260 * dt;
      p.y += ((s.player.y - p.y) / d) * 260 * dt;
    }
  }

  while (s.xp >= s.xpNeed) {
    s.xp -= s.xpNeed;
    s.level += 1;
    s.xpNeed = 14 + 10 * s.level;
    s.rerollsLeft = 2;
    s.offers = buildOffers(CARDS, draftCtx(s), s.rng.draft);
    if (s.offers.length === 0) {
      s.offers = null;
      s.dryDrafts += 1;
    }
    break;
  }

  if (s.t - s.lastTimelineAt >= 10) {
    s.lastTimelineAt = s.t;
    s.timeline.push({ t: Math.round(s.t), score: s.score, hp: Math.round(s.player.hp) });
  }

  if (s.player.hp <= 0) {
    s.player.hp = 0;
    s.status = 'dead';
    return;
  }

  if (s.t >= mode.winSec) s.status = 'won';
}

export interface RunResult {
  score: number;
  bits: number;
  kills: number;
  level: number;
  seconds: number;
  status: RunStatus;
  timeline: TimelinePoint[];
  mutator: string | null;
}

export function runResult(s: RunState): RunResult {
  const mode = MODE_BY_ID.get(s.modeId);
  return {
    score: Math.round(s.score * (mode?.modeMult ?? 1)),
    bits: s.bits,
    kills: s.kills,
    level: s.level,
    seconds: Math.round(s.t),
    status: s.status,
    timeline: s.timeline,
    mutator: s.mutator?.id ?? null,
  };
}

export function snapshotHash(s: RunState): string {
  let h = 2166136261 >>> 0;
  const push = (v: number): void => {
    h ^= Math.round(v * 1000) >>> 0;
    h = Math.imul(h, 16777619) >>> 0;
  };
  push(s.t);
  push(s.score);
  push(s.kills);
  push(s.player.hp);
  for (const e of s.enemies) { push(e.x); push(e.y); push(e.hp); }
  for (const b of s.bullets) { push(b.x); push(b.y); }
  return (h >>> 0).toString(16);
}
