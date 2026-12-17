import { streams, type Streams } from './rng';
import { computeHit, tierWeight, CRIT_MUL } from './combat';
import { resolveStats, BASE_STATS, type Stats } from './stats';
import {
  ACTIVE_BY_ID, BOSS_BY_ID, CARD_BY_ID, ENEMY_BY_ID, HERO_BY_ID,
  MODE_BY_ID, MODES, MUTATORS, CARDS, defaultHeroId,
} from './content';
import { buildOffers } from './draft';
import { BEHAVIOR_BY_ID, DEFAULT_BEHAVIOR, type BehaviorDef } from './behavior';
import { pushEvent, type CombatEvent } from './events';
import type { ActiveDef, CardDef, EnemyDef, HeroDef, HeroStats, ModOp, MutatorDef } from './types';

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
  isBoss: boolean;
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
  active: boolean;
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
  heroId: string;
  campaignNodeId: string | null;
  bossId: string | null;
  bossUid: number | null;
  t: number;
  status: RunStatus;
  arena: { w: number; h: number };
  player: {
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    hp: number;
    stats: Stats;
    atkCd: number;
  };
  enemies: Enemy[];
  bullets: Bullet[];
  pickups: Pickup[];
  events: CombatEvent[];
  nextUid: number;
  kills: number;
  familyKills: Record<string, number>;
  bits: number;
  score: number;
  level: number;
  xp: number;
  xpNeed: number;
  taken: Record<string, number>;
  lastRun: Record<string, number>;
  dryDrafts: number;
  offers: CardDef[] | null;
  offersCount: number;
  rerollsLeft: number;
  mutator: MutatorDef | null;
  statusOnHit: { chance: number; value: number; durationMs: number } | null;
  timeline: TimelinePoint[];
  spawnAcc: number;
  lastTimelineAt: number;
  activeId: string;
  activeCd: number;
  activeLeft: number;
  treeOps: ModOp[];
  unlocked: string[];
  rng: Streams;
}

const ARENA_W = 1600;
const ARENA_H = 2400;
const EDGE = 60;

const SPAWN_MIN = 460;
const SPAWN_MAX = 700;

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

function toStats(s: HeroStats): Stats {
  return {
    hp: s.hp, speed: s.speed, dmg: s.dmg, rate: s.rate, area: s.area, range: s.range,
    crit: s.crit, pickup: s.pickup, armor: s.armor, luck: s.luck, mass: s.mass, regen: s.regen,
  };
}

function heroOf(id: string): HeroDef | null {
  return HERO_BY_ID.get(id) ?? null;
}

function opsOfCards(s: RunState): ModOp[] {
  const ops: ModOp[] = [];
  for (const [id, n] of Object.entries(s.taken)) {
    const def = CARD_BY_ID.get(id);
    if (!def) continue;
    for (let i = 0; i < n; i++) for (const o of def.ops) ops.push(o);
  }
  return ops;
}

function baseOf(s: RunState): Stats {
  const hero = heroOf(s.heroId);
  return hero ? toStats(hero.stats) : { ...BASE_STATS };
}

function passiveOps(s: RunState): ModOp[] {
  const hero = heroOf(s.heroId);
  return hero?.passive.ops ? [...hero.passive.ops] : [];
}

function activeOps(s: RunState): ModOp[] {
  if (s.activeLeft <= 0) return [];
  const act = ACTIVE_BY_ID.get(s.activeId);
  return act ? [...act.ops] : [];
}

export function refreshStats(s: RunState): void {
  const ops = [...passiveOps(s), ...s.treeOps, ...opsOfCards(s), ...activeOps(s)];
  const prevMax = s.player.stats.hp;
  s.player.stats = resolveStats(baseOf(s), ops);
  const diff = s.player.stats.hp - prevMax;
  s.player.hp = Math.min(s.player.stats.hp, s.player.hp + Math.max(0, diff));
}

export interface CreateOpts {
  heroId?: string;
  mutatorId?: string;
  lastRun?: Record<string, number>;
  bonusOps?: ModOp[];
  unlockedCards?: string[];
  bossId?: string;
  campaignNodeId?: string;
}

