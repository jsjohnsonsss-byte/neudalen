import type { CardDef, CardCat, ModOp, Rarity, StatKey } from './types';

interface Tpl {
  cat: CardCat;
  count: number;
  stat: StatKey;
  stat2?: StatKey;
  op: 'add' | 'mul';
  base: number;
  step: number;
  stack: number;
  minLevel: number;
  tags: string[];
  words: string[];
  suffix: (i: number) => string;
  desc: (v: number) => string;
}

function pct(v: number): string {
  return `${Math.round(v * 100)}%`;
}

const TPLS: Tpl[] = [
  {
    cat: 'weapon',
    count: 22,
    stat: 'dmg',
    stat2: 'rate',
    op: 'mul',
    base: 0.02,
    step: 0.006,
    stack: 5,
    minLevel: 1,
    tags: ['weapon'],
    words: [
      'Разрыв', 'Нажим', 'Срез', 'Пробитие', 'Клинок', 'Импульс', 'Толчок',
      'Грань', 'Остриё', 'Зубец', 'Кромка', 'Шип', 'Дробление', 'Удар',
      'Вмятина', 'Пробой', 'Сдвиг', 'Сжатие', 'Выпад', 'Замах', 'Хлыст', 'Хват',
    ],
    suffix: () => '',
    desc: (v) => `урон +${pct(v)}`,
  },
  {
    cat: 'area',
    count: 12,
    stat: 'area',
    stat2: 'range',
    op: 'mul',
    base: 0.03,
    step: 0.008,
    stack: 4,
    minLevel: 2,
    tags: ['area'],
    words: [
      'Расширение', 'Охват', 'Волна', 'Пятно', 'Поле', 'Радиус',
      'Круг', 'Обхват', 'Зона', 'Диаметр', 'Ореол', 'Разлив',
    ],
    suffix: () => '',
    desc: (v) => `площадь +${pct(v)}`,
  },
  {
    cat: 'mobility',
    count: 12,
    stat: 'speed',
    stat2: 'pickup',
    op: 'mul',
    base: 0.025,
    step: 0.008,
    stack: 4,
    minLevel: 1,
    tags: ['mobility'],
    words: [
      'Скольжение', 'Шаг', 'Ход', 'Прыть', 'Рывок', 'Бег',
      'Сдвиг', 'Уход', 'Марш', 'Трусца', 'Поток', 'Быстрина',
    ],
    suffix: () => '',
    desc: (v) => `ход +${pct(v)}`,
  },
  {
    cat: 'defense',
    count: 14,
    stat: 'hp',
    stat2: 'armor',
    op: 'mul',
    base: 0.03,
    step: 0.008,
    stack: 5,
    minLevel: 1,
    tags: ['defense'],
    words: [
      'Плотность', 'Оболочка', 'Слой', 'Щит', 'Оправа', 'Каркас',
      'Броня', 'Стенка', 'Оплот', 'Зажатие', 'Упор', 'Толща', 'Кожух', 'Свод',
    ],
    suffix: () => '',
    desc: (v) => `оболочка +${pct(v)}`,
  },
  {
    cat: 'element',
    count: 20,
    stat: 'dmg',
    stat2: 'crit',
    op: 'mul',
    base: 0.02,
    step: 0.006,
    stack: 3,
    minLevel: 3,
    tags: ['element'],
    words: [
      'Огненная', 'Ледяная', 'Грозовая', 'Пустотная', 'Ржавая', 'Сигнальная',
      'Живая', 'Тяжёлая', 'Дымная', 'Пепельная', 'Медная', 'Стеклянная',
      'Немая', 'Острая', 'Тихая', 'Резкая', 'Плотная', 'Сухая', 'Влажная', 'Злая',
    ],
    suffix: () => ' жила',
    desc: (v) => `урон +${pct(v)}, разрыв +2%`,
  },
  {
    cat: 'economy',
    count: 10,
    stat: 'luck',
    stat2: 'pickup',
    op: 'add',
    base: 4,
    step: 1.5,
    stack: 3,
    minLevel: 2,
    tags: ['economy'],
    words: [
      'Магнит', 'Смещение', 'Наводка', 'Дальнобой', 'Захват',
      'Притяжение', 'Сбор', 'Тяга', 'Приём', 'Поток',
    ],
    suffix: () => '',
    desc: (v) => `удача +${Math.round(v)}`,
  },
  {
    cat: 'summon',
    count: 8,
    stat: 'rate',
    stat2: 'dmg',
    op: 'mul',
    base: 0.02,
    step: 0.008,
    stack: 3,
    minLevel: 4,
    tags: ['summon'],
    words: [
      'Дрон', 'Клон', 'Рой', 'Спутник', 'Сосед',
      'Близнец', 'Отклик', 'След',
    ],
    suffix: () => '',
    desc: (v) => `частота +${pct(v)}`,
  },
  {
    cat: 'control',
    count: 12,
    stat: 'area',
    stat2: 'crit',
    op: 'mul',
    base: 0.025,
    step: 0.008,
    stack: 3,
    minLevel: 3,
    tags: ['control'],
    words: [
      'Замедление', 'Оглушение', 'Сбой', 'Зажим', 'Пауза', 'Держание',
      'Стопор', 'Клетка', 'Удержание', 'Петля', 'Замок', 'Печать',
    ],
    suffix: () => '',
    desc: (v) => `площадь +${pct(v)}`,
  },
  {
    cat: 'cursed',
    count: 10,
    stat: 'dmg',
    stat2: 'hp',
    op: 'mul',
    base: 0.05,
    step: 0.02,
    stack: 2,
    minLevel: 4,
    tags: ['cursed'],
    words: [
      'Стеклянная пушка', 'Долг', 'Сыворотка', 'Отсечение',
      'Голод', 'Тонкая грань', 'Без запаса', 'На пределе', 'Последний шанс', 'Риск',
    ],
    suffix: () => '',
    desc: (v) => `урон +${pct(v * 3)}, оболочка −${pct(v * 2)}`,
  },
  {
    cat: 'ultimate',
    count: 8,
    stat: 'dmg',
    stat2: 'area',
    op: 'mul',
    base: 0.05,
    step: 0.01,
    stack: 1,
    minLevel: 1,
    tags: ['ultimate'],
    words: [
      'Полное сожжение', 'Перезапись', 'Сингулярность', 'Полный сброс',
      'Затмение', 'Разлом', 'Конец записи', 'Тишина',
    ],
    suffix: () => '',
    desc: (v) => `урон +${pct(v)}, площадь +${pct(v)}`,
  },
];

