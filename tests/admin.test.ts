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

import { AdminDraft } from '../src/admin/draft';
import { basePack } from '../src/content/runtime';

describe('валидация', () => {
  it('чистый черновик проходит без блокеров', () => {
    const d = new AdminDraft(basePack());
    const r = d.validate();
    expect(r.checks.filter((c) => c.severity === 'blocker')).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('HP меньше единицы блокирует публикацию', () => {
    const d = new AdminDraft(basePack());
    d.patchEnemy('mal_worm_01', { hp: 0 });
    const r = d.validate();
    expect(r.ok).toBe(false);
    expect(r.checks.some((c) => c.code === 'S-HP')).toBe(true);
  });

  it('ссылка режима на удалённого врага блокирует публикацию', () => {
    const d = new AdminDraft(basePack());
    d.removeEnemy('gar_leak_01');
    const r = d.validate();
    expect(r.ok).toBe(false);
    const ref = r.checks.find((c) => c.code === 'G-REF-01');
    expect(ref?.message).toContain('gar_leak_01');
  });

  it('дубль идентификатора ловится', () => {
    const d = new AdminDraft(basePack());
    d.addEnemy({
      id: 'mal_worm_01',
      name: 'Двойник',
      family: 'malware',
      tier: 'trash',
      hp: 10,
      speed: 10,
      dmg: 1,
      radius: 10,
      xp: 1,
      bits: 1,
      tags: [],
      color: '#fff',
      form: { symmetry: 6, jitter: 0, spikes: 0, spin: 0 },
    });
    const r = d.validate();
    expect(r.checks.some((c) => c.code === 'S-DUP')).toBe(true);
  });

  it('доминирующий элемент даёт предупреждение, не блокер', () => {
    const d = new AdminDraft(basePack());
    for (const b of d.pack.matrix.elements) {
      if (b !== 'fire') d.setMatrixValue('fire', b, 1.9);
    }
    const r = d.validate();
    expect(r.checks.some((c) => c.code === 'G-ECO-1' && c.severity === 'warning')).toBe(true);
    expect(r.ok).toBe(true);
  });
});

describe('публикация', () => {
  it('блокер не даёт опубликовать и версия не растёт', () => {
    const d = new AdminDraft(basePack());
    d.patchEnemy('mal_worm_01', { hp: -5 });
    const before = d.pack.version;
    const res = d.publish();
    expect(res.ok).toBe(false);
    expect(d.pack.version).toBe(before);
    const r = res.report;
    expect(r.ok).toBe(false);
  });

  it('чистая правка публикуется, версия растёт, откат возвращает', () => {
    const d = new AdminDraft(basePack());
    d.patchEnemy('mal_worm_01', { hp: 30 });
    const res = d.publish();
    expect(res.ok).toBe(true);
    expect(d.pack.version).toBe(1);
    expect(d.canRollback()).toBe(true);
    expect(d.rollback()).toBe(true);
    expect(d.pack.version).toBe(0);
  });

  it('отчёт содержит дифф изменённой сущности', () => {
    const d = new AdminDraft(basePack());
    d.patchEnemy('mal_worm_01', { dmg: 9 });
    const r = d.validate();
    expect(r.diff.some((x) => x.action === 'modify' && x.key === 'enemy:mal_worm_01')).toBe(true);
  });
});
