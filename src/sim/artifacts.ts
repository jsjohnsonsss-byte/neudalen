import type {
  ArtifactDef, ArtifactDrop, ArtifactTemplate, ArtifactTierRow, Rarity,
} from './types';
import type { Rng } from './rng';

function h(s: string): number {
  let x = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    x ^= s.charCodeAt(i);
    x = Math.imul(x, 16777619) >>> 0;
  }
  return x >>> 0;
}

const TIER_ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'mythic', 'unique'];

export function buildArtifacts(tpl: ArtifactTemplate): ArtifactDef[] {
  const out: ArtifactDef[] = [];

  for (const tier of tpl.tiers) {
    for (let i = 0; i < tier.count; i++) {
      const fam = tpl.families[i % tpl.families.length]!;
      const seed = `${tier.tier}:${fam.id}:${i}`;
      const pre = tpl.pre[h(`pre:${seed}`) % tpl.pre.length]!;
      const post = tpl.post[h(`post:${seed}`) % tpl.post.length]!;
      out.push({
        id: `art_${fam.id}_${tier.tier}_${String(i + 1).padStart(2, '0')}`,
        name: `${pre} ${post}`,
        family: fam.id,
        tier: tier.tier,
        slot: fam.slot,
        renderer: fam.renderer,
        maxSupply: tier.maxSupply,
        tradable: true,
        provenance: true,
        dropWeight: tier.dropWeight,
        rolls: tier.rolls,
        rollPool: tpl.rollPool,
        lore: [
          tpl.loreOne[h(`l1:${seed}`) % tpl.loreOne.length]!,
          tpl.loreTwo[h(`l2:${seed}`) % tpl.loreTwo.length]!,
        ],
      });
    }
  }

  return out;
}

export function rollItem(
  artifacts: readonly ArtifactDef[],
  tier: Rarity,
  rng: Rng
): ArtifactDef | null {
  const pool = artifacts.filter((a) => a.tier === tier);
  if (pool.length === 0) return null;
  return rng.pick(pool);
}

export function rollParams(def: ArtifactDef, rng: Rng): Record<string, number | string> {
  const out: Record<string, number | string> = {};
  const keys = Object.keys(def.rollPool);
  if (keys.length === 0) return out;
  for (let i = 0; i < def.rolls; i++) {
    const key = keys[rng.int(0, keys.length - 1)];
    if (!key) continue;
    const vals = def.rollPool[key];
    if (!vals || vals.length === 0) continue;
    out[key] = rng.pick(vals);
  }
  return out;
}

export interface ArtifactTierRef {
  tier: Rarity;
  itemId: string;
}

export function dropTableFor(drop: ArtifactDrop): ArtifactTierRow[] {
  return drop.table;
}

export function pickTier(drop: ArtifactDrop, rng: Rng): ArtifactTierRef | null {
  const total = drop.table.reduce((a, r) => a + Math.max(0, r.weight), 0);
  if (total <= 0) return null;
  let r = rng.f() * total;
  for (const row of drop.table) {
    r -= Math.max(0, row.weight);
    if (r <= 0) return { tier: row.tier, itemId: row.itemId };
  }
  const last = drop.table[drop.table.length - 1];
  return last ? { tier: last.tier, itemId: last.itemId } : null;
}

export interface DropResult {
  defId: string | null;
  tier: Rarity | null;
  rolls: Record<string, number | string>;
  pityHit: boolean;
}

export function rollDrop(
  artifacts: readonly ArtifactDef[],
  drop: ArtifactDrop,
  killsSinceMythic: number,
  rng: Rng
): DropResult {
  if (killsSinceMythic >= drop.pityAfter) {
    const myth = rollItem(artifacts, 'mythic', rng);
    if (myth) {
      return { defId: myth.id, tier: 'mythic', rolls: rollParams(myth, rng), pityHit: true };
    }
  }

  const ref = pickTier(drop, rng);
  if (!ref) return { defId: null, tier: null, rolls: {}, pityHit: false };

  const def =
    artifacts.find((a) => a.id === ref.itemId) ?? rollItem(artifacts, ref.tier, rng);
  if (!def) return { defId: null, tier: null, rolls: {}, pityHit: false };
  return { defId: def.id, tier: def.tier, rolls: rollParams(def, rng), pityHit: false };
}

export function tierRank(t: Rarity): number {
  return TIER_ORDER.indexOf(t);
}

export function countsByTier(artifacts: readonly ArtifactDef[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of artifacts) out[a.tier] = (out[a.tier] ?? 0) + 1;
  return out;
}
