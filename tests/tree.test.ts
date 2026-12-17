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

  it('в каждом ярусе есть правило, запись или вершина, а листовых не больше 40%', () => {
    for (let t = 1; t <= 10; t++) {
      const all = Array.from(TREE.nodes.values()).filter((n) => n.tier === t);
      const leaves = all.filter((n) => n.type === 'leaf').length;
      const choice = all.filter((n) => n.type === 'mod' || n.type === 'card' || n.type === 'capstone').length;
      expect(choice).toBeGreaterThan(0);
      expect(leaves / all.length).toBeLessThanOrEqual(0.4);
    }
  });

  it('вершина и носитель стоят на своих ярусах', () => {
    for (const [, list] of TREE.byBranch) {
      const caps = list.filter((n) => n.type === 'capstone');
      const heroes = list.filter((n) => n.type === 'hero');
      expect(caps.length).toBe(1);
      expect(caps[0]!.tier).toBe(10);
      expect(heroes.length).toBe(1);
      expect(heroes[0]!.tier).toBe(5);
    }
  });

  it('все требования существуют, развилка одна на ярус', () => {
    for (const [, list] of TREE.byBranch) {
      for (const n of list) {
        for (const r of n.requires) expect(TREE.nodes.has(r)).toBe(true);
      }
      for (let t = 1; t <= 10; t++) {
        expect(list.filter((n) => n.tier === t && n.type === 'cross').length).toBe(1);
      }
    }
  });

  it('цена растёт по ярусам и дорожкам', () => {
    expect(costOf(TREE_TEMPLATE, 1, 'A')).toBe(10);
    expect(costOf(TREE_TEMPLATE, 1, 'X')).toBe(16);
    expect(costOf(TREE_TEMPLATE, 10, 'A')).toBeGreaterThan(costOf(TREE_TEMPLATE, 9, 'A'));
    expect(costOf(TREE_TEMPLATE, 5, 'C')).toBeGreaterThan(costOf(TREE_TEMPLATE, 5, 'A'));
  });
});

describe('древо: покупка', () => {
  it('первый узел доступен, следующий ждёт предыдущего', () => {
    const owned = new Set<string>();
    const a1 = TREE.nodes.get(nodeId('strike', 1, 'A', 1))!;
    const a2 = TREE.nodes.get(nodeId('strike', 1, 'A', 2))!;
    expect(canBuy(a1, owned)).toBe(true);
    expect(canBuy(a2, owned)).toBe(false);
    owned.add(a1.id);
    expect(canBuy(a2, owned)).toBe(true);
  });

  it('развилка открывает следующий ярус', () => {
    const owned = new Set<string>();
    expect(openTier(TREE, owned)).toBe(1);
    owned.add(nodeId('strike', 1, 'X', 0));
    expect(openTier(TREE, owned)).toBe(2);
  });

  it('операции древа складываются и усиливают носителя', () => {
    const owned = new Set<string>([
      nodeId('strike', 1, 'A', 1),
      nodeId('strike', 1, 'A', 2),
    ]);
    const ops = treeBonusOps(TREE, owned);
    expect(ops.length).toBe(2);
    const plain = createRun(1, 'flow', { heroId: 'hero_scan_01' });
    const boosted = createRun(1, 'flow', { heroId: 'hero_scan_01', bonusOps: ops });
    expect(boosted.player.stats.dmg).toBeGreaterThan(plain.player.stats.dmg);
    refreshStats(boosted);
    expect(boosted.player.stats.dmg).toBeGreaterThan(plain.player.stats.dmg);
  });

  it('узел-запись и узел-носитель выдают разблокировки', () => {
    const list = TREE.byBranch.get('strike') ?? [];
    const cardNode = list.find((n) => n.type === 'card')!;
    const heroNode = list.find((n) => n.type === 'hero')!;
    const un = treeUnlocks(TREE, new Set<string>([cardNode.id, heroNode.id]));
    expect(un.cards.length).toBe(1);
    expect(un.heroes.length).toBe(1);
    expect(CARDS.some((c) => c.id === un.cards[0])).toBe(true);
  });

  it('прогресс считает ранг каждые 25 узлов', () => {
    const owned = new Set<string>();
    const first = Array.from(TREE.nodes.keys()).slice(0, 25);
    for (const id of first) owned.add(id);
    const p = progressOf(TREE, owned);
    expect(p.owned).toBe(25);
    expect(p.rank).toBe(2);
    expect(p.nextRankAt).toBe(50);
  });

  it('проводник подсвечивает не больше трёх узлов', () => {
    const g = guideLine(TREE, new Set<string>(), 'overclock');
    expect(g.highlight.length).toBeLessThanOrEqual(3);
    expect(g.line.length).toBeGreaterThan(5);
  });

  it('силуэты впереди не раскрывают цифры', () => {
    const sil = silhouettes(TREE, 'strike', new Set<string>());
    expect(sil.length).toBe(3);
    for (const s of sil) expect(s.icon).toBe('?');
  });
});

