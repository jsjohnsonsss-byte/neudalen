import overridesJson from '../content/lore/overrides.json';

export type LorePair = [string, string];

const KEY = 'neudalen.lore.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export const LORE_BASE = overridesJson as unknown as Record<string, LorePair>;

export function loadLoreOverrides(): Record<string, LorePair> {
  const store = ls();
  if (!store) return {};
  try {
    const raw = store.getItem(KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== 'object') return {};
    const out: Record<string, LorePair> = {};
    for (const [id, v] of Object.entries(p as Record<string, unknown>)) {
      if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && typeof v[1] === 'string') {
        out[id] = [v[0], v[1]];
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveLoreOverrides(map: Record<string, LorePair>): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(map));
  } catch {
    /* канал недоступен */
  }
}

export function setLoreOverride(id: string, lines: LorePair): void {
  const cur = loadLoreOverrides();
  cur[id] = [lines[0], lines[1]];
  saveLoreOverrides(cur);
}

export function resetLoreOverride(id: string): void {
  const cur = loadLoreOverrides();
  delete cur[id];
  saveLoreOverrides(cur);
}

function hash(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

const FIRST: string[] = [
  'обломок чужой сессии, всё ещё ищет вход',
  'держит дистанцию, но не держит удар',
  'работает по инструкции, которой больше нет',
  'копит ошибки вместо данных',
  'стоит там, где стоял, и пропускает только по правилу',
  'разговаривает с тем, чего уже нет в описи',
  'считает шаги, но забыл, зачем',
  'занимает место, которое система считает пустым',
  'дышит ровно, чтобы не выдать себя',
  'взял чужую задачу и не вернул',
  'движется короткими рывками, будто экономит запись',
  'лежит на дне и ждёт, когда его заметят',
  'переписывает себя на каждом шаге',
  'хранит то, что не просили хранить',
  'пришёл из слоя, где уже нечего удалять',
  'возвращается тем же путём, пока путь есть',
  'слышит только громкое',
  'меняет облик, чтобы не совпасть с шаблоном',
  'отвечает на запросы с задержкой в год',
  'просачивается там, где не хватило проверки',
];

const SECOND: string[] = [
  'урон проходит, но запись не меняется',
  'при контакте тянет за собой чужую память',
  'не даёт вынести находку',
  'закрывает проход и ждёт терпения',
  'бьёт один раз, но по площади',
  'оставляет след, который живёт дольше него',
  'делится при первом попадании',
  'прячется в объёме и проявляется в момент удара',
  'в копии слабее, в оригинале злее',
  'медленно набирает силу и не сбрасывает её',
  'стоит в описи как устаревшая запись',
  'любит повторять чужие движения',
  'глушит слот на несколько секунд',
  'держит на дистанции и не подпускает',
  'разгоняется, если его не трогать',
  'считает твои удары и отвечает на третий',
  'собирает обломки в броню',
  'работает как стена, пока живы соседи',
  'передаёт урон ближайшему союзнику',
  'исчезает при низком запасе и возвращается с полным',
];

const FAMILY_WORD: Record<string, string> = {
  malware: 'вирусное',
  garbage: 'мусорное',
  daemons: 'служебное',
  threads: 'потоковое',
  bots: 'механическое',
  firewall: 'защитное',
  glitch: 'ошибочное',
  cryptid: 'архивное',
  admin: 'служебное высшего уровня',
};

function code(id: string): string {
  return (hash(`code:${id}`) % 0xfffff).toString(16).toUpperCase().padStart(5, '0');
}

export function loreFor(
  id: string,
  name: string,
  family: string,
  tier: string,
  kind: 'enemy' | 'boss'
): LorePair {
  const local = loadLoreOverrides()[id];
  if (local) return local;
  if (LORE_BASE[id]) return LORE_BASE[id]!;

  const h1 = hash(`a:${id}`);
  const h2 = hash(`b:${id}`);
  const f1 = FIRST[h1 % FIRST.length] ?? FIRST[0]!;
  const f2 = SECOND[h2 % SECOND.length] ?? SECOND[0]!;
  const fam = FAMILY_WORD[family] ?? 'неописанное';

  const first = `${name}: ${f1}.`;
  const kindWord = kind === 'boss' ? 'надзиратель' : tier === 'elite' ? 'элита' : 'запись';
  const second = `${f2[0]!.toUpperCase()}${f2.slice(1)}; ${fam}, ${kindWord}, № ${code(id)}.`;

  return [first, second];
}
