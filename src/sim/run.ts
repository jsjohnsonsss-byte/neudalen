import { streams, type Streams } from './rng';
import { computeHit, tierWeight, CRIT_MUL } from './combat';
import { resolveStats, BASE_STATS, type Stats } from './stats';
import {
  ACTIVE_BY_ID, BOSS_BY_ID, CARD_BY_ID, ENEMY_BY_ID, HERO_BY_ID,
  MODE_BY_ID, MODES, MUTATORS, CARDS, defaultHeroId,
} from './content';
import {
  WEAPON_BY_ID, weaponForHero, weaponForCard, resonance, weaponRange,
} from './weapons';
import { MARK_BONUS, effectFor, jumpMul, rampMul, type WeaponEffect } from './weaponEffects';
import {
  AMP_TPL, ampChain, ampMul, ampOf, chestLoot, loadAmpLevels,
  type AmpLevels,
} from './amps';
import { seasonConditions } from './seasonRuntime';
import { buildOffers } from './draft';
import { BEHAVIOR_BY_ID, DEFAULT_BEHAVIOR, type BehaviorDef } from './behavior';
import { pushEvent, type CombatEvent } from './events';
import { activeSynergies } from './synergy';
import type {
  ActiveDef, CardDef, EnemyDef, HeroDef, HeroStats, LootDrop, ModOp,
  MutatorDef, StrikeFx, WeaponDef,
} from './types';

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
  markedMs: number;
  slowMs: number;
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

export interface DamageBreak {
  direct: number;
  chain: number;
  burn: number;
  fieldBurns: number;
  crits: number;
}

export type RunStatus = 'running' | 'dead' | 'won';

export interface SeasonMod {
  durationMul: number;
  spawnMul: number;
  hpMul: number;
}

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
  season: SeasonMod;
  weaponId: string;
  weapon2Id: string | null;
  weaponCd: number;
  weapon2Cd: number;
  strikes: StrikeFx[];
  amps: AmpLevels;
  loot: LootDrop[];
  resNote: string;
  ramp: number;
  syn: string[];
  synTimer: number;
  dmg: DamageBreak;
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
  artifactFamilies: string[];
  rng: Streams;
}

const ARENA_W = 1600;
const ARENA_H = 2400;
const EDGE = 60;
const SPAWN_MIN = 460;
const SPAWN_MAX = 700;
const STRIKE_LIFE_MS = 1400;
const MAX_STRIKES = 40;
const RAMP_DECAY = 2.5;
const MARK_MS = 2600;
const CHAIN_RADIUS = 210;
const FIRE_RADIUS = 130;
const SLOW_MS = 700;
const ICE_TICK = 0.45;
const VOID_CRIT_MUL = 1.25;
const FIELD_BURN_VALUE = 0.18;
const FIELD_BURN_MS = 2400;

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

function weapon2Of(id: string | null): WeaponDef | null {
  if (!id) return null;
  return WEAPON_BY_ID.get(id) ?? null;
}

