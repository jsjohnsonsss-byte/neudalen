export interface ThemeTokens {
  id: string;
  name: string;
  bg0: string;
  bg1: string;
  bg2: string;
  bg3: string;
  line: string;
  lineSoft: string;
  txt: string;
  txtDim: string;
  txtMute: string;
  ok: string;
  warn: string;
  bad: string;
  season: string;
  combo: string;
  radius: number;
  blur: number;
  glow: number;
  scanline: number;
  vignette: number;
  bgDim: number;
  bgImage: string;
}

const KEY = 'neudalen.theme.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export const THEME_DEFAULT: ThemeTokens = {
  id: 'phosphor',
  name: 'Фосфор',
  bg0: '#070B10',
  bg1: '#0B1119',
  bg2: '#111A25',
  bg3: '#16222F',
  line: '#22303F',
  lineSoft: '#1A2531',
  txt: '#E6EDF3',
  txtDim: '#9BA9B8',
  txtMute: '#5F6E7E',
  ok: '#46F090',
  warn: '#FFC65C',
  bad: '#FF4D7E',
  season: '#FFE066',
  combo: '#6C8CFF',
  radius: 14,
  blur: 8,
  glow: 0.35,
  scanline: 0.035,
  vignette: 0.55,
  bgDim: 0.22,
  bgImage: '',
};

export const THEME_PRESETS: ThemeTokens[] = [
  THEME_DEFAULT,
  {
    id: 'magenta',
    name: 'Магента',
    bg0: '#0A0710',
    bg1: '#120A1A',
    bg2: '#1A0F26',
    bg3: '#241534',
    line: '#3A2450',
    lineSoft: '#291A3A',
    txt: '#F4EAF6',
    txtDim: '#C0A8CC',
    txtMute: '#7E628F',
    ok: '#FF3D9A',
    warn: '#FFD166',
    bad: '#7C5CFF',
    season: '#FFE9A8',
    combo: '#8F7BFF',
    radius: 16,
    blur: 10,
    glow: 0.5,
    scanline: 0.03,
    vignette: 0.6,
    bgDim: 0.24,
    bgImage: '',
  },
  {
    id: 'ice',
    name: 'Лёд',
    bg0: '#060B12',
    bg1: '#0A1420',
    bg2: '#0F1D2C',
    bg3: '#152738',
    line: '#234258',
    lineSoft: '#1A3044',
    txt: '#E8F4FA',
    txtDim: '#A6C4D6',
    txtMute: '#64839A',
    ok: '#4FC3F7',
    warn: '#FFE082',
    bad: '#FF6B9D',
    season: '#B3E5FC',
    combo: '#82B1FF',
    radius: 14,
    blur: 12,
    glow: 0.42,
    scanline: 0.02,
    vignette: 0.5,
    bgDim: 0.2,
    bgImage: '',
  },
  {
    id: 'rust',
    name: 'Ржавчина',
    bg0: '#0E0B08',
    bg1: '#171008',
    bg2: '#20160D',
    bg3: '#2C1E12',
    line: '#4A3320',
    lineSoft: '#33240F',
    txt: '#F5EBDF',
    txtDim: '#C9AE8E',
    txtMute: '#8A6E4E',
    ok: '#FF9F3D',
    warn: '#FFD24A',
    bad: '#E0503F',
    season: '#FFC98A',
    combo: '#C97B2E',
    radius: 12,
    blur: 6,
    glow: 0.38,
    scanline: 0.05,
    vignette: 0.62,
    bgDim: 0.26,
    bgImage: '',
  },
  {
    id: 'night',
    name: 'Ночь',
    bg0: '#05070C',
    bg1: '#090C13',
    bg2: '#0E131C',
    bg3: '#131A25',
    line: '#1E2836',
    lineSoft: '#161E29',
    txt: '#DDE5EE',
    txtDim: '#8E9CAB',
    txtMute: '#55616F',
    ok: '#8FA6C4',
    warn: '#C9A227',
    bad: '#B03A5B',
    season: '#D8C89A',
    combo: '#6E86A8',
    radius: 10,
    blur: 4,
    glow: 0.22,
    scanline: 0.02,
    vignette: 0.7,
    bgDim: 0.3,
    bgImage: '',
  },
  {
    id: 'signal',
    name: 'Сигнал',
    bg0: '#070A14',
    bg1: '#0A1020',
    bg2: '#0F172B',
    bg3: '#141F38',
    line: '#26375A',
    lineSoft: '#1B2740',
    txt: '#E7EDFA',
    txtDim: '#A3B2D0',
    txtMute: '#64749A',
    ok: '#6C8CFF',
    warn: '#46F090',
    bad: '#FF4D7E',
    season: '#9BB8FF',
    combo: '#46F090',
    radius: 18,
    blur: 14,
    glow: 0.46,
    scanline: 0.025,
    vignette: 0.52,
    bgDim: 0.18,
    bgImage: '',
  },
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function hex(v: unknown, fb: string): string {
  if (typeof v !== 'string') return fb;
  const t = v.trim();
  return /^#[0-9a-fA-F]{6}$/.test(t) ? t.toLowerCase() : fb;
}

function normalize(src: unknown): ThemeTokens {
  const base = THEME_DEFAULT;
  if (!src || typeof src !== 'object') return { ...base };
  const p = src as Record<string, unknown>;
  const num = (k: string, lo: number, hi: number, fb: number): number => {
    const v = p[k];
    return typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fb;
  };
  return {
    id: typeof p.id === 'string' ? p.id : base.id,
    name: typeof p.name === 'string' ? p.name : base.name,
    bg0: hex(p.bg0, base.bg0),
    bg1: hex(p.bg1, base.bg1),
    bg2: hex(p.bg2, base.bg2),
    bg3: hex(p.bg3, base.bg3),
    line: hex(p.line, base.line),
    lineSoft: hex(p.lineSoft, base.lineSoft),
    txt: hex(p.txt, base.txt),
    txtDim: hex(p.txtDim, base.txtDim),
    txtMute: hex(p.txtMute, base.txtMute),
    ok: hex(p.ok, base.ok),
    warn: hex(p.warn, base.warn),
    bad: hex(p.bad, base.bad),
    season: hex(p.season, base.season),
    combo: hex(p.combo, base.combo),
    radius: num('radius', 0, 28, base.radius),
    blur: num('blur', 0, 24, base.blur),
    glow: num('glow', 0, 1, base.glow),
    scanline: num('scanline', 0, 0.15, base.scanline),
    vignette: num('vignette', 0, 1, base.vignette),
    bgDim: num('bgDim', 0, 1, base.bgDim),
    bgImage: typeof p.bgImage === 'string' && p.bgImage.startsWith('data:image') ? p.bgImage : '',
  };
}

export function loadTheme(): ThemeTokens {
  const store = ls();
  if (!store) return { ...THEME_DEFAULT };
  try {
    const raw = store.getItem(KEY);
    if (!raw) return { ...THEME_DEFAULT };
    return normalize(JSON.parse(raw) as unknown);
  } catch {
    return { ...THEME_DEFAULT };
  }
}

export function saveTheme(t: ThemeTokens): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(t));
  } catch {
    /* канал недоступен */
  }
}

