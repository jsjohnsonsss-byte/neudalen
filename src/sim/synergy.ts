import type { CardCat, CardDef } from './types';

export interface Synergy {
  id: string;
  name: string;
  note: string;
  withCat?: CardCat;
  withTag?: string;
}

const TABLE: Synergy[] = [
  {
    id: 'syn_fire_field',
    name: 'поджог поля',
    note: 'огонь + площадь: цель горит вместе с соседями',
    withTag: 'element.fire',
  },
  {
    id: 'syn_ice_trail',
    name: 'ледяной след',
    note: 'лёд + подвижность: за тобой остаётся холодная полоса',
    withTag: 'element.ice',
  },
  {
    id: 'syn_volt_chain',
    name: 'цепной разряд',
    note: 'разряд + частота: молния перескакивает между целями',
    withTag: 'element.volt',
  },
  {
    id: 'syn_void_crit',
    name: 'провал',
    note: 'пустота + разрыв: крит игнорирует оболочку',
    withTag: 'element.void',
  },
  {
    id: 'syn_armor_regen',
    name: 'самозатяжка',
    note: 'броня + восстановление: оболочка держит и чинится',
    withCat: 'defense',
  },
  {
    id: 'syn_magnet_luck',
    name: 'полная опись',
    note: 'сбор + удача: находки тянутся сами и чаще',
    withCat: 'economy',
  },
  {
    id: 'syn_swarm_area',
    name: 'рой',
    note: 'призыв + площадь: помощники бьют шире',
    withCat: 'summon',
  },
  {
    id: 'syn_control_chain',
    name: 'замок',
    note: 'контроль + цепь: цель держится, пока её бьют',
    withCat: 'control',
  },
];

export function synergyOf(card: CardDef): Synergy | null {
  return (
    TABLE.find((s) => s.withTag && card.tags.includes(s.withTag)) ??
    TABLE.find((s) => s.withCat && card.cat === s.withCat) ??
    null
  );
}

export function synergyCount(): number {
  return TABLE.length;
}

export function allSynergies(): Synergy[] {
  return TABLE.map((s) => ({ ...s }));
}

export function synergyLine(card: CardDef): string {
  const s = synergyOf(card);
  return s ? `${s.name}: ${s.note}` : '';
}

export function activeSynergies(cards: CardDef[]): Synergy[] {
  const out: Synergy[] = [];
  for (const s of TABLE) {
    if (s.withTag && cards.some((c) => c.tags.includes(s.withTag!))) out.push(s);
    else if (s.withCat && cards.some((c) => c.cat === s.withCat)) out.push(s);
  }
  return out;
}

export function validateSynergy(): string[] {
  const errs: string[] = [];
  const seen = new Set<string>();
  for (const s of TABLE) {
    if (seen.has(s.id)) errs.push(`дубль синергии: ${s.id}`);
    seen.add(s.id);
    if (!s.withTag && !s.withCat) errs.push(`синергия ${s.id} без условия`);
    if (s.note.length < 20) errs.push(`синергия ${s.id}: короткое описание`);
  }
  if (TABLE.length < 8) errs.push(`синергий: ${TABLE.length} из 8`);
  return errs;
}
