import type { CampaignChapter, CampaignData, CampaignNode, EndingDef, ModeDef } from './types';

export interface CampaignProgress {
  chapter: number;
  node: number;
  cleared: string[];
  endings: string[];
}

export function emptyProgress(): CampaignProgress {
  return { chapter: 1, node: 0, cleared: [], endings: [] };
}

export function chapterOf(data: CampaignData, index: number): CampaignChapter | null {
  return data.chapters.find((c) => c.index === index) ?? null;
}

export function currentNode(data: CampaignData, p: CampaignProgress): CampaignNode | null {
  const ch = chapterOf(data, p.chapter);
  if (!ch) return null;
  return ch.nodes[p.node] ?? null;
}

export function chapterNodes(data: CampaignData, index: number): CampaignNode[] {
  return chapterOf(data, index)?.nodes ?? [];
}

export function silentCount(data: CampaignData): number {
  let n = 0;
  for (const ch of data.chapters) for (const node of ch.nodes) if (node.kind === 'silent') n += 1;
  return n;
}

export function totalNodes(data: CampaignData): number {
  let n = 0;
  for (const ch of data.chapters) n += ch.nodes.length;
  return n;
}

export function highestCleared(data: CampaignData, p: CampaignProgress): number {
  let top = 0;
  for (const ch of data.chapters) {
    if (ch.nodes.every((n) => p.cleared.includes(n.id))) top = Math.max(top, ch.index);
  }
  return top;
}

export function isCampaignFinished(data: CampaignData, p: CampaignProgress): boolean {
  return highestCleared(data, p) >= data.chapters.length && p.endings.length > 0;
}

export function advance(data: CampaignData, p: CampaignProgress, nodeId: string): CampaignProgress {
  const cleared = p.cleared.includes(nodeId) ? p.cleared.slice() : [...p.cleared, nodeId];
  const ch = chapterOf(data, p.chapter);
  if (!ch) return { ...p, cleared };

  const nextNode = p.node + 1;
  if (nextNode < ch.nodes.length) {
    return { ...p, cleared, node: nextNode };
  }
  const nextChapter = p.chapter + 1;
  if (nextChapter > data.chapters.length) {
    return { ...p, cleared, chapter: data.chapters.length, node: ch.nodes.length - 1 };
  }
  return { ...p, cleared, chapter: nextChapter, node: 0 };
}

export function endingOf(data: CampaignData, key: string): EndingDef | null {
  return data.endings.find((e) => e.key === key) ?? null;
}

export function modeUnlocked(mode: ModeDef, p: CampaignProgress): boolean {
  const need = mode.unlock?.chapter ?? 1;
  return p.chapter >= need;
}

export function modeLockLabel(mode: ModeDef, p: CampaignProgress): string {
  const need = mode.unlock?.chapter ?? 1;
  return modeUnlocked(mode, p) ? '' : `нужен контур ${need}`;
}

export function eligibleModes(modes: readonly ModeDef[], p: CampaignProgress): ModeDef[] {
  return modes.filter((m) => modeUnlocked(m, p));
}

export function passMode(modes: readonly ModeDef[]): ModeDef | null {
  return modes.find((m) => m.net === 'pass') ?? null;
}

export function liveModes(modes: readonly ModeDef[]): ModeDef[] {
  return modes.filter((m) => m.net === 'seed');
}

export function offlineModes(modes: readonly ModeDef[]): ModeDef[] {
  return modes.filter((m) => m.net !== 'seed');
}

export function modeNetLabel(mode: ModeDef): string {
  if (mode.net === 'seed') return 'нужен канал';
  if (mode.net === 'pass') return 'вдвоём';
  return 'один';
}

export function nodeProgressLabel(p: CampaignProgress): string {
  return `контур ${p.chapter} · узел ${p.node + 1}`;
}