export function createRun(seed: number, modeId: string, opts?: CreateOpts): RunState {
  const mode = MODE_BY_ID.get(modeId) ?? MODES[0]!;
  const rng = streams(seed);
  let mutator: MutatorDef | null = null;
  if (opts?.mutatorId) mutator = MUTATORS.find((m) => m.id === opts.mutatorId) ?? null;
  else if (rng.spawn.chance(mode.mutatorChance)) mutator = rng.spawn.pick(MUTATORS);

  const heroId = opts?.heroId && HERO_BY_ID.has(opts.heroId) ? opts.heroId : defaultHeroId();
  const hero = heroOf(heroId);
  const treeOps = opts?.bonusOps ? opts.bonusOps.map((o) => ({ ...o })) : [];
  const stats = resolveStats(
    hero ? toStats(hero.stats) : { ...BASE_STATS },
    [...(hero?.passive.ops ?? []), ...treeOps]
  );
  const offersCount = 3 + (hero?.passive.offers ?? 0);
  const rerolls = 2 + (hero?.passive.rerolls ?? 0);
  const act = hero ? ACTIVE_BY_ID.get(hero.activeId) ?? null : null;
  const bossId = opts?.bossId && BOSS_BY_ID.has(opts.bossId) ? opts.bossId : null;

  return {
    seed,
    modeId: mode.id,
    heroId,
    campaignNodeId: opts?.campaignNodeId ?? null,
    bossId,
    bossUid: null,
    t: 0,
    status: 'running',
    arena: { w: ARENA_W, h: ARENA_H },
    player: {
      x: ARENA_W / 2,
      y: ARENA_H / 2,
      lastX: ARENA_W / 2,
      lastY: ARENA_H / 2,
      hp: stats.hp,
      stats,
      atkCd: 0,
    },
    enemies: [],
    bullets: [],
    pickups: [],
    events: [],
    nextUid: 1,
    kills: 0,
    familyKills: {},
    bits: 0,
    score: 0,
    level: 1,
    xp: 0,
    xpNeed: 24,
    taken: {},
    lastRun: opts?.lastRun ?? {},
    dryDrafts: 0,
    offers: null,
    offersCount,
    rerollsLeft: rerolls,
    mutator,
    statusOnHit: null,
    timeline: [],
    spawnAcc: 0,
    lastTimelineAt: 0,
    activeId: act?.id ?? '',
    activeCd: 0,
    activeLeft: 0,
    treeOps,
    unlocked: opts?.unlockedCards ? [...opts.unlockedCards] : [],
    rng,
  };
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
  refreshStats(s);
  s.offers = null;
  s.dryDrafts = 0;
}

function draftCtx(s: RunState) {
  const hero = heroOf(s.heroId);
  return {
    level: s.level,
    taken: s.taken,
    lastRun: s.lastRun,
    dryDrafts: s.dryDrafts,
    mainTag: hero?.tag ?? 'weapon',
    luck: s.player.stats.luck,
    weights: s.mutator?.weightMul ?? {},
    unlocked: s.unlocked,
  };
}

function rollOffers(s: RunState): void {
  const list = buildOffers(CARDS, draftCtx(s), s.rng.draft, s.offersCount);
  s.offers = list.length > 0 ? list : null;
  if (!s.offers) s.dryDrafts += 1;
}

export function rerollOffers(s: RunState): boolean {
  if (!s.offers) return false;
  if (s.rerollsLeft <= 0) return false;
  s.rerollsLeft -= 1;
  rollOffers(s);
  return true;
}

export function tryActive(s: RunState): boolean {
  const act: ActiveDef | null = ACTIVE_BY_ID.get(s.activeId) ?? null;
  if (!act) return false;
  if (s.activeCd > 0) return false;
  s.activeCd = act.cooldownSec;
  s.activeLeft = act.durationSec;
  if (act.instant === 'reroll' && s.offers) {
    s.rerollsLeft += 1;
    rollOffers(s);
  }
  refreshStats(s);
  pushEvent(s.events, { kind: 'skill', name: act.name, x: s.player.x, y: s.player.y });
  return true;
}

function clampToArena(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.min(ARENA_W - EDGE, Math.max(EDGE, x)),
    y: Math.min(ARENA_H - EDGE, Math.max(EDGE, y)),
  };
}

function pushEnemy(
  s: RunState,
  def: EnemyDef,
  x: number,
  y: number,
  hp: number,
  isBoss: boolean
): number {
  const uid = s.nextUid++;
  const pos = clampToArena(x, y);
  s.enemies.push({
    uid,
    def,
    x: pos.x,
    y: pos.y,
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
    isBoss,
  });
  return uid;
}

function spawnEnemyAt(s: RunState, defId: string, x: number, y: number, hpMul: number): void {
  const def = ENEMY_BY_ID.get(defId);
  if (!def) return;
  pushEnemy(s, def, x, y, Math.max(1, Math.round(def.hp * hpMul)), false);
}

function spawnBoss(s: RunState): void {
  if (!s.bossId) return;
  const boss = BOSS_BY_ID.get(s.bossId);
  if (!boss) return;

  const angle = -Math.PI / 2;
  const dist = 320;

  const def: EnemyDef = {
    id: boss.id,
    name: boss.name,
    family: boss.family,
    tier: 'miniboss',
    hp: boss.hp,
    speed: 44,
    dmg: Math.max(6, Math.round(boss.hp / 120)),
    radius: boss.radius,
    xp: 60,
    bits: boss.reward.bits,
    tags: ['boss'],
    color: boss.color,
    form: boss.form,
    behavior: 'patrol',
  };

  s.bossUid = pushEnemy(
    s,
    def,
    s.player.x + Math.cos(angle) * dist,
    s.player.y + Math.sin(angle) * dist,
    boss.hp,
    true
  );
}

