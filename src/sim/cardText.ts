import type { CardDef, ModOp, StatKey } from './types';
import { cardFlavor, cardSecondLine } from './texts';
import { synergyLine } from './synergy';

const NAMES: Record<StatKey, string> = {
  hp: 'оболочка',
  speed: 'ход',
  dmg: 'урон',
  rate: 'частота',
  area: 'площадь',
  range: 'радиус',
  crit: 'разрыв',
  pickup: 'сбор',
  armor: 'броня',
  luck: 'удача',
  mass: 'масса',
  regen: 'восстановление',
};

function pct(v: number): string {
  const p = Math.round((v - 1) * 100);
  return `${p >= 0 ? '+' : ''}${p}%`;
}

function flat(stat: StatKey, v: number): string {
  const sign = v >= 0 ? '+' : '';
  if (stat === 'crit' || stat === 'armor') return `${sign}${Math.round(v * 100)}%`;
  return `${sign}${Math.round(v)}`;
}

export function opText(o: ModOp): string {
  const name = NAMES[o.stat] ?? String(o.stat);
  if (o.op === 'mul') return `${name} ${pct(o.value)}`;
  return `${name} ${flat(o.stat, o.value)}`;
}

export function cardEffects(card: CardDef): string[] {
  const out: string[] = card.ops.map(opText);
  if (card.statusOnHit) {
    const s = card.statusOnHit;
    out.push(
      `поджог: шанс ${Math.round(s.chance * 100)}%, ${s.value} урона каждые 0.5 с, ${Math.round(
        s.durationMs / 1000
      )} с`
    );
  }
  return out;
}

export function cardEffectLine(card: CardDef): string {
  const list = cardEffects(card);
  return list.length > 0 ? list.join(' · ') : 'без изменения характеристик';
}

export function cardSynergyLine(card: CardDef): string {
  return synergyLine(card);
}

export function cardKind(card: CardDef): string {
  if (card.ult) return 'ультимативная';
  if (card.cat === 'cursed') return 'рискованная';
  return card.cat;
}

export function cardStackInfo(card: CardDef, taken: number): string {
  return `${taken} из ${card.stack}`;
}

export function cardFlavorLine(card: CardDef): string {
  return cardFlavor(card);
}

export function cardFullText(card: CardDef): { first: string; second: string; third: string } {
  return {
    first: cardFlavorLine(card),
    second: cardSecondLine(card),
    third: cardSynergyLine(card),
  };
}
