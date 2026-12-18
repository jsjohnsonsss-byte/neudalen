import {
  THEME_PRESETS, applyTheme, loadTheme, saveTheme, themeGroups, themeLabel,
  validateTheme, type ThemeTokens,
} from '../../render/theme';
import { el, note, rangeInput, row } from '../fields';

export interface ThemeDeps {
  rerender(): void;
}

function isColorKey(k: keyof ThemeTokens): boolean {
  return /^(bg|line|txt|ok|warn|bad|season|combo)/.test(String(k)) && String(k) !== 'bgImage';
}

function isImageKey(k: keyof ThemeTokens): boolean {
  return k === 'bgImage';
}

function isNumberKey(k: keyof ThemeTokens): boolean {
  return typeof THEME_PRESETS[0]![k] === 'number';
}

function numberRange(k: keyof ThemeTokens): [number, number, number] {
  if (k === 'radius') return [0, 28, 1];
  if (k === 'blur') return [0, 24, 1];
  if (k === 'bgDim') return [0, 1, 0.01];
  return [0, 1, 0.01];
}

export function tabTheme(deps: ThemeDeps): HTMLElement {
  const wrap = el('div');
  let theme = loadTheme();

  const commit = (next: ThemeTokens, silent = false): void => {
    theme = next;
    saveTheme(theme);
    applyTheme(theme);
    if (!silent) deps.rerender();
  };

  wrap.appendChild(
    note('оформление применяется мгновенно и действует во всей игре: меню, бой, срезы, админка. пресеты меняют весь набор разом.')
  );

  const badges = el('div', 'admBar');
  badges.style.position = 'static';
  badges.style.flexWrap = 'wrap';

  for (const p of THEME_PRESETS) {
    const b = el('button', `admBtn ${theme.id === p.id ? 'primary' : ''}`, p.name);
    b.addEventListener('click', () => commit({ ...p, bgImage: theme.bgImage, bgDim: theme.bgDim }));
    badges.appendChild(b);
  }
  wrap.appendChild(badges);

  const canvas = el('canvas', 'admPreview');
  canvas.width = 300;
  canvas.height = 200;
  canvas.style.width = '100%';
  canvas.style.maxWidth = '300px';
  canvas.style.height = 'auto';
  wrap.appendChild(canvas);

  const paintPreview = (): void => {
    const g = canvas.getContext('2d');
    if (!g) return;
    const W = 300;
    const H = 200;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);

    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, theme.bg0);
    grad.addColorStop(1, theme.bg1);
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    const glow = g.createRadialGradient(W / 2, 0, 4, W / 2, 0, H);
    glow.addColorStop(0, `${theme.ok}22`);
    glow.addColorStop(1, 'transparent');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);

    const drawPanel = (x: number, y: number, w: number, h: number, color: string): void => {
      const r = Math.max(2, Math.round((theme.radius / 14) * 8));
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
      g.fillStyle = color;
      g.fill();
      g.strokeStyle = theme.lineSoft;
      g.lineWidth = 1;
      g.stroke();
    };

    drawPanel(14, 14, W - 28, 76, theme.bg2);
    drawPanel(14, 100, 86, 84, theme.bg3);
    drawPanel(110, 100, 86, 84, theme.bg2);
    drawPanel(206, 100, 80, 84, theme.bg2);

    g.fillStyle = theme.txt;
    g.font = '600 12px ui-monospace, monospace';
    g.fillText('служебная запись', 24, 36);

    g.fillStyle = theme.txtMute;
    g.font = '9px ui-monospace, monospace';
    g.fillText('срез · слой · биты', 24, 50);

    g.fillStyle = theme.bg0;
    g.fillRect(24, 62, W - 48, 6);
    g.fillStyle = theme.ok;
    g.fillRect(24, 62, Math.round((W - 48) * 0.62), 6);

    g.fillStyle = theme.combo;
    g.fillRect(24, 72, Math.round((W - 48) * 0.34), 4);

    g.fillStyle = theme.ok;
    g.font = '600 11px ui-monospace, monospace';
    g.fillText('биты', 24, 124);
    g.fillStyle = theme.txt;
    g.font = '700 18px ui-monospace, monospace';
    g.fillText('2 480', 24, 148);
    g.fillStyle = theme.txtMute;
    g.font = '9px ui-monospace, monospace';
    g.fillText('в описи', 24, 164);

    g.fillStyle = theme.warn;
    g.fillText('внимание', 120, 124);
    g.fillStyle = theme.bad;
    g.fillText('опасность', 216, 124);
    g.fillStyle = theme.season;
    g.fillText('сезон', 216, 138);

    g.fillStyle = theme.line;
    g.fillRect(14, 190, W - 28, 1);
  };

  paintPreview();

  const groups = themeGroups();

  for (const g of groups) {
    const head = el('div', 'admBar');
    head.style.position = 'static';
    head.style.borderBottom = '0';
    head.appendChild(el('div', 'grow', g.title));
    wrap.appendChild(head);

    for (const key of g.keys) {
      if (isColorKey(key)) {
        const input = el('input', 'admInput');
        input.type = 'color';
        input.value = String(theme[key]);
        input.style.padding = '2px';
        input.style.minHeight = '40px';
        input.addEventListener('input', () => {
          const next = { ...theme, [key]: input.value } as ThemeTokens;
          commit(next, true);
          paintPreview();
        });
        wrap.appendChild(row(themeLabel(key), input));
        continue;
      }

      if (isImageKey(key)) {
        const file = el('input', 'admInput');
        file.type = 'file';
        file.accept = 'image/png,image/jpeg,image/webp';
        file.addEventListener('change', () => {
          const f = file.files?.[0];
          if (!f) return;
          if (f.size > 900 * 1024) {
            window.alert('картинка больше 900 КБ, уменьши');
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            const url = typeof reader.result === 'string' ? reader.result : '';
            if (!url.startsWith('data:image')) return;
            commit({ ...theme, bgImage: url }, true);
            paintPreview();
          };
          reader.readAsDataURL(f);
        });
        wrap.appendChild(row(themeLabel(key), file));

        const rm = el('button', 'admBtn bad', 'Убрать обои');
        rm.addEventListener('click', () => {
          commit({ ...theme, bgImage: '' });
        });
        wrap.appendChild(rm);
        continue;
      }

      if (isNumberKey(key)) {
        const [lo, hi, step] = numberRange(key);
        const v = Number(theme[key]) || 0;
        wrap.appendChild(
          row(
            themeLabel(key),
            rangeInput(v, lo, hi, step, (val) => {
              commit({ ...theme, [key]: val } as ThemeTokens, true);
              paintPreview();
            })
          )
        );
      }
    }
  }

  wrap.appendChild(note('проверка: ' + (validateTheme(theme).length === 0 ? 'цвета и диапазоны в порядке' : validateTheme(theme).join('; '))));

  const reset = el('button', 'admBtn bad', 'Вернуть базовое оформление');
  reset.addEventListener('click', () => {
    commit({ ...THEME_PRESETS[0]! });
  });
  wrap.appendChild(reset);

  return wrap;
}
