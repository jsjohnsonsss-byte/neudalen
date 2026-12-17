import ru from './locale/ru.json';
import en from './locale/en.json';

export type Lang = 'ru' | 'en';

const DICTS: Record<Lang, Record<string, string>> = {
  ru: ru as unknown as Record<string, string>,
  en: en as unknown as Record<string, string>,
};

const LANG_KEY = 'neudalen.lang';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export function getLang(): Lang {
  try {
    const raw = ls()?.getItem(LANG_KEY);
    if (raw === 'en' || raw === 'ru') return raw;
  } catch {
    /* канал недоступен */
  }
  return 'ru';
}

export function setLang(lang: Lang): void {
  try {
    ls()?.setItem(LANG_KEY, lang);
  } catch {
    /* канал недоступен */
  }
}

export function t(key: string, vars?: Record<string, string | number>): string {
  const dict = DICTS[getLang()];
  let s = dict[key] ?? DICTS.ru[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      s = s.split(`{${k}}`).join(String(v));
    }
  }
  return s;
}

export function keysOf(lang: Lang): string[] {
  return Object.keys(DICTS[lang]);
}

export function missingIn(lang: Lang): string[] {
  const base = new Set(Object.keys(DICTS.ru));
  const target = new Set(Object.keys(DICTS[lang]));
  return [...base].filter((k) => !target.has(k));
}

export function extraIn(lang: Lang): string[] {
  const base = new Set(Object.keys(DICTS.ru));
  return Object.keys(DICTS[lang]).filter((k) => !base.has(k));
}
