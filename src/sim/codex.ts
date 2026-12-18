import { loreFor } from './lore';
import type { BossDef, CodexEntry, EnemyDef } from './types';

function num(i: number): string {
  return 'cx' + String(i + 1).padStart(3, '0');
}

function killNeed(tier: string): number {
  if (tier === 'trash') return 1;
  if (tier === 'normal') return 2;
  if (tier === 'elite') return 1;
  return 1;
}

export function buildCodex(enemies: EnemyDef[], bosses: BossDef[]): CodexEntry[] {
  const out: CodexEntry[] = [];
  let i = 0;

  for (const e of enemies) {
    const lines = loreFor(e.id, e.name, e.family, e.tier, 'enemy');
    out.push({
      id: e.id,
      number: num(i++),
      title: e.name,
      family: e.family,
      kind: 'enemy',
      lines,
      unlock: { type: 'kills', value: killNeed(e.tier) },
      color: e.color,
      form: e.form,
    });
  }

  for (const b of bosses) {
    const lines = loreFor(b.id, b.name, b.family, 'miniboss', 'boss');
    out.push({
      id: b.id,
      number: num(i++),
      title: b.name,
      family: b.family,
      kind: 'boss',
      lines,
      unlock: { type: 'story', value: `chapter_${b.chapter}` },
      color: b.color,
      form: b.form,
    });
  }

  return out;
}
