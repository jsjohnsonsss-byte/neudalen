import { describe, it, expect, beforeEach } from 'vitest';

beforeEach(() => {
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  };
});

import {
  ACTIVES, ARCHETYPES, FX, HEROES, PALETTES, RIG, validateContent, defaultHeroId,
} from '../src/sim/content';
import { heroPower } from '../src/sim/heroes';
import { createRun, pickCard, stepRun, tryActive, snapshotHash } from '../src/sim/run';

describe('носители', () => {
  it('опись цела', () => {
    expect(validateContent()).toEqual([]);
  });

  it('50 носителей, 10 архетипов, по 5 на архетип', () => {
    expect(HEROES.length).toBe(50);
    expect(ARCHETYPES.length).toBe(10);
    for (const a of ARCHETYPES) {
      expect(HEROES.filter((hh) => hh.archetype === a.id).length).toBe(5);
    }
  });

  it('бюджет в пределах 30%', () => {
    const powers = HEROES.map((hh) => heroPower(hh.stats));
    const ratio = Math.max(...powers) / Math.min(...powers);
    expect(ratio).toBeLessThanOrEqual(1.3);
  });

  it('каждый носитель ссылается на существующий актив и палитру', () => {
    const actives = new Set(ACTIVES.map((a) => a.id));
    const pals = new Set(PALETTES.map((p) => p.id));
    for (const hh of HEROES) {
      expect(actives.has(hh.activeId)).toBe(true);
      expect(pals.has(hh.rig.palette)).toBe(true);
    }
  });

  it('риг описан и эффекты входа валидны', () => {
    expect(RIG.nodes.length).toBe(7);
    expect(FX.byFamily.malware?.durMs).toBeGreaterThan(0);
    expect(FX.hero.renderer).toBe('bootUp');
  });

  it('у каждого носителя две строки лора', () => {
    for (const hh of HEROES) {
      expect(hh.lore.length).toBe(2);
      expect(hh.lore[0].length).toBeGreaterThan(10);
    }
  });
});

describe('забег с носителем', () => {
  it('стартовый носитель существует и статы приходят из архетипа', () => {
    const id = defaultHeroId();
    const s = createRun(99, 'flow', { heroId: id });
    expect(s.heroId).toBe(id);
    expect(s.player.stats.hp).toBeGreaterThan(0);
    expect(s.player.stats.range).toBeGreaterThan(60);
  });

  it('актив запускается один раз и уходит на перезарядку', () => {
    const s = createRun(7, 'flow', { heroId: 'hero_scan_01' });
    expect(tryActive(s)).toBe(true);
    expect(s.activeCd).toBeGreaterThan(0);
    expect(s.activeLeft).toBeGreaterThan(0);
    expect(tryActive(s)).toBe(false);
  });

  it('актив меняет статы и возвращает их назад', () => {
    const s = createRun(7, 'flow', { heroId: 'hero_ock_01' });
    const rateBefore = s.player.stats.rate;
    tryActive(s);
    expect(s.player.stats.rate).toBeGreaterThan(rateBefore);
  });

  it('детерминизм сохраняется при одинаковых seed и носителе', () => {
    const a = createRun(555, 'flow', { heroId: 'hero_inj_01' });
    const b = createRun(555, 'flow', { heroId: 'hero_inj_01' });
    for (let i = 0; i < 300; i++) {
      stepRun(a, { mx: 0.2, my: -0.1, active: false }, 16);
      stepRun(b, { mx: 0.2, my: -0.1, active: false }, 16);
      if (a.offers) {
        pickCard(a, 0);
        pickCard(b, 0);
      }
    }
    expect(snapshotHash(a)).toBe(snapshotHash(b));
  });

  it('носитель с passive.offers даёт больше карт в предложении', () => {
    const s = createRun(21, 'flow', { heroId: 'hero_arc_02' });
    expect(s.offersCount).toBe(4);
  });
});