function primaryWeapon(s: RunState): WeaponDef | null {
  const direct = WEAPON_BY_ID.get(s.weaponId);
  if (direct) return direct;
  return weaponForHero(heroOf(s.heroId));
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

function takenCards(s: RunState): CardDef[] {
  const out: CardDef[] = [];
  for (const [id, n] of Object.entries(s.taken)) {
    const def = CARD_BY_ID.get(id);
    if (!def) continue;
    for (let i = 0; i < n; i++) out.push(def);
  }
  return out;
}

function synergyOps(syn: string[]): ModOp[] {
  const ops: ModOp[] = [];
  if (syn.includes('syn_armor_regen')) {
    ops.push({ stat: 'armor', op: 'add', value: 0.04 });
    ops.push({ stat: 'regen', op: 'add', value: 1 });
  }
  if (syn.includes('syn_magnet_luck')) {
    ops.push({ stat: 'pickup', op: 'mul', value: 1.1 });
    ops.push({ stat: 'luck', op: 'add', value: 5 });
  }
  if (syn.includes('syn_swarm_area')) {
    ops.push({ stat: 'area', op: 'mul', value: 1.08 });
  }
  if (syn.includes('syn_void_crit')) {
    ops.push({ stat: 'crit', op: 'add', value: 0.03 });
  }
  return ops;
}

function emptyDmg(): DamageBreak {
  return { direct: 0, chain: 0, burn: 0, fieldBurns: 0, crits: 0 };
}

export function recomputeSynergies(s: RunState): void {
  s.syn = activeSynergies(takenCards(s)).map((x) => x.id);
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
  recomputeSynergies(s);
  const ops = [
    ...passiveOps(s),
    ...s.treeOps,
    ...opsOfCards(s),
    ...synergyOps(s.syn),
    ...activeOps(s),
  ];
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
  artifactFamilies?: string[];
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
  const w = weaponForHero(hero);
  const fams = opts?.artifactFamilies ?? [];
  const res = resonance(w, fams);
  const season = seasonConditions();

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
    season,
    weaponId: w.id,
    weapon2Id: null,
    weaponCd: 0,
    weapon2Cd: 0,
    strikes: [],
    amps: loadAmpLevels(),
    loot: [],
    resNote: res.note,
    ramp: 0,
    syn: [],
    synTimer: 0,
    dmg: emptyDmg(),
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
    artifactFamilies: fams,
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

  const w2 = weaponForCard(card);
  if (w2 && !s.weapon2Id) {
    s.weapon2Id = w2.id;
    s.weapon2Cd = 0;
    const r = resonance(w2, s.artifactFamilies);
    if (r.note) s.resNote = r.note;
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
    markedMs: 0,
    slowMs: 0,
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

  s.bossUid = pushEnemy(s, def, s.player.x, s.player.y - 320, boss.hp, true);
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
  const hpMul =
    (s.mutator?.hpMul ?? 1) * s.season.hpMul * (1 + 0.12 * Math.floor(s.t / 30));
  pushEnemy(s, def, pos.x, pos.y, Math.max(1, Math.round(def.hp * hpMul)), false);
}

function moveEnemy(e: Enemy, s: RunState, dt: number, dtMs: number): void {
  const b = e.behavior;
  const slowK = e.slowMs > 0 ? 0.45 : 1;
  const baseSpeed = e.def.speed * b.speedMul * (s.mutator?.speedMul ?? 1) * slowK;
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

function weaponMulFlat(s: RunState, w: WeaponDef): number {
  const a = ampOf(s.amps, w.id);
  const res = resonance(w, s.artifactFamilies);
  return ampMul(a.simple, a.special) * res.mul;
}

function weaponChainFlat(s: RunState, w: WeaponDef): number {
  const a = ampOf(s.amps, w.id);
  const res = resonance(w, s.artifactFamilies);
  return w.chain + ampChain(a.special) + res.chain;
}

function applyBurn(e: Enemy, value: number, ms: number): void {
  e.status = {
    burnMs: Math.max(e.status?.burnMs ?? 0, ms),
    burnValue: Math.max(e.status?.burnValue ?? 0, Math.max(1, Math.round(value))),
  };
}

function fireWeapon(s: RunState, w: WeaponDef, slot: 'primary' | 'secondary'): void {
  const eff: WeaponEffect = effectFor(w);
  const range = weaponRange(s.player.stats.range, w);
  const res = resonance(w, s.artifactFamilies);
  const chain = weaponChainFlat(s, w);
  const baseTargets = Math.min(6, Math.max(1, w.targets + chain));
  const limit = eff.kind === 'sweep' ? Math.min(14, Math.round(eff.value) + chain) : baseTargets;

  const hasFireField = s.syn.includes('syn_fire_field');
  const hasVoltChain = s.syn.includes('syn_volt_chain');
  const hasVoidCrit = s.syn.includes('syn_void_crit');
  const hasControl = s.syn.includes('syn_control_chain');

  const sorted = s.enemies
    .map((e) => ({ e, d: Math.hypot(e.x - s.player.x, e.y - s.player.y) }))
    .filter((x) => x.d <= range)
    .sort((a, b) => a.d - b.d)
    .slice(0, limit);

  if (sorted.length === 0) return;

  const first = sorted[0]!.e;
  const angle = Math.atan2(first.y - s.player.y, first.x - s.player.x);
  const baseMul = weaponMulFlat(s, w);
  const critMul = CRIT_MUL * (hasVoidCrit ? VOID_CRIT_MUL : 1);
  const critBonus = hasVoidCrit ? 0.05 : 0;
  let rampGain = 0;
  const hitPoints: { x: number; y: number; dmg: number }[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i]!.e;
    let mul = baseMul;

    if (eff.kind === 'jump') mul *= jumpMul(i, eff);
    if (eff.kind === 'ramp') mul *= rampMul(s.ramp, eff);
    if (e.markedMs > 0) mul *= 1 + MARK_BONUS;

    const hit = computeHit(
      {
        dmg: s.player.stats.dmg * w.dmgMul * mul,
        critChance: Math.min(0.75, s.player.stats.crit + (eff.kind === 'pierce' ? 0.2 : 0) + critBonus),
        critMul,
        armor: 0,
        elementMul: 1,
      },
      s.rng.crit.f()
    );

    e.hp -= hit.amount;
    s.dmg.direct += hit.amount;
    if (hit.crit) s.dmg.crits += 1;
    hitPoints.push({ x: e.x, y: e.y, dmg: hit.amount });

    if (eff.kind === 'cleave') applyBurn(e, hit.amount * eff.value, 2400);
    if (eff.kind === 'mark') e.markedMs = Math.max(e.markedMs, MARK_MS);
    if (eff.kind === 'ramp') rampGain += 1;

    if (hasControl && s.rng.crit.chance(0.2)) {
      e.slowMs = Math.max(e.slowMs, SLOW_MS * 2);
    }

    if (s.statusOnHit && s.rng.crit.chance(s.statusOnHit.chance)) {
      applyBurn(e, s.statusOnHit.value, s.statusOnHit.durationMs);
    }

    pushEvent(s.events, { kind: 'hit', x: e.x, y: e.y, amount: hit.amount, crit: hit.crit });
  }

  if (eff.kind === 'ramp') s.ramp = Math.min(12, s.ramp + rampGain);

  if (hasFireField && hitPoints.length > 0) {
    const seen = new Set<number>();
    for (const list of s.enemies) {
      if (list.hp <= 0 || seen.has(list.uid)) continue;
      if (sorted.some((x) => x.e === list)) continue;
      const near = hitPoints.some((hp) => Math.hypot(hp.x - list.x, hp.y - list.y) <= FIRE_RADIUS);
      if (!near) continue;
      applyBurn(list, s.player.stats.dmg * FIELD_BURN_VALUE, FIELD_BURN_MS);
      seen.add(list.uid);
      s.dmg.fieldBurns += 1;
    }
  }

  if (hasVoltChain && first) {
    const others = s.enemies
      .filter((e) => e.hp > 0 && !sorted.some((x) => x.e === e))
      .map((e) => ({ e, d: Math.hypot(e.x - first.x, e.y - first.y) }))
      .filter((x) => x.d <= CHAIN_RADIUS)
      .sort((a, b) => a.d - b.d)
      .slice(0, 2);

    for (const { e } of others) {
      const dmg = Math.max(1, Math.round(s.player.stats.dmg * w.dmgMul * baseMul * 0.4));
      e.hp -= dmg;
      s.dmg.chain += dmg;
      pushEvent(s.events, { kind: 'hit', x: e.x, y: e.y, amount: dmg, crit: false });
    }
  }

  s.strikes.push({
    kind: w.anim.kind,
    color: w.anim.color,
    x: s.player.x,
    y: s.player.y,
    angle,
    radius: Math.min(w.anim.radius, range * 0.7) * (eff.kind === 'sweep' ? 1.25 : 1),
    thickness: w.anim.thickness * (res.active ? 1.2 : 1) * (eff.kind === 'cleave' ? 1.15 : 1),
    durMs: w.anim.swingMs,
    born: s.t * 1000,
    targets: sorted.map((x) => ({ x: x.e.x, y: x.e.y })),
  });

  if (s.strikes.length > MAX_STRIKES) s.strikes.splice(0, s.strikes.length - MAX_STRIKES);

  if (slot === 'primary') {
    s.weaponCd = 1 / Math.max(0.2, s.player.stats.rate * w.rateMul);
  } else {
    s.weapon2Cd = 1.4 / Math.max(0.2, s.player.stats.rate * w.rateMul);
  }
}

function dropChest(s: RunState, fromBoss: boolean): void {
  const w = primaryWeapon(s);
  if (!w) return;
  const loot = chestLoot(s.amps, w, () => s.rng.loot.f(), fromBoss);
  s.loot.push(loot);
  if (s.loot.length > 12) s.loot.splice(0, s.loot.length - 12);
}

function iceTrail(s: RunState, dt: number): void {
  if (!s.syn.includes('syn_ice_trail')) return;
  s.synTimer -= dt;
  if (s.synTimer > 0) return;
  s.synTimer = ICE_TICK;

  const moving = Math.abs(s.player.x - s.player.lastX) + Math.abs(s.player.y - s.player.lastY) > 0.4;
  if (!moving) return;

  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    const d = Math.hypot(e.x - s.player.x, e.y - s.player.y);
    if (d > 120) continue;
    e.slowMs = Math.max(e.slowMs, SLOW_MS);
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
  s.player.x = Math.min(ARENA_W - EDGE, Math.max(EDGE, s.player.x + input.mx * sp * dt));
  s.player.y = Math.min(ARENA_H - EDGE, Math.max(EDGE, s.player.y + input.my * sp * dt));

  iceTrail(s, dt);

  s.spawnAcc += rateAt(mode.spawnCurve, s.t) * dt * s.season.spawnMul;
  while (s.spawnAcc >= 1) {
    s.spawnAcc -= 1;
    if (s.enemies.length < mode.maxConcurrent) spawnEnemy(s);
  }

  const w1 = primaryWeapon(s);
  if (w1) {
    s.weaponCd -= dt;
    if (s.weaponCd <= 0 && s.enemies.length > 0) fireWeapon(s, w1, 'primary');
  }

  const w2 = weapon2Of(s.weapon2Id);
  if (w2) {
    s.weapon2Cd -= dt;
    if (s.weapon2Cd <= 0 && s.enemies.length > 0) fireWeapon(s, w2, 'secondary');
  }

  if (s.strikes.length > 0) {
    const cut = s.t * 1000 - STRIKE_LIFE_MS;
    s.strikes = s.strikes.filter((st) => st.born >= cut);
  }

  if (s.ramp > 0) s.ramp = Math.max(0, s.ramp - dt * RAMP_DECAY);

  for (const e of s.enemies) {
    if (e.markedMs > 0) e.markedMs = Math.max(0, e.markedMs - dtMs);
    if (e.slowMs > 0) e.slowMs = Math.max(0, e.slowMs - dtMs);

    if (e.status && e.status.burnMs > 0) {
      e.status.burnMs -= dtMs;
      const tick = e.status.burnValue * dt;
      e.hp -= tick;
      s.dmg.burn += tick;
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

    if (e.isBoss && s.rng.loot.chance(AMP_TPL.chest.bossChance)) dropChest(s, true);
    else if (e.def.tier === 'elite' && s.rng.loot.chance(AMP_TPL.chest.eliteChance)) dropChest(s, false);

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
    if (!bossAlive && s.bossUid !== null) s.status = 'won';
    return;
  }

  if (s.t >= mode.winSec * s.season.durationMul) s.status = 'won';
}

export function runDuration(s: RunState): number {
  const mode = MODE_BY_ID.get(s.modeId);
  if (!mode) return 180;
  return mode.durationSec * s.season.durationMul;
}

export function runWinAt(s: RunState): number {
  const mode = MODE_BY_ID.get(s.modeId);
  if (!mode) return 150;
  return mode.winSec * s.season.durationMul;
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
  syn?: string[];
  dmg?: DamageBreak;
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
    syn: [...s.syn],
    dmg: { ...s.dmg },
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