const RARITY_BY_INDEX = (i: number, total: number): Rarity => {
  const k = i / Math.max(1, total - 1);
  if (k > 0.92) return 'epic';
  if (k > 0.72) return 'rare';
  if (k > 0.4) return 'uncommon';
  return 'common';
};

function opsOf(t: Tpl, i: number): ModOp[] {
  const v = Number((t.base + t.step * i).toFixed(4));
  const out: ModOp[] = [{ stat: t.stat, op: t.op, value: t.op === 'mul' ? 1 + v : v }];
  if (t.stat2) {
    if (t.cat === 'cursed') {
      out.push({ stat: t.stat2, op: 'mul', value: Number((1 - v * 1.4).toFixed(4)) });
    } else if (t.stat2 === 'armor' || t.stat2 === 'crit') {
      out.push({ stat: t.stat2, op: 'add', value: Number((v * 0.4).toFixed(4)) });
    } else {
      out.push({ stat: t.stat2, op: 'mul', value: Number((1 + v * 0.6).toFixed(4)) });
    }
  }
  if (t.cat === 'element' && i % 3 === 0) {
    out.push({ stat: 'crit', op: 'add', value: 0.02 });
  }
  return out;
}

function build(): CardDef[] {
  const out: CardDef[] = [];
  let n = 0;

  for (const t of TPLS) {
    for (let i = 0; i < t.count; i++) {
      n += 1;
      const v = Number((t.base + t.step * i).toFixed(4));
      const word = t.words[i % t.words.length] ?? t.cat;
      const name = `${word}${t.suffix(i)}`.slice(0, 24);
      const id = `bulk_${t.cat}_${String(i + 1).padStart(2, '0')}`;

      out.push({
        id,
        name,
        cat: t.cat,
        rarity: RARITY_BY_INDEX(i, t.count),
        stack: t.stack,
        weight: Math.max(24, Math.round(210 - i * 8)),
        minLevel: t.minLevel + Math.floor(i / 6),
        desc: t.desc(v),
        tags: [...t.tags, t.cat === 'element' ? `element.${['fire', 'ice', 'volt', 'void'][i % 4]}` : t.cat],
        ops: opsOf(t, i),
        ult: t.cat === 'ultimate',
      });
    }
  }

  return out.filter((c) => c.name.length >= 3);
}

export const BULK_CARDS: CardDef[] = build();

export function validateBulkCards(): string[] {
  const errs: string[] = [];
  const seen = new Set<string>();
  for (const c of BULK_CARDS) {
    if (seen.has(c.id)) errs.push(`дубль карты: ${c.id}`);
    seen.add(c.id);
    if (c.ops.length === 0) errs.push(`карта без эффектов: ${c.id}`);
    if (c.name.length > 24) errs.push(`имя карты длиннее 24: ${c.id}`);
  }
  if (BULK_CARDS.length !== 128) errs.push(`карт в bulk: ${BULK_CARDS.length} из 128`);
  return errs;
}
