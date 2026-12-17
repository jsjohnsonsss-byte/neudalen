import { describe, it, expect, beforeEach } from 'vitest';

beforeEach(() => {
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  };
});

import {
  ATTACKS,
  BOSSES,
  CODEX,
  ENEMIES,
  validateContent,
} from '../src/sim/content';
import { BEHAVIOR_BY_ID, BEHAVIORS } from '../src/sim/behavior';

describe('опись', () => {
  it('цела', () => {
    expect(validateContent()).toEqual([]);
  });

  it('104 сущности и 13 боссов', () => {
    expect(ENEMIES.length).toBe(104);
    expect(BOSSES.length).toBe(13);
  });

  it('семейства совпадают с планом', () => {
    const count = (f: string): number => ENEMIES.filter((e) => e.family === f).length;
    expect(count('malware')).toBe(18);
    expect(count('garbage')).toBe(14);
    expect(count('daemons')).toBe(12);
    expect(count('threads')).toBe(12);
    expect(count('bots')).toBe(10);
    expect(count('firewall')).toBe(10);
    expect(count('glitch')).toBe(10);
    expect(count('cryptid')).toBe(10);
    expect(count('admin')).toBe(8);
  });

  it('кодекс покрывает всех', () => {
    expect(CODEX.length).toBe(117);
    const numbers = new Set(CODEX.map((c) => c.number));
    expect(numbers.size).toBe(117);
  });

  it('у каждой сущности есть поведение из реестра', () => {
    for (const e of ENEMIES) {
      expect(BEHAVIOR_BY_ID.has(e.behavior ?? 'seek_direct')).toBe(true);
    }
    expect(BEHAVIORS.length).toBe(12);
  });

  it('атаки боссов существуют и фаз ровно три', () => {
    const ids = new Set(ATTACKS.map((a) => a.id));
    for (const b of BOSSES) {
      expect(b.phases.length).toBe(3);
      for (const p of b.phases) for (const a of p.attacks) expect(ids.has(a)).toBe(true);
    }
  });

  it('каждый босс привязан к главе 1…12', () => {
    const chapters = new Set(BOSSES.map((b) => b.chapter));
    expect(chapters.has(1)).toBe(true);
    expect(chapters.has(12)).toBe(true);
  });
});