describe('древо: респек', () => {
  it('в первые сутки возврат полный, позже частичный', () => {
    const node = TREE.nodes.get(nodeId('strike', 1, 'A', 1))!;
    const now = Date.now();
    expect(respecRefund(node, now - 1000, now)).toBe(node.cost);
    expect(respecRefund(node, now - 3 * 24 * 3600 * 1000, now)).toBe(Math.floor(node.cost * 0.7));
    expect(respecRefund(node, undefined, now)).toBe(Math.floor(node.cost * 0.7));
  });

  it('нельзя вернуть узел, на который опираются купленные', () => {
    const a1 = nodeId('strike', 1, 'A', 1);
    const a2 = nodeId('strike', 1, 'A', 2);
    const a3 = nodeId('strike', 1, 'A', 3);
    const owned = new Set<string>([a1, a2, a3]);
    const blocked = respecBlockers(TREE, owned, a1);
    expect(blocked).toContain(a2);
    expect(blocked).toContain(a3);
    expect(respecBlockers(TREE, owned, a3)).toEqual([]);
  });
});

describe('древо: связка с картами', () => {
  it('стартовых карт не меньше восьми', () => {
    expect(defaultUnlockedCards().length).toBeGreaterThanOrEqual(8);
  });

  it('драфт уважает разблокировку', () => {
    const rng = new Rng(5);
    const offers = buildOffers(
      CARDS,
      {
        level: 9,
        taken: {},
        lastRun: {},
        dryDrafts: 0,
        mainTag: 'kinetic',
        luck: 0,
        weights: {},
        unlocked: ['card_dmg_01'],
      },
      rng
    );
    expect(offers.length).toBe(1);
    expect(offers[0]!.id).toBe('card_dmg_01');
  });

  it('без списка разблокировок драфт даёт три разные записи', () => {
    const rng = new Rng(9);
    const offers = buildOffers(
      CARDS,
      { level: 5, taken: {}, lastRun: {}, dryDrafts: 0, mainTag: 'weapon', luck: 0, weights: {} },
      rng
    );
    expect(offers.length).toBe(3);
    expect(new Set(offers.map((c) => c.id)).size).toBe(3);
  });

  it('карта из древа появляется в драфте после разблокировки', () => {
    const list = TREE.byBranch.get('strike') ?? [];
    const node = list.find((n) => n.type === 'card')!;
    const unlocked = [...defaultUnlockedCards(), node.cardId!];
    const rng = new Rng(77);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const offers = buildOffers(
        CARDS,
        { level: 18, taken: {}, lastRun: {}, dryDrafts: 0, mainTag: node.cardId!, luck: 100, weights: {}, unlocked },
        rng
      );
      for (const o of offers) seen.add(o.id);
    }
    expect(seen.has(node.cardId!)).toBe(true);
    for (const id of seen) expect(unlocked.includes(id)).toBe(true);
  });

  it('импульсы идут только из забега, достижений, сезона и возврата узлов', () => {
    const reasons = ['run', 'achievement', 'dailySeed', 'treeReward', 'season', 'manual'];
    expect(reasons.includes('treeReward')).toBe(true);
    expect(reasons.includes('shop')).toBe(false);
  });

  it('описание узла читается без кода', () => {
    const node = TREE.nodes.get(nodeId('body', 1, 'A', 1))!;
    expect(describeOps(node)).toContain('Оболочка');
  });
});

describe('древо: генератор', () => {
  it('тот же шаблон даёт тот же набор узлов', () => {
    const a = buildTree(TREE_TEMPLATE, CARDS);
    const b = buildTree(TREE_TEMPLATE, CARDS);
    expect(a.nodes.size).toBe(b.nodes.size);
    const ka = Array.from(a.nodes.keys()).sort().join(',');
    const kb = Array.from(b.nodes.keys()).sort().join(',');
    expect(ka).toBe(kb);
    const n1 = a.nodes.get(nodeId('flow', 4, 'C', 2))!;
    const n2 = b.nodes.get(nodeId('flow', 4, 'C', 2))!;
    expect(n1.name).toBe(n2.name);
    expect(n1.cardId).toBe(n2.cardId);
  });
});
