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

import { LocalRepo } from '../src/store/localRepo';
import { RepoError } from '../src/store/code';
import { freshSave } from '../src/store/db';
import { ITEM_DEFS } from '../src/store/defs';
import { commitRun } from '../src/store/progress';
import { setRepo } from '../src/store/index';
import type { RunResult } from '../src/sim/run';

describe('кошелёк', () => {
  it('не уходит в минус', () => {
    const r = new LocalRepo(freshSave());
    r.credit('bits', 100, 'run');
    r.spend('bits', 60, 'shop');
    expect(r.wallet().bits).toBe(40);
    expect(() => r.spend('bits', 50, 'shop')).toThrow(RepoError);
  });

  it('импульсы не выдаются из магазина', () => {
    const r = new LocalRepo(freshSave());
    expect(() => r.credit('impulse', 10, 'shop')).toThrow(RepoError);
    expect(r.credit('impulse', 10, 'run').impulse).toBe(10);
  });
});

describe('тираж', () => {
  it('пятое ядро не появляется в мире', () => {
    const r = new LocalRepo(freshSave());
    const def = ITEM_DEFS.find((d) => d.id === 'kern_panic');
    expect(def?.maxSupply).toBe(4);

    for (let i = 0; i < 4; i++) {
      const inst = r.grantItem('kern_panic', 'boss');
      const idx = r.state.items.findIndex((x) => x.id === inst.id);
      if (idx >= 0) r.state.items[idx]!.tradableAfter = 0;
      r.transfer(inst.id, `owner_${i + 2}`);
    }
    expect(r.state.items.length).toBe(4);
    expect(() => r.grantItem('kern_panic', 'boss')).toThrow(RepoError);
  });

  it('эпик нельзя держать вдвоём', () => {
    const r = new LocalRepo(freshSave());
    const first = r.grantItem('art_rust_water', 'boss');
    expect(() => r.grantItem('art_rust_water', 'boss')).toThrow(RepoError);
    r.state.items.find((i) => i.id === first.id)!.tradableAfter = 0;
    r.transfer(first.id, 'other');
    expect(r.grantItem('art_rust_water', 'boss').ownerId).toBe(r.state.player.id);
  });

  it('системное не передаётся', () => {
    const r = new LocalRepo(freshSave());
    const inst = r.grantItem('frag_common', 'run');
    r.state.items.find((i) => i.id === inst.id)!.tradableAfter = 0;
    expect(() => r.transfer(inst.id, 'other')).toThrow(RepoError);
  });
});

describe('сохранение', () => {
  it('экспорт и импорт дают тот же профиль', () => {
    const a = new LocalRepo(freshSave());
    a.credit('bits', 321, 'run');
    a.grantItem('art_warden_veil', 'boss');
    const text = a.exportFile();

    const b = new LocalRepo(freshSave());
    b.importFile(text);
    expect(b.state.player.id).toBe(a.state.player.id);
    expect(b.wallet().bits).toBe(321);
    expect(b.state.items.length).toBe(1);
  });

  it('подменённый файл не принимается', () => {
    const a = new LocalRepo(freshSave());
    a.credit('bits', 50, 'run');
    const text = a.exportFile();
    const lines = text.split('\n');
    const broken = `${lines[0]}\n${(lines[1] ?? '')}AA==`;
    const b = new LocalRepo(freshSave());
    expect(() => b.importFile(broken)).toThrow(RepoError);
  });
});

describe('забег', () => {
  it('погибший не выносит биты, выживший выносит', () => {
    const r = new LocalRepo(freshSave());
    setRepo(r);

    const make = (status: 'won' | 'dead'): RunResult => ({
      score: 400,
      bits: 90,
      kills: 40,
      familyKills: { malware: 30, garbage: 10 },
      level: 6,
      seconds: 180,
      status,
      timeline: [],
      mutator: null,
      heroId: 'hero_scan_01',
      campaignNodeId: null,
      bossId: null,
    });

    const dead = commitRun(make('dead'), { mode: 'flow', seed: 1 });
    expect(dead.bits).toBe(0);

    const won = commitRun(make('won'), { mode: 'flow', seed: 2 });
    expect(won.bits).toBe(90);
    expect(won.total).toBe(90);

    expect(r.state.stats['runs.total']).toBe(2);

    // убийства считаются в обоих забегах: 30 за погибший + 30 за выживший
    expect(r.state.stats['kills.family.malware']).toBe(60);
    expect(r.state.stats['kills.family.garbage']).toBe(20);
    expect(r.state.stats['kills.total']).toBe(80);

    expect(r.wallet().impulse).toBeGreaterThan(0);
    expect(r.wallet().bits).toBe(90);
  });

  it('погибший не добавляет биты в опись, но статистика копится', () => {
    const r = new LocalRepo(freshSave());
    setRepo(r);

    const res: RunResult = {
      score: 120,
      bits: 40,
      kills: 12,
      familyKills: { threads: 12 },
      level: 3,
      seconds: 45,
      status: 'dead',
      timeline: [],
      mutator: null,
      heroId: 'hero_scan_01',
      campaignNodeId: null,
      bossId: null,
    };

    const out = commitRun(res, { mode: 'pressure', seed: 9 });
    expect(out.carried).toBe(false);
    expect(out.bits).toBe(0);
    expect(r.wallet().bits).toBe(0);
    expect(r.state.stats['runs.pressure']).toBe(1);
    expect(r.state.stats['runs.won']).toBeUndefined();
    expect(r.state.stats['kills.family.threads']).toBe(12);
  });
});
