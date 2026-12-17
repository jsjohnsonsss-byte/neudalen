import { describe, it, expect, beforeEach } from 'vitest';

beforeEach(() => {
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  };
});

import {
  CARDS, TREE, TREE_TEMPLATE, defaultUnlockedCards, validateContent,
} from '../src/sim/content';
import {
  buildTree, canBuy, costOf, describeOps, guideLine, nodeId, openTier,
  progressOf, respecBlockers, respecRefund, silhouettes, treeBonusOps, treeUnlocks,
} from '../src/sim/tree';
import { buildOffers } from '../src/sim/draft';
import { Rng } from '../src/sim/rng';
import { createRun, refreshStats } from '../src/sim/run';

describe('древо: структура', () => {
  it('опись вместе с древом цела', () => {
    expect(validateContent()).toEqual([]);
  });

  it('1000 узлов, по 100 на ветвь, по 10 в ярусе', () => {
    expect(TREE.nodes.size).toBe(1000);
    expect(TREE.byBranch.size).toBe(10);
    for (const [, list] of TREE.byBranch) {
      expect(list.length).toBe(100);
      for (let t = 1; t <= 10; t++) expect(list.filter((n) => n.tier === t).length).toBe(10);
    }
  });

  it('в каждом ярусе есть выбор, листовых не больше 40%', () => {
    for (let t = 1; t <= 10; t++) {
      const all = Array.from(TREE.nodes.values()).filter((n) => n.tier === t);
      const leaves = all.filter((n) => n.type === 'leaf').length;
      const choice = all.filter((n) => n.type === 'mod' || n.type === 'card' || n.type === 'capstone').length;
      expect(choice).toBeGreaterThan(0);
      expect(leaves / all.length).toBeLessThanOrEqual(0.4);
    }
  });

  it('вершина на 10-м ярусе, носитель на 5-м', () => {
    for (const [, list] of TREE.byBranch) {
      expect(list.filter((n) => n.type === 'capstone').length).toBe(1);
      expect(list.filter((n) => n.type === 'capstone')[0]!.tier).toBe(10);
      expect(list.filter((n) => n.type === 'hero').length).toBe(1);
      expect(list.filter((n) => n.type === 'hero')[0]!.tier).toBe(5);
    }
  });

  it('требования существуют, развилка одна на ярус', () => {
    for (const [, list] of TREE.byBranch) {
      for (const n of list) for (const r of n.requires) expect(TREE.nodes.has(r)).toBe(true);
      for (let t = 1; t <= 10; t++) expect(list.filter((n) => n.tier === t && n.type === 'cross').length).toBe(1);
    }
  });

  it('цена растёт', () => {
    expect(costOf(TREE_TEMPLATE, 1, 'A')).toBe(10);
    expect(costOf(TREE_TEMPLATE, 1, 'X')).toBe(16);
    expect(costOf(TREE_TEMPLATE, 10, 'A')).toBeGreaterThan(costOf(TREE_TEMPLATE, 9, 'A'));
  });
});

