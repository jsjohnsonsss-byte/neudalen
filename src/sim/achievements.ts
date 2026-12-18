import tplRaw from '../content/progress/achievements.template.json';
import type { AchievementDef, AchievementTemplate, Reward } from './types';

export interface AchData {
  list: AchievementDef[];
  byId: Map<string, AchievementDef>;
  byChain: Map<string, AchievementDef[]>;
  visible: AchievementDef[];
}

export const ACH_TEMPLATE = tplRaw as unknown as AchievementTemplate;

function withBits(bits: number, extra: Reward[]): Reward[] {
  const out: Reward[] = [];
  if (bits > 0) out.push({ type: 'bits', amount: Math.round(bits) });
  for (const r of extra) out.push({ ...r });
  return out;
}

function stepOf(base: number, growth: number, index: number, steps: number[]): number {
  const fromList = steps[index];
  if (typeof fromList === 'number' && Number.isFinite(fromList)) return Math.max(1, Math.round(fromList));
  const computed = base * Math.pow(Math.max(1, growth), index);
  return Math.max(1, Math.round(computed));
}

export function buildAchievements(tpl: AchievementTemplate): AchData {
  const list: AchievementDef[] = [];

  for (const cat of tpl.categories) {
    const words = cat.words.length > 0 ? cat.words : [cat.name];
    const chain: string[] = [];

    for (let i = 0; i < cat.count; i++) {
      const id = `${cat.id}_${String(i + 1).padStart(2, '0')}`;
      const gte = stepOf(cat.base, cat.growth, i, cat.steps);
      const word = words[i % words.length] ?? cat.name;
      const title = i === 0 ? word : `${word} ${i + 1}`;

      list.push({
        id,
        category: cat.id,
        chain: cat.id,
        index: i + 1,
        name: title,
        hidden: cat.hidden,
        stat: cat.stat,
        gte,
        rewards: withBits(cat.rewardBits * (1 + Math.floor(i / 5) * 0.4), cat.rewards),
        requires: chain.slice(),
        hint: cat.hint,
        rewardBits: cat.rewardBits,
        kind: 'chain',
      });

      chain.push(id);
    }
  }

  const secrets = tpl.hidden.length > 0 ? tpl.hidden : tpl.secrets;
  for (const s of secrets) {
    list.push({
      id: s.id,
      category: 'hidden',
      chain: 'hidden',
      index: 1,
      name: s.name,
      hidden: true,
      stat: s.stat,
      gte: Math.max(1, Math.round(s.gte)),
      rewards: withBits(s.rewardBits, s.rewards),
      requires: [],
      hint: s.hint,
      rewardBits: s.rewardBits,
      kind: 'secret',
    });
  }

  for (const m of tpl.milestones) {
    list.push({
      id: m.id,
      category: 'milestone',
      chain: 'milestone',
      index: m.chapter,
      name: m.name,
      hidden: false,
      stat: 'campaign.chapter',
      gte: m.chapter,
      rewards: withBits(m.rewardBits, m.rewards),
      requires: [],
      hint: m.hint,
      rewardBits: m.rewardBits,
      kind: 'milestone',
    });
  }

  const byId = new Map<string, AchievementDef>(list.map((a) => [a.id, a]));
  const byChain = new Map<string, AchievementDef[]>();
  for (const a of list) {
    if (a.kind !== 'chain') continue;
    const bucket = byChain.get(a.chain) ?? [];
    bucket.push(a);
    byChain.set(a.chain, bucket);
  }
  for (const [, bucket] of byChain) bucket.sort((x, y) => x.index - y.index);

  return {
    list,
    byId,
    byChain,
    visible: list.filter((a) => !a.hidden),
  };
}

export interface AchProgress {
  current: number;
  need: number;
  pct: number;
  done: boolean;
}

export function progressOf(def: AchievementDef, stats: Record<string, number>): AchProgress {
  const current = Math.max(0, Math.round(stats[def.stat] ?? 0));
  const need = Math.max(1, def.gte);
  return {
    current,
    need,
    pct: Math.min(100, Math.round((current / need) * 100)),
    done: current >= need,
  };
}

export function claimable(
  data: AchData,
  stats: Record<string, number>,
  claimed: string[]
): AchievementDef[] {
  const done = new Set(claimed);
  const out: AchievementDef[] = [];
  for (const def of data.list) {
    if (done.has(def.id)) continue;
    if (def.requires.length > 0 && !def.requires.every((r) => done.has(r))) continue;
    if (progressOf(def, stats).done) out.push(def);
  }
  return out;
}
