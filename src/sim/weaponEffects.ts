import type { WeaponDef, WeaponKind } from './types';

export type EffectKind = 'cleave' | 'pierce' | 'ramp' | 'sweep' | 'jump' | 'mark';

export interface WeaponEffect {
  kind: EffectKind;
  value: number;
  label: string;
  note: string;
}

const BY_KIND: Record<WeaponKind, WeaponEffect> = {
  arc: {
    kind: 'cleave',
    value: 0.32,
    label: 'кровотечение',
    note: 'попадание оставляет след: 32% урона каждые 0.5 с, 2.4 с',
  },
  thrust: {
    kind: 'pierce',
    value: 0.9,
    label: 'пробитие',
    note: 'бьёт насквозь: шанс разрыва +20%, цель позади получает 90%',
  },
  beam: {
    kind: 'ramp',
    value: 0.14,
    label: 'разгон',
    note: 'каждое попадание усиливает следующий удар на 14%, до +120%',
  },
  orbit: {
    kind: 'sweep',
    value: 10,
    label: 'круг',
    note: 'задевает всех в радиусе, до 10 целей за удар',
  },
  chain: {
    kind: 'jump',
    value: 0.15,
    label: 'перескок',
    note: 'каждая следующая цель получает на 15% меньше',
  },
  burst: {
    kind: 'mark',
    value: 0.12,
    label: 'метка',
    note: 'цель помечена на 2.6 с и получает +12% от всех ударов',
  },
};

interface Override {
  kind?: EffectKind;
  value?: number;
  label?: string;
  note?: string;
}

const BY_ID: Record<string, Override> = {
  w_scan_beam: {
    value: 0.16,
    note: 'каждое попадание усиливает следующий удар на 16%, до +120%',
  },
  w_crypt_lance: {
    kind: 'pierce',
    value: 0.85,
    label: 'пробитие',
    note: 'пробивает насквозь: шанс разрыва +25%, цель позади получает 85%',
  },
  w_inject_needle: {
    kind: 'cleave',
    value: 0.26,
    label: 'инъекция',
    note: 'попадание оставляет след: 26% урона каждые 0.5 с, 2.4 с',
  },
  w_overclock_burst: {
    value: 0.16,
    note: 'цель помечена на 2.6 с и получает +16% от всех ударов',
  },
  w_courier_arc: {
    kind: 'cleave',
    value: 0.28,
    label: 'след на бегу',
    note: 'попадание оставляет след: 28% урона каждые 0.5 с, 2.4 с',
  },
  w_guard_bulwark: {
    kind: 'sweep',
    value: 8,
    note: 'сметает всё в круге, до 8 целей, но реже',
  },
  w_resonate_ring: {
    kind: 'sweep',
    value: 12,
    note: 'сметает всё в круге, до 12 целей за удар',
  },
  w_dispatch_chain: {
    value: 0.12,
    note: 'каждая следующая цель получает на 12% меньше, перескоков больше',
  },
  w_null_edge: {
    kind: 'cleave',
    value: 0.38,
    label: 'разрез',
    note: 'попадание оставляет разрез: 38% урона каждые 0.5 с, 2.4 с',
  },
  w_salvage_hook: {
    kind: 'mark',
    value: 0.14,
    label: 'зацеп',
    note: 'цель помечена на 2.6 с и получает +14% урона от всех источников',
  },
  w_archive_burst: {
    value: 0.14,
    note: 'цель помечена на 3.2 с и получает +14% от всех ударов',
  },
  w_wide_field: {
    kind: 'sweep',
    value: 14,
    note: 'сметает всё в круге, до 14 целей за удар',
  },
};

export function effectFor(w: WeaponDef): WeaponEffect {
  const base = BY_KIND[w.kind] ?? BY_KIND.beam;
  const ov = BY_ID[w.id];
  if (!ov) return base;
  return {
    kind: ov.kind ?? base.kind,
    value: typeof ov.value === 'number' ? ov.value : base.value,
    label: ov.label ?? base.label,
    note: ov.note ?? base.note,
  };
}

export function describeEffect(w: WeaponDef): string {
  const e = effectFor(w);
  return `${e.label} — ${e.note}`;
}

export function jumpMul(index: number, e: WeaponEffect): number {
  if (e.kind !== 'jump' || index <= 0) return 1;
  return Math.pow(1 - e.value, index);
}

export function rampMul(stacks: number, e: WeaponEffect): number {
  if (e.kind !== 'ramp') return 1;
  return 1 + Math.min(1.2, stacks * e.value);
}

export function markBonus(e: WeaponEffect): number {
  return e.kind === 'mark' ? e.value : 0.12;
}

export const MARK_BONUS = 0.12;

export function effectKindLabel(kind: EffectKind): string {
  if (kind === 'cleave') return 'кровотечение';
  if (kind === 'pierce') return 'пробитие';
  if (kind === 'ramp') return 'разгон';
  if (kind === 'sweep') return 'круговой удар';
  if (kind === 'jump') return 'перескок';
  return 'метка';
}

export function validateWeaponEffects(defs: WeaponDef[]): string[] {
  const errs: string[] = [];
  for (const w of defs) {
    const e = effectFor(w);
    if (!e.label || e.label.length < 3) errs.push(`оружие ${w.id}: пустая метка эффекта`);
    if (!e.note || e.note.length < 10) errs.push(`оружие ${w.id}: пустое описание эффекта`);

    if (e.kind === 'ramp' && (e.value <= 0 || e.value > 0.5)) {
      errs.push(`оружие ${w.id}: шаг разгона вне 0…0.5`);
    }
    if (e.kind === 'jump' && (e.value <= 0 || e.value >= 1)) {
      errs.push(`оружие ${w.id}: потеря перескока вне 0…1`);
    }
    if (e.kind === 'sweep' && (e.value < 2 || e.value > 14)) {
      errs.push(`оружие ${w.id}: целей круга вне 2…14`);
    }
    if (e.kind === 'cleave' && (e.value <= 0 || e.value > 0.6)) {
      errs.push(`оружие ${w.id}: доля кровотечения вне 0…0.6`);
    }
    if (e.kind === 'pierce' && (e.value <= 0 || e.value > 1)) {
      errs.push(`оружие ${w.id}: доля пробития вне 0…1`);
    }
    if (e.kind === 'mark' && (e.value <= 0 || e.value > 0.4)) {
      errs.push(`оружие ${w.id}: бонус метки вне 0…0.4`);
    }
  }
  return errs;
}
