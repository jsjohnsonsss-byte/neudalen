import { describe, it, expect, beforeEach } from 'vitest';

const shim: Record<string, string> = {};

beforeEach(() => {
  for (const k of Object.keys(shim)) delete shim[k];
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => (k in shim ? (shim[k] as string) : null),
    setItem: (k: string, v: string) => {
      shim[k] = v;
    },
    removeItem: (k: string) => {
      delete shim[k];
    },
  };
});

import {
  ACH, ACHIEVEMENTS, ARTIFACTS, LOTTERY, SHOP, STATUSES, VIP, WHEEL,
  validateContent,
} from '../src/sim/content';
import { claimable, progressOf } from '../src/sim/achievements';
import { canSpin, freshWheel, spin, wheelEv } from '../src/sim/wheel';
import { splitPool, matches, numberFrom, drawNumber, odds } from '../src/sim/lottery';
import { buildArtifacts, countsByTier, rollDrop } from '../src/sim/artifacts';
import { ART_TPL } from '../src/sim/content';
import { Rng } from '../src/sim/rng';
import { LocalRepo } from '../src/store/localRepo';
import { freshSave } from '../src/store/db';
import { RepoError } from '../src/store/code';

describe('опись прогресса', () => {
  it('вся опись цела', () => {
    expect(validateContent()).toEqual([]);
  });

  it('352 достижения, 40 скрытых, 360 статусов', () => {
    expect(ACHIEVEMENTS.length).toBe(352);
    expect(ACHIEVEMENTS.filter((a) => a.hidden).length).toBe(40);
    expect(STATUSES.length).toBe(360);
  });

  it('цепочки идут лестницей', () => {
    for (const chain of ['depth', 'hunt', 'build', 'speed']) {
      const list = ACH.byChain.get(chain) ?? [];
      expect(list.length).toBe(25);
      for (let i = 1; i < list.length; i++) {
        expect(list[i]!.gte).toBeGreaterThan(list[i - 1]!.gte);
      }
    }
  });

  it('прогресс считается и условия выдаются', () => {
    const def = ACH.byChain.get('depth')![0]!;
    expect(progressOf(def, {}).pct).toBe(0);
    expect(progressOf(def, { 'runs.total': def.gte }).pct).toBe(100);
    const ready = claimable(ACH, { 'runs.total': 1000, 'kills.total': 1000 }, []);
    expect(ready.length).toBeGreaterThan(0);
  });
});

describe('колесо', () => {
  it('EV не больше 40 бит на спин', () => {
    expect(wheelEv(WHEEL)).toBeLessThanOrEqual(40);
  });

  it('лимит свободных спинов соблюдается', () => {
    const state = freshWheel();
    expect(canSpin(state, WHEEL, 'free')).toBe(true);
    let s = state;
    const rng = new Rng(3);
    for (let i = 0; i < WHEEL.freeSpins; i++) {
      s = spin(WHEEL, s, 'free', rng).state;
    }
    expect(canSpin(s, WHEEL, 'free')).toBe(false);
    expect(canSpin(s, WHEEL, 'ad')).toBe(true);
  });

  it('гарантия срабатывает на пороге', () => {
    const rng = new Rng(11);
    let s = { ...freshWheel(), pity: WHEEL.pityAfter - 1, used: 0, adUsed: 0 };
    const res = spin(WHEEL, s, 'free', rng);
    expect(res.result.pityHit).toBe(true);
    expect(res.result.slotId).toBe(WHEEL.pitySlot);
    s = res.state;
    expect(s.pity).toBe(0);
  });

  it('просроченный лимитસ даёт ошибку', () => {
    const rng = new Rng(5);
    const s = { ...freshWheel(), used: WHEEL.dailyCap, adUsed: WHEEL.adSpins };
    expect(() => spin(WHEEL, s, 'ad', rng)).toThrow();
  });
});

describe('артефакты', () => {
  it('240 артефактов с правильными тиражами', () => {
    const t = countsByTier(ARTIFACTS);
    expect(ARTIFACTS.length).toBe(240);
    expect(t.common).toBe(70);
    expect(t.uncommon).toBe(60);
    expect(t.rare).toBe(50);
    expect(t.epic).toBe(35);
    expect(t.mythic).toBe(20);
    expect(t.unique).toBe(5);
  });

  it('мифики имеют тираж 4, уникальные 1', () => {
    for (const a of ARTIFACTS) {
      if (a.tier === 'mythic') expect(a.maxSupply).toBe(4);
      if (a.tier === 'unique') expect(a.maxSupply).toBe(1);
      expect(a.provenance).toBe(true);
    }
  });

  it('генератор детерминирован', () => {
    const a = buildArtifacts(ART_TPL);
    const b = buildArtifacts(ART_TPL);
    expect(a.length).toBe(b.length);
    expect(a[0]!.name).toBe(b[0]!.name);
    expect(a[239]!.name).toBe(b[239]!.name);
  });

  it('дроп с гарантией выдаёт мифик на сороковом убийстве', () => {
    const rng = new Rng(21);
    const drop = {
      bossId: 'boss_admin',
      firstKill: 'uncommon' as const,
      pityAfter: 40,
      table: ARTIFACTS.map((a) => ({ tier: a.tier, w: a.dropWeight, itemId: a.id })),
    };
    const res = rollDrop(ARTIFACTS, drop, 40, rng);
    expect(res.tier).toBe('mythic');
    expect(res.pityHit).toBe(true);
  });
});

