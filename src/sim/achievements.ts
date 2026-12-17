import type { AchievementDef, AchievementTemplate, Reward } from './types';

function h(s: string): number {
  let x = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    x ^= s.charCodeAt(i);
    x = Math.imul(x, 16777619) >>> 0;
  }
  return x >>> 0;
}

export interface AchData {
  list: AchievementDef[];
  byId: Map<string, AchievementDef>;
  byChain: Map<string, AchievementDef[]>;
  visible: AchievementDef[];
}

export function buildAchievements(tpl: AchievementTemplate): AchData {
  const list: AchievementDef[] = [];
  const byChain = new Map<string, AchievementDef[]>();

  for (const cat of tpl.categories) {
    const chain: AchievementDef[] = [];
    for (let i = 1; i <= 25; i++) {
      const gte = Math.round(cat.base * Math.pow(cat.growth, i - 1) / cat.step) * cat.step;
      const rewards: Reward[] = [{ type: 'bits', amount: Math.round(cat.rewardBits * (1 + 0.12 * i)) }];
      if (i % cat.statusEvery === 0) rewards.push({ type: 'status', id: `st_${cat.id}_${i}` });
      if (i === 10) rewards.push({ type: 'keys', amount: 2 });
      if (i === 20) rewards.push({ type: 'keys', amount: 5 });
      if (i === 25) rewards.push({ type: 'keys', amount: 12 });

      const word = cat.words[i - 1] ?? `Ступень ${i}`;
      const def: AchievementDef = {
        id: `ach_${cat.id}_${String(i).padStart(2, '0')}`,
        category: cat.id,
        chain: cat.id,
        index: i,
        name: word,
        hidden: false,
        stat: cat.stat,
        gte: Math.max(1, gte),
        rewards,
      };
      chain.push(def);
      list.push(def);
    }
    byChain.set(cat.id, chain);
  }

  for (const hd of tpl.hidden) {
    list.push({
      id: hd.id,
      category: 'secret',
      chain: 'secret',
      index: 0,
      name: hd.name,
      hidden: true,
      hint: hd.hint,
      stat: hd.stat,
      gte: hd.gte,
      rewards: [{ type: 'bits', amount: hd.rewardBits }],
    });
  }

  for (const m of tpl.milestones) {
    list.push({
      id: `ach_mile_${String(m.chapter).padStart(2, '0')}`,
      category: 'milestone',
      chain: 'milestone',
      index: m.chapter,
      name: m.name,
      hidden: false,
      stat: 'campaign.chapter',
      gte: m.chapter,
      rewards: [{ type: 'bits', amount: m.rewardBits }, { type: 'impulse', amount: Math.round(m.rewardBits / 8) }],
    });
  }

  const byId = new Map<string, AchievementDef>(list.map((a) => [a.id, a]));
  return {
    list,
    byId,
    byChain,
    visible: list.filter((a) => !a.hidden),
  };
}

export function statValue(stats: Record<string, number>, key: string): number {
  return stats[key] ?? 0;
}

export function isDone(def: AchievementDef, stats: Record<string, number>): boolean {
  return statValue(stats, def.stat) >= def.gte;
}

export function progressOf(def: AchievementDef, stats: Record<string, number>): { now: number; need: number; pct: number } {
  const now = Math.min(def.gte, statValue(stats, def.stat));
  const pct = def.gte > 0 ? Math.min(100, Math.round((now / def.gte) * 100)) : 100;
  return { now, need: def.gte, pct };
}

export function claimable(data: AchData, stats: Record<string, number>, claimed: string[]): AchievementDef[] {
  const out: AchievementDef[] = [];
  for (const a of data.list) {
    if (claimed.includes(a.id)) continue;
    if (!isDone(a, stats)) continue;
    const chain = data.byChain.get(a.chain) ?? [];
    if (a.chain !== 'secret' && a.chain !== 'milestone' && a.index > 1) {
      const prev = chain.find((c) => c.index === a.index - 1);
      if (prev && !claimed.includes(prev.id)) continue;
    }
    out.push(a);
  }
  return out;
}

export function nextInChain(data: AchData, chain: string, claimed: string[]): AchievementDef | null {
  const list = data.byChain.get(chain) ?? [];
  for (const a of list) if (!claimed.includes(a.id)) return a;
  return null;
}

export function chainProgress(data: AchData, chain: string, claimed: string[]): number {
  const list = data.byChain.get(chain) ?? [];
  return list.filter((a) => claimed.includes(a.id)).length;
}

export function categoryRows(data: AchData, category: string): AchievementDef[] {
  return data.list.filter((a) => a.category === category);
}

export function hashOf(id: string): number {
  return h(id);
}
