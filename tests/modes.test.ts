import { describe, it, expect, beforeEach } from 'vitest';

beforeEach(() => {
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  };
});

import { MODES, CAMPAIGN, validateContent, ENEMY_BY_ID, MODE_BY_ID } from '../src/sim/content';
import {
  advance, chapterOf, currentNode, emptyProgress, highestCleared,
  isCampaignFinished, modeLockLabel, modeUnlocked, silentCount, totalNodes,
} from '../src/sim/campaign';
import { createRun, stepRun, runResult } from '../src/sim/run';

describe('режимы', () => {
  it('опись цела', () => {
    expect(validateContent()).toEqual([]);
  });

  it('18 режимов, 1 вдвоём, 5 сетевых', () => {
    expect(MODES.length).toBe(18);
    expect(MODES.filter((m) => m.net === 'pass').length).toBe(1);
    expect(MODES.filter((m) => m.net === 'seed').length).toBe(5);
  });

  it('у каждого режима есть враги и валидные главы открытия', () => {
    for (const m of MODES) {
      expect(m.enemyPool.length).toBeGreaterThan(0);
      for (const id of m.enemyPool) expect(ENEMY_BY_ID.has(id)).toBe(true);
      const ch = m.unlock?.chapter ?? 1;
      expect(ch).toBeGreaterThanOrEqual(1);
      expect(ch).toBeLessThanOrEqual(12);
      expect(m.winSec).toBeLessThanOrEqual(m.durationSec);
    }
  });

  it('режимы открываются по главам', () => {
    const p = emptyProgress();
    expect(modeUnlocked(MODE_BY_ID.get('flow')!, p)).toBe(true);
    expect(modeUnlocked(MODE_BY_ID.get('pressure')!, p)).toBe(false);
    expect(modeLockLabel(MODE_BY_ID.get('pressure')!, p)).toContain('2');
    const p2 = { ...p, chapter: 2 };
    expect(modeUnlocked(MODE_BY_ID.get('pressure')!, p2)).toBe(true);
  });
});

describe('контур', () => {
  it('12 глав, 45 узлов, 9 тихих, 3 финала', () => {
    expect(CAMPAIGN.chapters.length).toBe(12);
    expect(totalNodes(CAMPAIGN)).toBe(45);
    expect(silentCount(CAMPAIGN)).toBe(9);
    expect(CAMPAIGN.endings.length).toBe(3);
  });

  it('в каждой главе 3…5 узлов и есть босс', () => {
    for (const ch of CAMPAIGN.chapters) {
      expect(ch.nodes.length).toBeGreaterThanOrEqual(3);
      expect(ch.nodes.length).toBeLessThanOrEqual(5);
      expect(ch.nodes.some((n) => n.kind === 'boss')).toBe(true);
    }
  });

  it('прогресс идёт по узлам и переходит в следующую главу', () => {
    let p = emptyProgress();
    const ch1 = chapterOf(CAMPAIGN, 1)!;
    const first = ch1.nodes[0]!;
    p = advance(CAMPAIGN, p, first.id);
    expect(p.node).toBe(1);
    expect(p.cleared).toContain(first.id);

    for (const n of ch1.nodes.slice(1)) p = advance(CAMPAIGN, p, n.id);
    expect(p.chapter).toBe(2);
    expect(p.node).toBe(0);
    expect(highestCleared(CAMPAIGN, p)).toBe(1);
  });

  it('пройденный контур даёт финал', () => {
    let p = emptyProgress();
    for (const ch of CAMPAIGN.chapters) for (const n of ch.nodes) p = advance(CAMPAIGN, p, n.id);
    expect(highestCleared(CAMPAIGN, p)).toBe(12);
    expect(isCampaignFinished(CAMPAIGN, p)).toBe(false);
    p = { ...p, endings: ['keep'] };
    expect(isCampaignFinished(CAMPAIGN, p)).toBe(true);
  });

  it('начальный узел нулевой главы — тихая запись', () => {
    const p = emptyProgress();
    const node = currentNode(CAMPAIGN, p);
    expect(node).not.toBeNull();
    expect(node?.kind).toBe('silent');
  });
});

describe('босс в забеге', () => {
  it('босс появляется и победа приходит после его смерти', () => {
    const s = createRun(123, 'campaign', { heroId: 'hero_scan_01', bossId: 'boss_panic_core' });
    stepRun(s, { mx: 0, my: 0, active: false }, 16);
    expect(s.enemies.some((e) => e.isBoss)).toBe(true);
    expect(s.status).toBe('running');

    const boss = s.enemies.find((e) => e.isBoss)!;
    boss.hp = 0;
    stepRun(s, { mx: 0, my: 0, active: false }, 16);
    expect(s.status).toBe('won');
    const r = runResult(s);
    expect(r.bossId).toBe('boss_panic_core');
    expect(r.status).toBe('won');
  });

  it('без босса забег идёт по таймеру', () => {
    const s = createRun(77, 'flow', { heroId: 'hero_scan_01' });
    expect(s.bossId).toBeNull();
    expect(s.enemies.length).toBe(0);
  });
});