export function applyTheme(t: ThemeTokens): void {
  const root = document.documentElement;
  const set = (k: string, v: string): void => {
    root.style.setProperty(k, v);
  };

  set('--bg-0', t.bg0);
  set('--bg-1', t.bg1);
  set('--bg-2', t.bg2);
  set('--bg-3', t.bg3);
  set('--line', t.line);
  set('--line-soft', t.lineSoft);
  set('--txt', t.txt);
  set('--txt-dim', t.txtDim);
  set('--txt-mute', t.txtMute);
  set('--ok', t.ok);
  set('--warn', t.warn);
  set('--bad', t.bad);
  set('--season', t.season);
  set('--combo', t.combo);
  set('--radius', `${Math.round(t.radius)}px`);
  set('--radius-lg', `${Math.round(t.radius + 6)}px`);
  set('--blur', `${Math.round(t.blur)}px`);
  set('--glow', t.glow.toFixed(2));
  set('--vignette', t.vignette.toFixed(2));
  set('--bg-dim', t.bgDim.toFixed(2));
  set('--bg-image', t.bgImage ? `url("${t.bgImage}")` : 'none');

  let scan = document.getElementById('themeScan');
  if (!scan) {
    scan = document.createElement('style');
    scan.id = 'themeScan';
    document.head.appendChild(scan);
  }
  scan.textContent =
    t.scanline > 0
      ? `body::before{box-shadow:inset 0 0 0 1px rgba(255,255,255,0.02)}
         #app::after{content:"";position:fixed;inset:0;z-index:2;pointer-events:none;
         background-image:repeating-linear-gradient(0deg, rgba(255,255,255,${t.scanline}) 0px, rgba(255,255,255,${t.scanline}) 1px, transparent 1px, transparent 3px);}`
      : '';
}

export function themeLabel(k: keyof ThemeTokens): string {
  const map: Partial<Record<keyof ThemeTokens, string>> = {
    bg0: 'фон · самый тёмный',
    bg1: 'фон · панели',
    bg2: 'фон · карточки',
    bg3: 'фон · верх градиента',
    line: 'линии',
    lineSoft: 'линии · мягкие',
    txt: 'текст',
    txtDim: 'текст · вторичный',
    txtMute: 'текст · приглушённый',
    ok: 'акцент · успех',
    warn: 'акцент · внимание',
    bad: 'акцент · опасность',
    season: 'акцент · сезон',
    combo: 'акцент · комбо',
    radius: 'скругление',
    blur: 'размытие панелей',
    glow: 'свечение',
    scanline: 'сканлайны',
    vignette: 'затемнение краёв',
    bgDim: 'плотность картинки',
    bgImage: 'фоновая картинка',
  };
  return map[k] ?? String(k);
}

export function themeGroups(): { title: string; keys: (keyof ThemeTokens)[] }[] {
  return [
    { title: 'фон', keys: ['bg0', 'bg1', 'bg2', 'bg3'] },
    { title: 'линии', keys: ['line', 'lineSoft'] },
    { title: 'текст', keys: ['txt', 'txtDim', 'txtMute'] },
    { title: 'акценты', keys: ['ok', 'warn', 'bad', 'season', 'combo'] },
    { title: 'форма и свет', keys: ['radius', 'blur', 'glow', 'scanline', 'vignette'] },
    { title: 'обои', keys: ['bgImage', 'bgDim'] },
  ];
}

export function validateTheme(t: ThemeTokens): string[] {
  const errs: string[] = [];
  for (const k of ['bg0', 'bg1', 'bg2', 'bg3', 'line', 'lineSoft', 'txt', 'txtDim', 'txtMute', 'ok', 'warn', 'bad', 'season', 'combo'] as const) {
    if (!/^#[0-9a-fA-F]{6}$/.test(t[k])) errs.push(`цвет ${k} не в формате #RRGGBB`);
  }
  if (t.radius < 0 || t.radius > 28) errs.push('скругление вне 0…28');
  if (t.blur < 0 || t.blur > 24) errs.push('размытие вне 0…24');
  if (t.glow < 0 || t.glow > 1) errs.push('свечение вне 0…1');
  return errs;
}
