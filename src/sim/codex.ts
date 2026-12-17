import overrides from '../content/codex.json';
import type { BossDef, CodexEntry, EnemyDef, Family, Tier } from './types';

type Override = { lines?: [string, string]; unlock?: { type: CodexEntry['unlock']['type']; value: number | string } };

const OVR = overrides as unknown as Record<string, Override>;

const LINE_ONE: Record<Family, string> = {
  malware: 'Обломок чужой сессии, всё ещё пытается работать.',
  garbage: 'То, что система выбросила, но не успела стереть.',
  daemons: 'Служба, которой забыли отдать приказ остановиться.',
  threads: 'Поток, ждущий ответа от того, чего уже нет.',
  bots: 'Механизм без задачи. Ищет, кому помешать.',
  firewall: 'Стена, пережившая то, что должна была защищать.',
  glitch: 'Ошибка, которая научилась двигаться.',
  cryptid: 'Запись, которую перестали открывать. Живёт этим.',
  admin: 'Тот, кому оставили права.',
};

const LINE_TWO: Record<Tier, string> = {
  trash: 'Мелкий. Не стоит внимания, но мешает.',
  normal: 'Держится дольше, чем следовало.',
  elite: 'Отмечен в описи как угроза слою.',
  miniboss: 'Права выше того слоя, где он заперт.',
};

const UNLOCK: Record<Tier, number> = { trash: 1, normal: 2, elite: 1, miniboss: 1 };

function num(i: number): string {
  return 'cx' + String(i + 1).padStart(3, '0');
}

export function buildCodex(enemies: EnemyDef[], bosses: BossDef[]): CodexEntry[] {
  const out: CodexEntry[] = [];
  let i = 0;

  for (const e of enemies) {
    const o = OVR[e.id];
    out.push({
      id: e.id,
      number: num(i++),
      title: e.name,
      family: e.family,
      kind: 'enemy',
      lines: o?.lines ?? [LINE_ONE[e.family], LINE_TWO[e.tier]],
      unlock: o?.unlock ?? { type: 'kills', value: UNLOCK[e.tier] },
      color: e.color,
      form: e.form,
    });
  }

  for (const b of bosses) {
    const o = OVR[b.id];
    out.push({
      id: b.id,
      number: num(i++),
      title: b.name,
      family: b.family,
      kind: 'boss',
      lines: o?.lines ?? [b.intro[0], b.intro[1]],
      unlock: o?.unlock ?? { type: 'story', value: `chapter_${b.chapter}` },
      color: b.color,
      form: b.form,
    });
  }

  return out;
}
