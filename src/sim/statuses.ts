import tplRaw from '../content/progress/statuses.template.json';
import type { StatusDef, StatusTemplate } from './types';

export interface StatusData {
  list: StatusDef[];
  byId: Map<string, StatusDef>;
  byRank: Map<number, StatusDef[]>;
}

export const STATUS_TEMPLATE = tplRaw as unknown as StatusTemplate;

function frameOf(rank: number): string {
  return `frame_${rank}`;
}

export function buildStatuses(tpl: StatusTemplate): StatusData {
  const list: StatusDef[] = [];

  for (const rank of tpl.ranks) {
    const visibleIn =
      Array.isArray(rank.visibleIn) && rank.visibleIn.length > 0 ? rank.visibleIn : ['killfeed'];

    for (const cluster of rank.clusters) {
      const words =
        Array.isArray(cluster.words) && cluster.words.length > 0 ? cluster.words : [cluster.name];
      const stat =
        typeof cluster.stat === 'string' && cluster.stat.length > 0 ? cluster.stat : 'runs.total';

      for (let i = 0; i < cluster.steps.length; i++) {
        const raw = cluster.steps[i];
        const gte =
          typeof raw === 'number' ? Math.max(1, Math.round(raw)) : Math.max(1, Math.round(raw.gte));

        const baseName =
          typeof raw === 'number' ? words[i % words.length] ?? cluster.name : raw.name;

        const id = `st${rank.rank}_${cluster.id}_${String(i + 1).padStart(2, '0')}`;

        list.push({
          id,
          rank: rank.rank,
          cluster: cluster.id,
          index: i + 1,
          name: baseName,
          stat,
          gte,
          frame: frameOf(rank.rank),
          condition: { stat, gte },
          visibleIn,
          hint: `ранг ${rank.rank} · ${cluster.name} · нужно ${gte}`,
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
  for (const [, bucket] of byRank) {
    bucket.sort((a, b) => a.cluster.localeCompare(b.cluster) || a.index - b.index);
  }

  return { list, byId, byRank };
}

export function statusFor(
  data: StatusData,
  rank: number,
  cluster: string,
  index: number
): StatusDef | null {
  return data.byId.get(`st${rank}_${cluster}_${String(index).padStart(2, '0')}`) ?? null;
}

export function rankTitle(rank: number | StatusDef): string {
  const n = typeof rank === 'number' ? rank : rank.rank;
  const tpl = STATUS_TEMPLATE.ranks.find((r) => r.rank === n);
  return tpl ? tpl.name : `Ранг ${n}`;
}

export function isStatusOpen(def: StatusDef, stats: Record<string, number>): boolean {
  const current = stats[def.stat];
  return typeof current === 'number' && current >= def.gte;
}

export function unlockedStatuses(
  data: StatusData,
  stats: Record<string, number>,
  claimed: string[] = []
): StatusDef[] {
  const owned = new Set(claimed);
  return data.list.filter((s) => isStatusOpen(s, stats) && !owned.has(s.id));
}

export function nextStatus(
  data: StatusData,
  stats: Record<string, number>,
  claimed: string[] = []
): StatusDef | null {
  const owned = new Set(claimed);
  let best: StatusDef | null = null;
  let bestGap = Infinity;

  for (const s of data.list) {
    if (owned.has(s.id)) continue;
    if (isStatusOpen(s, stats)) continue;
    const current = stats[s.stat] ?? 0;
    const gap = s.gte - current;
    if (gap < bestGap) {
      bestGap = gap;
      best = s;
    }
  }

  return best;
}
