import tplRaw from '../content/progress/statuses.template.json';
import type { StatusDef, StatusTemplate } from './types';

export interface StatusData {
  list: StatusDef[];
  byId: Map<string, StatusDef>;
  byRank: Map<number, StatusDef[]>;
}

export const STATUS_TEMPLATE = tplRaw as unknown as StatusTemplate;

export function buildStatuses(tpl: StatusTemplate): StatusData {
  const list: StatusDef[] = [];

  for (const rank of tpl.ranks) {
    for (const cluster of rank.clusters) {
      const words = cluster.words.length > 0 ? cluster.words : [cluster.name];

      for (let i = 0; i < cluster.steps.length; i++) {
        const raw = cluster.steps[i];
        const gte =
          typeof raw === 'number'
            ? Math.max(1, Math.round(raw))
            : Math.max(1, Math.round(raw.gte));

        const baseName =
          typeof raw === 'number'
            ? words[i % words.length] ?? cluster.name
            : raw.name;

        const id = `st${rank.rank}_${cluster.id}_${String(i + 1).padStart(2, '0')}`;

        list.push({
          id,
          rank: rank.rank,
          cluster: cluster.id,
          index: i + 1,
          name: `${baseName}`,
          condition: { stat: cluster.stat, gte },
          visibleIn: rank.visibleIn.length > 0 ? rank.visibleIn : ['killfeed'],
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
  for (const [, bucket] of byRank) bucket.sort((a, b) => a.cluster.localeCompare(b.cluster) || a.index - b.index);

  return { list, byId, byRank };
}

export function statusFor(data: StatusData, rank: number, cluster: string, index: number): StatusDef | null {
  return data.byId.get(`st${rank}_${cluster}_${String(index).padStart(2, '0')}`) ?? null;
}