function spawnEnemy(s: RunState): void {
  const mode = MODE_BY_ID.get(s.modeId);
  if (!mode) return;

  const id = s.rng.spawn.pick(mode.enemyPool);
  const def = ENEMY_BY_ID.get(id);
  if (!def) return;

  const angle = s.rng.spawn.f() * Math.PI * 2;
  const dist = SPAWN_MIN + s.rng.spawn.f() * (SPAWN_MAX - SPAWN_MIN);

  let x = s.player.x + Math.cos(angle) * dist;
  let y = s.player.y + Math.sin(angle) * dist;

  if (x < EDGE || x > ARENA_W - EDGE) x = s.player.x - Math.cos(angle) * dist;
  if (y < EDGE || y > ARENA_H - EDGE) y = s.player.y - Math.sin(angle) * dist;

  const pos = clampToArena(x, y);
  const hpMul = (s.mutator?.hpMul ?? 1) * (1 + 0.12 * Math.floor(s.t / 30));
  pushEnemy(s, def, pos.x, pos.y, Math.max(1, Math.round(def.hp * hpMul)), false);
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
    if (e.dashCd <= 0 && d < 520) {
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

  if (d < Math.max(b.aggro, 1400)) {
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

  if (s.bossId && s.bossUid === null) {
    spawnBoss(s);
    pushEvent(s.events, { kind: 'skill', name: 'надзиратель', x: s.player.x, y: s.player.y - 20 });
  }

  if (s.activeCd > 0) s.activeCd = Math.max(0, s.activeCd - dt);
  if (s.activeLeft > 0) {
    s.activeLeft = Math.max(0, s.activeLeft - dt);
    if (s.activeLeft === 0) refreshStats(s);
  }

  if (input.active) tryActive(s);

  s.player.lastX = s.player.x;
  s.player.lastY = s.player.y;

  const sp = s.player.stats.speed;
  const px = s.player.x + input.mx * sp * dt;
  const py = s.player.y + input.my * sp * dt;
  s.player.x = Math.min(ARENA_W - EDGE, Math.max(EDGE, px));
  s.player.y = Math.min(ARENA_H - EDGE, Math.max(EDGE, py));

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
      pushEvent(s.events, { kind: 'hit', x: best.x, y: best.y, amount: hit.amount, crit: hit.crit });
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
      pushEvent(s.events, { kind: 'damaged', x: s.player.x, y: s.player.y, amount: hit.amount });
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
      pushEvent(s.events, { kind: 'damaged', x: s.player.x, y: s.player.y, amount: hit.amount });
      s.bullets.splice(i, 1);
      continue;
    }
    if (b.lifeMs <= 0 || b.x < 0 || b.y < 0 || b.x > ARENA_W || b.y > ARENA_H) {
      s.bullets.splice(i, 1);
    }
  }

  for (let i = s.enemies.length - 1; i >= 0; i--) {
    const e = s.enemies[i]!;
    if (e.hp > 0) continue;

    s.kills += 1;
    s.familyKills[e.def.family] = (s.familyKills[e.def.family] ?? 0) + 1;
    s.score += tierWeight(e.def.tier);
    s.xp += e.def.xp;
    s.pickups.push({ uid: s.nextUid++, x: e.x, y: e.y, bits: e.def.bits, bornMs: s.t * 1000 });

    pushEvent(s.events, {
      kind: 'kill',
      x: e.x,
      y: e.y,
      family: e.def.family,
      name: e.def.name,
      tier: e.def.tier,
      boss: e.isBoss,
    });

    const spawn = e.behavior.spawnOnDeath;
    if (!e.isBoss && spawn && s.enemies.length < mode.maxConcurrent) {
      for (let k = 0; k < spawn.count; k++) {
        spawnEnemyAt(s, e.def.id, e.x + (k === 0 ? -14 : 14), e.y + 8, spawn.hpMul);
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
      pushEvent(s.events, { kind: 'pickup', x: p.x, y: p.y, bits: p.bits });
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
    const hero = heroOf(s.heroId);
    s.rerollsLeft = 2 + (hero?.passive.rerolls ?? 0);
    pushEvent(s.events, { kind: 'levelup', level: s.level, x: s.player.x, y: s.player.y });
    rollOffers(s);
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

  if (s.bossId) {
    const bossAlive = s.enemies.some((e) => e.uid === s.bossUid);
    if (!bossAlive && s.bossUid !== null) {
      s.status = 'won';
    }
    return;
  }

  if (s.t >= mode.winSec) s.status = 'won';
}

export interface RunResult {
  score: number;
  bits: number;
  kills: number;
  familyKills: Record<string, number>;
  level: number;
  seconds: number;
  status: RunStatus;
  timeline: TimelinePoint[];
  mutator: string | null;
  heroId: string;
  campaignNodeId: string | null;
  bossId: string | null;
}

export function runResult(s: RunState): RunResult {
  const mode = MODE_BY_ID.get(s.modeId);
  return {
    score: Math.round(s.score * (mode?.modeMult ?? 1)),
    bits: s.bits,
    kills: s.kills,
    familyKills: { ...s.familyKills },
    level: s.level,
    seconds: Math.round(s.t),
    status: s.status,
    timeline: s.timeline,
    mutator: s.mutator?.id ?? null,
    heroId: s.heroId,
    campaignNodeId: s.campaignNodeId,
    bossId: s.bossId,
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
