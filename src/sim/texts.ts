import type { CardDef, CardCat, ModeDef, ArtifactDef } from './types';

const KEY = 'neudalen.texts.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export interface TextOverride {
  line1: string;
  line2: string;
}

export type TextOverrides = Record<string, TextOverride>;

export function loadTexts(): TextOverrides {
  const store = ls();
  if (!store) return {};
  try {
    const raw = store.getItem(KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== 'object') return {};
    const out: TextOverrides = {};
    for (const [k, v] of Object.entries(p as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const r = v as { line1?: unknown; line2?: unknown };
      if (typeof r.line1 === 'string' && typeof r.line2 === 'string') {
        out[k] = { line1: r.line1, line2: r.line2 };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveTexts(map: TextOverrides): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(map));
  } catch {
    /* канал недоступен */
  }
}

export function setText(id: string, line1: string, line2: string): void {
  const cur = loadTexts();
  cur[id] = { line1, line2 };
  saveTexts(cur);
}

export function clearText(id: string): void {
  const cur = loadTexts();
  delete cur[id];
  saveTexts(cur);
}

function hash(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

const CAT_LINE: Record<CardCat, string> = {
  weapon: 'меняет форму удара',
  area: 'расширяет зону поражения',
  mobility: 'меняет поведение в движении',
  defense: 'держит оболочку',
  element: 'накладывает стихию',
  economy: 'влияет на сбор и находки',
  summon: 'добавляет вторую волю',
  control: 'держит врага на месте',
  cursed: 'даёт силу за цену',
  ultimate: 'правило, а не цифра',
};

const CAT_FLAVOR: Record<CardCat, string[]> = {
  weapon: [
    'то, что раньше было служебной функцией',
    'запись, которую не успели убрать из ядра',
    'обломок чужого оружия, работает и так',
    'строка, которая бьёт вместо тебя',
  ],
  area: [
    'поле расширяется, как трещина',
    'ошибка расходится кругами',
    'зона поражения помнит свои границы',
    'радиус больше, чем нужно для выживания',
  ],
  mobility: [
    'движение важнее удара',
    'шаг, который нельзя остановить',
    'скорость как отдельный вид защиты',
    'уйти раньше, чем заметят',
  ],
  defense: [
    'оболочка помнит удар',
    'слой, который держит даже когда не должен',
    'плотность важнее формы',
    'держится ровно до следующего касания',
  ],
  element: [
    'стихия, вписанная в контур',
    'метка на атаке, метка на цели',
    'поле отвечает на цвет удара',
    'стихия не спрашивает разрешения',
  ],
  economy: [
    'находка важнее победы',
    'сбор налажен, остальное приложится',
    'биты любят тишину',
    'в описи больше, чем на поле',
  ],
  summon: [
    'второй голос в канале',
    'то, что работает без тебя',
    'лишняя пара рук, если повезёт',
    'спутник, который не задаёт вопросов',
  ],
  control: [
    'враг стоит, пока ты решаешь',
    'пауза, вписанная в правила',
    'ритм сбит и не восстановится',
    'задержка как оружие',
  ],
  cursed: [
    'цена всегда выше, чем кажется',
    'сила идёт в комплекте с потерей',
    'запись, которую писали не для тебя',
    'риск оформлен как удобство',
  ],
  ultimate: [
    'правило, а не цифра',
    'то, что нельзя выдать дважды',
    'запись уровня системы',
    'предел, после которого поздно',
  ],
};

const MODE_LINE: Record<string, string> = {
  campaign: 'история идёт по узлам и не возвращается',
  flow: 'ровный темп, понятная награда, ничего лишнего',
  race: 'призрак рядом, обгон важнее осторожности',
  pressure: 'минута плотности без права на паузу',
  dark: 'поле видно только вокруг носителя',
  node: 'держать точку, а не себя',
  chase: 'охотник не умирает, задача — продержаться',
  raid: 'пять минут, много элит, дорогая добыча',
  mutation: 'правила сдвинуты и не объяснены',
  duel: 'против тебя записанный билд другого',
  archive: 'только редкие записи и опись',
  dailySeed: 'один мир на всех, сутки на попытку',
  live_endurance: 'общий seed, кто проживёт дольше',
  live_mirror: 'одинаковые волны, чистый скилл',
  live_race: 'гонка по очкам с живой полосой',
  live_boss: 'один надзиратель на всех',
  live_draft: 'общий пул, каждый берёт сам',
  live_passing: 'два захода на одном устройстве',
};

const ART_LINE: Record<string, string> = {
  malware: 'изъято из вирусного гнезда',
  garbage: 'поднято со дна мусорного слоя',
  daemons: 'снято со служебного процесса',
  threads: 'вынуто из зависшего потока',
  bots: 'отобрано у патрульного механизма',
  firewall: 'вырезано из защитного контура',
  glitch: 'найдено на месте ошибки',
  cryptid: 'описано, но не объяснено',
  admin: 'изъято у того, кому оставили права',
};

function pick<T>(arr: T[], seed: number): T {
  return arr[seed % arr.length] ?? arr[0]!;
}

export function cardFlavor(card: CardDef): string {
  const local = loadTexts()[card.id];
  if (local) return local.line1;
  const pool = CAT_FLAVOR[card.cat];
  return pick(pool, hash(`cf:${card.id}`));
}

export function cardSecondLine(card: CardDef): string {
  const local = loadTexts()[card.id];
  if (local) return local.line2;
  return `${CAT_LINE[card.cat]}; редкость ${card.rarity}, стаков ${card.stack}.`;
}

export function modeFlavor(mode: ModeDef): string {
  const local = loadTexts()[mode.id];
  if (local) return local.line1;
  return MODE_LINE[mode.id] ?? 'режим среза';
}

export function modeSecondLine(mode: ModeDef): string {
  const local = loadTexts()[mode.id];
  if (local) return local.line2;
  return `${Math.round(mode.durationSec / 60)} мин · победа: ${mode.win?.type ?? 'выжить'} · множитель ${mode.modeMult.toFixed(
    2
  )}`;
}

export function artifactFlavor(art: ArtifactDef): string {
  const local = loadTexts()[art.id];
  if (local) return local.line1;
  return ART_LINE[art.family] ?? 'происхождение не установлено';
}

export function artifactSecondLine(art: ArtifactDef): string {
  const local = loadTexts()[art.id];
  if (local) return local.line2;
  const supply = art.maxSupply === null ? 'без тиража' : `тираж ${art.maxSupply}`;
  return `${supply} · роллов ${art.rolls} · слот ${art.slot}`;
}
