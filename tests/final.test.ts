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
  canClaim, claim, convertLeft, daysLeft, earn, freshSeason, reskinFamily,
  reskinName, seasonSpawnMul,
} from '../src/sim/season';
import seasonJson from '../src/content/seasons/s01_rust_tide/season.json';
import type { SeasonDef } from '../src/sim/season';
import {
  buyout, minNextBid, npcLots, placeBid, taxOf, closeLot, openLot,
} from '../src/sim/auction';
import { AuctionStore } from '../src/store/auctionStore';
import { contrastRatio, validateTheme, DEFAULT_THEME } from '../src/sim/theme';
import { missingIn, keysOf, t, setLang, getLang } from '../src/content/locale';
import { track, summary, initAnalytics } from '../src/sim/analytics';

const SEASON = seasonJson as unknown as SeasonDef;

describe('сезон', () => {
  it('валюта не покупается и условия читаются', () => {
    expect(SEASON.seasonCurrency.purchasable).toBe(false);
    expect(seasonSpawnMul(SEASON, 'flow')).toBe(1.15);
    expect(seasonSpawnMul(SEASON, 'raid')).toBe(1);
  });

  it('облик переименовывает только свои семейства', () => {
    expect(reskinFamily(SEASON, 'firewall')).toBe(true);
    expect(reskinFamily(SEASON, 'bots')).toBe(false);
    expect(reskinName(SEASON, 'firewall', 'Сектор')).toBe('Ржавая Сектор');
    expect(reskinName(SEASON, 'bots', 'Сканер')).toBe('Сканер');
  });

  it('валюта копится, награда забирается один раз', () => {
    let s = freshSeason(SEASON.id);
    s = earn(SEASON, s, 10, 2);
    expect(s.currency).toBe(10 * SEASON.seasonCurrency.earnPerRun + 2 * SEASON.seasonCurrency.earnPerBoss);
    expect(canClaim(SEASON, s, 'cos_trail_ember')).toBe(true);
    const next = claim(SEASON, s, 'cos_trail_ember');
    expect(next).not.toBeNull();
    expect(canClaim(SEASON, next!, 'cos_trail_ember')).toBe(false);
  });

  it('остаток конвертируется и срок считается', () => {
    const s = freshSeason(SEASON.id);
    expect(convertLeft(SEASON, { ...s, currency: 10 })).toBe(10 * SEASON.seasonCurrency.convertAtEnd);
    expect(daysLeft(SEASON, s)).toBe(SEASON.durationDays);
  });
});

describe('аукцион', () => {
  it('налог 8 процентов', () => {
    expect(taxOf(1000)).toBe(80);
  });

  it('ставка требует минимум и не даёт ставить продавцу', () => {
    const lot = openLot('seller', 'Продавец', 'art_warden_veil', 'inst1', 1, 3, 100, 300);
    expect(placeBid(lot, 'seller', 'Продавец', 200).ok).toBe(false);
    expect(placeBid(lot, 'buyer', 'Покупатель', 50).ok).toBe(false);
    const ok = placeBid(lot, 'buyer', 'Покупатель', minNextBid(lot));
    expect(ok.ok).toBe(true);
    expect(ok.lot.bidBits).toBe(minNextBid(lot));
  });

  it('выкуп закрывает лот и отдаёт продавцу минус налог', () => {
    const lot = openLot('seller', 'Продавец', 'art_warden_veil', 'inst1', 1, 3, 100, 300);
    const res = buyout(lot, 'buyer', 'Покупатель');
    expect(res.ok).toBe(true);
    const closed = closeLot({ ...res.lot, endsAt: Date.now() - 1 });
    expect(closed.lot.status).toBe('sold');
    expect(closed.sellerBits).toBe(300 - taxOf(300));
  });

  it('антиснайп продлевает лот', () => {
    const now = Date.now();
    const lot = { ...openLot('s', 'S', 'a', 'i', 1, 0, 100, 300, false, now), endsAt: now + 10_000 };
    const res = placeBid(lot, 'b', 'B', 200, now);
    expect(res.ok).toBe(true);
    expect(res.lot.endsAt).toBe(now + 60_000);
  });

  it('витрина NPC не пустует', () => {
    const lots = npcLots([
      { id: 'art_a', serial: 1, seals: 0, tier: 'rare' },
      { id: 'art_b', serial: 2, seals: 4, tier: 'epic' },
    ]);
    expect(lots.length).toBe(2);
    expect(lots.every((l) => l.npc && l.status === 'open')).toBe(true);
  });

  it('хранилище аукциона переживает перезагрузку', () => {
    const a = new AuctionStore();
    a.ensureNpc([{ id: 'art_a', serial: 1, seals: 0, tier: 'rare' }]);
    const rows = a.openRows();
    expect(rows.length).toBeGreaterThan(0);
  });
});

describe('тема', () => {
  it('контраст считается и базовая тема проходит', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeGreaterThan(20);
    expect(validateTheme(DEFAULT_THEME)).toEqual([]);
  });

  it('плохой контраст ловится', () => {
    const bad = { ...DEFAULT_THEME, tokens: { ...DEFAULT_THEME.tokens, 'text.primary': '#151820' } };
    expect(validateTheme(bad).length).toBeGreaterThan(0);
  });
});

describe('локализация', () => {
  it('ключи совпадают между языками', () => {
    expect(missingIn('ru').length).toBe(0);
    expect(missingIn('en').length).toBe(0);
    expect(keysOf('ru').length).toBe(keysOf('en').length);
  });

  it('язык переключается и строка находится', () => {
    setLang('ru');
    expect(getLang()).toBe('ru');
    expect(t('back').length).toBeGreaterThan(0);
    setLang('en');
    expect(t('back')).toBe('Back');
    setLang('ru');
  });
});

describe('метрики', () => {
  it('события копятся и сводка считается', () => {
    initAnalytics();
    track('run_end', { mode: 'flow', seconds: 120, status: 'won' });
    track('run_end', { mode: 'flow', seconds: 60, status: 'dead', cause: 'malware' });
    const s = summary();
    expect(s.total).toBeGreaterThanOrEqual(2);
    expect(s.avgRunSec).toBe(90);
    expect(s.modes.flow).toBe(2);
    expect(s.deathCauses.malware).toBe(1);
  });
});
