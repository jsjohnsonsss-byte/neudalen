import { describe, it, expect } from 'vitest';
import { Rng, streams, streamSeed } from '../src/sim/rng';
import { computeHit, tierWeight } from '../src/sim/combat';
import { resolveStats, BASE_STATS } from '../src/sim/stats';
import { validateContent, CARDS } from '../src/sim/content';
import { buildOffers } from '../src/sim/draft';
import { createRun, stepRun, snapshotHash, pickCard } from '../src/sim/run';
import { resolveTap, DEFAULT_TAP_CFG } from '../src/input/tapguard';

describe('rng', () => {
  it('потоки детерминированы и независимы', () => {
    const a = streams(42);
    const b = streams(42);
    expect(a.spawn.f()).toBe(b.spawn.f());
    expect(streamSeed(42, 'spawn')).not.toBe(streamSeed(42, 'loot'));
  });
});

describe('combat', () => {
  it('урон не ниже единицы и крит срабатывает по роллу', () => {
    const noCrit = computeHit({ dmg: 10, critChance: 0.05, critMul: 1.6, armor: 0.9, elementMul: 1 }, 0.9);
    expect(noCrit.amount).toBeGreaterThanOrEqual(1);
    const crit = computeHit({ dmg: 10, critChance: 0.5, critMul: 2, armor: 0, elementMul: 1 }, 0.1);
    expect(crit.crit).toBe(true);
    expect(crit.amount).toBe(20);
  });

  it('вес тира растёт', () => {
    expect(tierWeight('trash')).toBeLessThan(tierWeight('elite'));
  });
});

describe('stats', () => {
  it('add и mul применяются, значения клампятся', () => {
    const s = resolveStats(BASE_STATS, [
      { stat: 'dmg', op: 'mul', value: 2 },
      { stat: 'armor', op: 'add', value: 5 },
    ]);
    expect(s.dmg).toBe(BASE_STATS.dmg * 2);
    expect(s.armor).toBe(0.85);
  });
});

describe('content', () => {
  it('опись цела', () => {
    expect(validateContent()).toEqual([]);
  });
});

describe('draft', () => {
  it('три разные карты и уважение к стеку', () => {
    const rng = new Rng(7);
    const offers = buildOffers(
      CARDS,
      { level: 5, taken: {}, lastRun: {}, dryDrafts: 0, mainTag: 'weapon', luck: 0, weights: {} },
      rng
    );
    expect(offers.length).toBe(3);
    const ids = new Set(offers.map((c) => c.id));
    expect(ids.size).toBe(3);
  });

  it('pity выдаёт редкое после трёх сухих драфтов', () => {
    const rng = new Rng(11);
    const offers = buildOffers(
      CARDS,
      { level: 9, taken: {}, lastRun: {}, dryDrafts: 3, mainTag: 'weapon', luck: 0, weights: {} },
      rng
    );
    expect(offers.some((c) => ['rare', 'epic', 'mythic', 'unique'].includes(c.rarity))).toBe(true);
  });
});

describe('run', () => {
  it('два одинаковых seed дают одинаковый хеш', () => {
    const a = createRun(1234, 'flow');
    const b = createRun(1234, 'flow');
    for (let i = 0; i < 600; i++) {
      stepRun(a, { mx: 0.3, my: -0.2, active: false }, 16);
      stepRun(b, { mx: 0.3, my: -0.2, active: false }, 16);
      if (a.offers) {
        pickCard(a, 0);
        pickCard(b, 0);
      }
    }
    expect(snapshotHash(a)).toBe(snapshotHash(b));
  });
});

describe('tapguard', () => {
  const base = {
    startX: 200,
    startY: 400,
    endX: 200,
    endY: 400,
    dtMs: 100,
    pointerId: 1,
    activePointer: 1 as number | null,
    sinceSceneMs: 500,
    screenW: 400,
    screenH: 800,
  };

  it('чистый тап проходит', () => {
    expect(resolveTap(base).result).toBe('tap');
  });

  it('уехавший палец — drag', () => {
    expect(resolveTap({ ...base, endX: 200 + DEFAULT_TAP_CFG.maxMove + 5 }).result).toBe('drag');
  });

  it('призрачный тап после смены сцены отсекается', () => {
    expect(resolveTap({ ...base, sinceSceneMs: 50 }).result).toBe('ghost');
  });

  it('край экрана игнорируется', () => {
    expect(resolveTap({ ...base, startX: 5 }).result).toBe('edge');
  });

  it('второй палец не забирает ввод', () => {
    expect(resolveTap({ ...base, activePointer: 2 }).result).toBe('multitouch');
  });
});
