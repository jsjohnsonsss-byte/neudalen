import type { StatusDef, StatusTemplate } from './types';

export interface StatusData {
  list: StatusDef[];
  byId: Map<string, StatusDef>;
  byRank: Map<number, StatusDef[]>;
}

export function buildStatuses(tpl: StatusTemplate): StatusData {
  const list: StatusDef[] = [];

  for (const rank of tpl.ranks) {
    for (const cl of tpl.clusters) {
      for (let i = 1; i <= 6; i++) {
        const gte = Math.max(1, Math.round(cl.base * Math.pow(rank.rank, 1.35) * Math.pow(cl.growth, i - 1)));
        const word = cl.words[i - 1] ?? `Ступень ${i}`;
        list.push({
          id: `st_${cl.id}_${rank.rank}_${i}`,
          rank: rank.rank,
          cluster: cl.id,
          index: i,
          name: `${rank.title} · ${word}`,
          frame: rank.frame,
          visibleIn: rank.visibleIn,
          stat: cl.stat,
          gte,
          rewardBits: Math.round(20 * rank.rank * (1 + 0.2 * i)),
        });
      }
    }
  }

  const byId = new Map<string, StatusDef>(list.map((s) => [s.id, s]));
  const byRank = new Map<number, StatusDef[]>();
  for (const s of list) {
    const bucket = byRank.get(s.rank) ?? [];
    bucket.push(s);
    byRank.set(s.rank, bucket);
  }
  return { list, byId, byRank };
}

export function unlockedStatuses(
  data: StatusData,
  stats: Record<string, number>,
  owned: string[]
): StatusDef[] {
  return data.list.filter((s) => owned.includes(s.id) || (stats[s.stat] ?? 0) >= s.gte);
}

export function nextStatus(data: StatusData, cluster: string, stats: Record<string, number>): StatusDef | null {
  const list = data.list.filter((s) => s.cluster === cluster).sort((a, b) => a.gte - b.gte);
  for (const s of list) if ((stats[s.stat] ?? 0) < s.gte) return s;
  return null;
}

export function visibleWhere(s: StatusDef, place: string): boolean {
  if (s.visibleIn.includes('all')) return true;
  return s.visibleIn.includes(place);
}

export function rankTitle(data: StatusData, rank: number): string {
  const first = data.list.find((s) => s.rank === rank);
  if (!first) return `ранг ${rank}`;
  return first.name.split(' · ')[0] ?? `ранг ${rank}`;
}