describe('древо: покупка и респек', () => {
  it('цепочка узлов открывается последовательно', () => {
    const owned = new Set<string>();
    const a1 = TREE.nodes.get(nodeId('strike', 1, 'A', 1))!;
    const a2 = TREE.nodes.get(nodeId('strike', 1, 'A', 2))!;
    expect(canBuy(a1, owned)).toBe(true);
    expect(canBuy(a2, owned)).toBe(false);
    owned.add(a1.id);
    expect(canBuy(a2, owned)).toBe(true);
  });

  it('развилка открывает ярус', () => {
    const owned = new Set<string>();
    expect(openTier(TREE, owned)).toBe(1);
    owned.add(nodeId('strike', 1, 'X', 0));
    expect(openTier(TREE, owned)).toBe(2);
  });

  it('операции древа усиливают носителя', () => {
    const owned = new Set<string>([nodeId('strike', 1, 'A', 1), nodeId('strike', 1, 'A', 2)]);
    const plain = createRun(1, 'flow', { heroId: 'hero_scan_01' });
    const boosted = createRun(1, 'flow', { heroId: 'hero_scan_01', bonusOps: treeBonusOps(TREE, owned) });
    expect(boosted.player.stats.dmg).toBeGreaterThan(plain.player.stats.dmg);
    refreshStats(boosted);
    expect(boosted.player.stats.dmg).toBeGreaterThan(plain.player.stats.dmg);
  });

  it('возврат полный в первые сутки и 70% позже', () => {
    const node = TREE.nodes.get(nodeId('strike', 1, 'A', 1))!;
    const now = Date.now();
    expect(respecRefund(node, now - 1000, now)).toBe(node.cost);
    expect(respecRefund(node, now - 3 * 24 * 3600 * 1000, now)).toBe(Math.floor(node.cost * 0.7));
  });

  it('нельзя вернуть узел с зависимыми', () => {
    const owned = new Set<string>([nodeId('strike', 1, 'A', 1), nodeId('strike', 1, 'A', 2)]);
    expect(respecBlockers(TREE, owned, nodeId('strike', 1, 'A', 1)).length).toBe(1);
    expect(respecBlockers(TREE, owned, nodeId('strike', 1, 'A', 2))).toEqual([]);
  });

  it('ранг каждые 25 узлов, силуэты без цифр', () => {
    const owned = new Set<string>(Array.from(TREE.nodes.keys()).slice(0, 25));
    expect(progressOf(TREE, owned).rank).toBe(2);
    const sil = silhouettes(TREE, 'strike', new Set<string>());
    expect(sil.length).toBe(3);
    for (const s of sil) expect(s.icon).toBe('?');
  });

  it('проводник подсвечивает не больше трёх', () => {
    expect(guideLine(TREE, new Set<string>(), 'overclock').highlight.length).toBeLessThanOrEqual(3);
  });

  it('узел-карта и узел-носитель выдают разблокировки', () => {
    const list = TREE.byBranch.get('strike') ?? [];
    const un = treeUnlocks(TREE, new Set<string>([
      list.find((n) => n.type === 'card')!.id,
      list.find((n) => n.type === 'hero')!.id,
    ]));
    expect(un.cards.length).toBe(1);
    expect(un.heroes.length).toBe(1);
  });

  it('описание узла читается', () => {
    expect(describeOps(TREE.nodes.get(nodeId('body', 1, 'A', 1))!)).toContain('Оболочка');
  });
});

describe('древо: связка с картами', () => {
  it('стартовых карт не меньше восьми', () => {
    expect(defaultUnlockedCards().length).toBeGreaterThanOrEqual(8);
  });

  it('драфт уважает разблокировку', () => {
    const offers = buildOffers(
      CARDS,
      { level: 9, taken: {}, lastRun: {}, dryDrafts: 0, mainTag: 'kinetic', luck: 0, weights: {}, unlocked: ['card_dmg_01'] },
      new Rng(5)
    );
    expect(offers.length).toBe(1);
    expect(offers[0]!.id).toBe('card_dmg_01');
  });

  it('без списка драфт даёт три разные записи', () => {
    const offers = buildOffers(
      CARDS,
      { level: 5, taken: {}, lastRun: {}, dryDrafts: 0, mainTag: 'weapon', luck: 0, weights: {} },
      new Rng(9)
    );
    expect(offers.length).toBe(3);
    expect(new Set(offers.map((c) => c.id)).size).toBe(3);
  });

  it('генератор детерминирован', () => {
    const a = buildTree(TREE_TEMPLATE, CARDS);
    const b = buildTree(TREE_TEMPLATE, CARDS);
    expect(Array.from(a.nodes.keys()).sort().join(',')).toBe(Array.from(b.nodes.keys()).sort().join(','));
    expect(a.nodes.get(nodeId('flow', 4, 'C', 2))!.name).toBe(b.nodes.get(nodeId('flow', 4, 'C', 2))!.name);
  });
});