describe('лотерея', () => {
  it('доли в сумме дают единицу', () => {
    const s = LOTTERY.splitFive + LOTTERY.splitFour + LOTTERY.splitThree;
    expect(Math.abs(s - 1)).toBeLessThan(0.0001);
  });

  it('номер в диапазоне 11111…99999', () => {
    for (let i = 0; i < 50; i++) {
      const n = numberFrom(i * 7919, LOTTERY);
      expect(n).toBeGreaterThanOrEqual(11111);
      expect(n).toBeLessThanOrEqual(99999);
    }
  });

  it('совпадения считаются по хвосту', () => {
    expect(matches(12345, 12345)).toBe(5);
    expect(matches(12345, 92345)).toBe(4);
    expect(matches(12345, 99345)).toBe(3);
    expect(matches(11111, 22222)).toBe(0);
  });

  it('дележ 80/15/5 и остаток в резерв', () => {
    const split = splitPool(1000000, { five: 1, four: 2, three: 4 }, LOTTERY);
    expect(split.five).toBe(800000);
    expect(split.four).toBe(75000);
    expect(split.three).toBe(12500);
    expect(split.reserve).toBeGreaterThanOrEqual(0);
  });

  it('шансы убывают по тирам', () => {
    const o = odds(LOTTERY);
    expect(o.five).toBeLessThan(o.four);
    expect(o.four).toBeLessThan(o.three);
  });

  it('розыгрыш детерминирован', () => {
    expect(drawNumber(1)).toBe(drawNumber(1));
    expect(drawNumber(1)).not.toBe(drawNumber(2));
  });
});

describe('хранилище: экономика', () => {
  it('допуск не даёт боевую силу и продаётся за ключи', () => {
    expect(VIP.power).toBe(false);
    const r = new LocalRepo(freshSave());
    r.credit('keys', 50, 'achievement');
    const tier = VIP.tiers[0]!;
    const vip = r.vipBuy(tier.id);
    expect(vip.until).toBeGreaterThan(Date.now());
    expect(r.vipActive()).toBe(true);
  });

  it('магазин не продаёт игровое за ключи', () => {
    for (const e of SHOP.entries) {
      if (e.priceKeys > 0) {
        expect(e.itemId.startsWith('art_') || e.itemId.startsWith('cos_')).toBe(true);
      }
    }
  });

  it('пятое ядро в мире не появляется', () => {
    const r = new LocalRepo(freshSave());
    for (let i = 0; i < 4; i++) {
      const inst = r.grantItem('kern_panic', 'boss');
      r.state.items.find((x) => x.id === inst.id)!.tradableAfter = 0;
      r.transfer(inst.id, `o${i}`);
    }
    expect(() => r.grantItem('kern_panic', 'boss')).toThrow(RepoError);
  });

  it('достижение выдаёт награды и идемпотентно', () => {
    const r = new LocalRepo(freshSave());
    const def = ACH.byChain.get('depth')![0]!;
    r.state.stats['runs.total'] = def.gte;
    const rewards = r.claimAchievement(def.id);
    expect(rewards.length).toBeGreaterThan(0);
    expect(r.wallet().bits).toBeGreaterThan(0);
    expect(() => r.claimAchievement(def.id)).toThrow(RepoError);
  });

  it('достижение без условия не выдаётся', () => {
    const r = new LocalRepo(freshSave());
    const def = ACH.byChain.get('depth')![0]!;
    expect(() => r.claimAchievement(def.id)).toThrow(RepoError);
  });

  it('спин колеса начисляет и обновляет счётчик', () => {
    const r = new LocalRepo(freshSave());
    const res = r.wheelSpin('free');
    expect(res.result.slotId.length).toBeGreaterThan(0);
    expect(r.state.wheel.used).toBe(1);
  });

  it('банкнота требует три отметки рекламы', () => {
    const r = new LocalRepo(freshSave());
    for (let i = 0; i < LOTTERY.adsPerTicket; i++) r.ticketAdUsed();
    const t = r.ticketAdd();
    expect(t.number).toBeGreaterThanOrEqual(LOTTERY.minNumber);
    expect(t.number).toBeLessThanOrEqual(LOTTERY.maxNumber);
    expect(r.state.lottery.tickets.length).toBe(1);
  });

  it('розыгрыш считает совпадения и делит фонд', () => {
    const r = new LocalRepo(freshSave());
    for (let i = 0; i < LOTTERY.adsPerTicket; i++) r.ticketAdUsed();
    r.ticketAdd();
    const draw = r.lotteryDraw();
    expect(draw.number).toBeGreaterThanOrEqual(LOTTERY.minNumber);
    expect(draw.payouts.length).toBeGreaterThanOrEqual(0);
  });

  it('выстрел по надзирателю даёт артефакт или ноль', () => {
    const r = new LocalRepo(freshSave());
    const inst = r.bossKillDone('boss_admin');
    expect(r.state.bossKills).toBe(1);
    if (inst) expect(r.state.items.some((x) => x.id === inst.id)).toBe(true);
  });
});
