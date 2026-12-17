import type { CardDef, CardCat, Rarity } from './types';
import type { Rng } from './rng';

export interface DraftCtx {
  level: number;
  taken: Record<string, number>;
  lastRun: Record<string, number>;
  dryDrafts: number;
  mainTag: string;
  luck: number;
  weights: Partial<Record<CardCat, number>>;
  unlocked?: string[];
}

const LUCK_RARITY: Record<Rarity, number> = {
  common: 0,
  uncommon: 0.006,
  rare: 0.01,
  epic: 0.016,
  mythic: 0.024,
  unique: 0.024,
};

function luckMul(r: Rarity, luck: number): number {
  const l = Math.max(-50, Math.min(100, luck));
  return 1 + l * (LUCK_RARITY[r] ?? 0);
}

const RARE_PLUS: Rarity[] = ['rare', 'epic', 'mythic', 'unique'];

export function buildOffers(
  pool: readonly CardDef[],
  ctx: DraftCtx,
  rng: Rng,
  count = 3
): CardDef[] {
  const unlocked = ctx.unlocked ?? [];
  const onlyUnlocked = unlocked.length > 0;

  const avail = pool.filter((c) => {
    if (c.ult) return false;
    if (c.minLevel > ctx.level) return false;
    if ((ctx.taken[c.id] ?? 0) >= c.stack) return false;
    if (onlyUnlocked && !unlocked.includes(c.id)) return false;
    return true;
  });

  const weighted = avail.map((c) => {
    let w = c.weight;
    w *= ctx.weights[c.cat] ?? 1;
    const lr = ctx.lastRun[c.id] ?? 0;
    if (lr === 1) w *= 0.45;
    else if (lr >= 2) w *= 0.15;
    w *= luckMul(c.rarity, ctx.luck);
    return { card: c, w: Math.max(0.0001, w) };
  });

  const remain = weighted.slice();
  const out: CardDef[] = [];

  while (out.length < count && remain.length > 0) {
    const total = remain.reduce((a, b) => a + b.w, 0);
    let r = rng.f() * total;
    let idx = 0;
    for (let i = 0; i < remain.length; i++) {
      r -= remain[i]!.w;
      if (r <= 0) {
        idx = i;
        break;
      }
    }
    out.push(remain[idx]!.card);
    remain.splice(idx, 1);
  }

  if (ctx.mainTag && !out.some((c) => c.tags.includes(ctx.mainTag))) {
    const cand = avail.filter((c) => c.tags.includes(ctx.mainTag) && !out.includes(c));
    if (cand.length > 0 && out.length > 0) out[0] = rng.pick(cand);
  }

  if (ctx.dryDrafts >= 3 && !out.some((c) => RARE_PLUS.includes(c.rarity))) {
    const cand = avail.filter((c) => RARE_PLUS.includes(c.rarity) && !out.includes(c));
    if (cand.length > 0 && out.length > 0) out[out.length - 1] = rng.pick(cand);
  }

  return out;
}
