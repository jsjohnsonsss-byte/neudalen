import { HEROES, PALETTES, WHEEL, validateContent } from '../sim/content';
import { WEAPONS, loadWeaponOverrides, saveWeaponOverrides, type WeaponOverride } from '../sim/weapons';
import { AMP_TPL, loadAmpLevels, saveAmpLevels } from '../sim/amps';
import { loadWheelSkin, saveWheelSkin, slotColor, slotLabel, type WheelSkin } from '../sim/wheelSkin';
import { LORE_BASE, loadLoreOverrides, saveLoreOverrides, loreFor, type LorePair } from '../sim/lore';
import {
  BASE_LIGHT, loadLighting, saveLighting, lightLabel, lightRange,
  loadStageTransform, saveStageTransform, drawStage, STAGE_DEFAULT,
  type StageTransform,
} from '../render/stage';
import {
  LAYER_IDS, LAYER_LABEL, LAYER_DEFAULT,
  loadLayerOrder, saveLayerOrder, type LayerOrder,
} from '../render/layers';
import {
  LIGHTFX_DEFAULT, lightFxLabel, loadLightFx, saveLightFx, type LightFxParams,
} from '../render/lightFx';
import { drawRig } from '../render/rig';
import { el, note, numInput, rangeInput, row, txtInput } from './fields';
import type { LightParams, LightingSet } from '../sim/types';

type Tab =
  | 'about' | 'weapons' | 'amps' | 'light' | 'fxlight'
  | 'stage' | 'layers' | 'lore' | 'wheel' | 'content';

export function mountAdmin(
  host: HTMLElement,
  opts: { onClose: () => void }
): { open(): void; close(): void } {
  injectStyle();

  let tab: Tab = 'about';
  let lightSet: LightingSet = loadLighting();
  let lightKey: 'profile' | 'battle' = 'profile';
  let stage: StageTransform = loadStageTransform();
  let layers: LayerOrder = loadLayerOrder();
  let fxLight: LightFxParams = loadLightFx();
  let skin: WheelSkin = loadWheelSkin();
  let loreId = '';
  let loreBuf: LorePair = ['', ''];

  function previewHero(): { rig: typeof HEROES[number]['rig']; pal: typeof PALETTES[number] } {
    const hh = HEROES.find((h) => h.unlock.type === 'default') ?? HEROES[0]!;
    const pal = PALETTES.find((p) => p.id === hh.rig.palette) ?? PALETTES[0]!;
    return { rig: hh.rig, pal };
  }

  function render(): void {
    host.innerHTML = '';

    const bar = el('div', 'admBar');
    bar.appendChild(el('div', 'grow', 'ОПИСЬ · админка'));
    const btnClose = el('button', 'admBtn bad', 'Закрыть');
    btnClose.addEventListener('click', () => opts.onClose());
    bar.appendChild(btnClose);
    host.appendChild(bar);

    const tabs = el('div', 'admTabs');
    const defs: [Tab, string][] = [
      ['about', 'Обзор'],
      ['weapons', 'Оружие'],
      ['amps', 'Усилители'],
      ['light', 'Свет'],
      ['fxlight', 'Взаимодействие'],
      ['stage', 'Позиция'],
      ['layers', 'Слои'],
      ['lore', 'Лор'],
      ['wheel', 'Колесо'],
      ['content', 'Контент'],
    ];
    for (const [id, name] of defs) {
      const b = el('button', `admTab ${tab === id ? 'on' : ''}`, name);
      b.addEventListener('click', () => {
        tab = id;
        render();
      });
      tabs.appendChild(b);
    }
    host.appendChild(tabs);

    const body = el('div', 'admBody');
    if (tab === 'about') body.appendChild(tabAbout());
    else if (tab === 'weapons') body.appendChild(tabWeapons());
    else if (tab === 'amps') body.appendChild(tabAmps());
    else if (tab === 'light') body.appendChild(tabLight());
    else if (tab === 'fxlight') body.appendChild(tabFxLight());
    else if (tab === 'stage') body.appendChild(tabStage());
    else if (tab === 'layers') body.appendChild(tabLayers());
    else if (tab === 'lore') body.appendChild(tabLore());
    else if (tab === 'wheel') body.appendChild(tabWheel());
    else body.appendChild(tabContent());
    host.appendChild(body);
  }

  function previewCanvas(width = 260, height = 300): HTMLCanvasElement {
    const canvas = el('canvas', 'admPreview');
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = '100%';
    canvas.style.maxWidth = `${width}px`;
    canvas.style.height = 'auto';
    return canvas;
  }

  function paintPreview(canvas: HTMLCanvasElement, withStage: boolean): void {
    const g = canvas.getContext('2d');
    if (!g) return;
    const W = canvas.width;
    const H = canvas.height;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);

    const L = lightSet.profile;
    const { rig, pal } = previewHero();
    const floorY = Math.round(H * L.floorY);
    const figureH = H * L.figureH;

    drawStage(g, {
      w: W,
      h: H,
      light: L,
      floorY,
      figureH,
      transform: withStage ? stage : STAGE_DEFAULT,
      layers,
      lightFx: fxLight,
      nick: 'носитель',
      drawFigure: (ctx, cx, fy, scale) => {
        drawRig(ctx, rig, pal, { x: cx, y: fy, scale, tMs: 0, moving: false, alpha: 1, flash: 0 });
      },
    });
  }

  function tabAbout(): HTMLElement {
    const w = el('div');
    const errs = validateContent();
    w.appendChild(note('правки сохраняются сразу. порядок слоёв влияет на профиль и превью.'));
    w.appendChild(
      note(errs.length === 0 ? 'проверка описи: без замечаний' : `замечаний: ${errs.length}`)
    );
    for (const e of errs.slice(0, 10)) w.appendChild(note(`· ${e}`));
    return w;
  }

  function tabWeapons(): HTMLElement {
    const w = el('div');
    const ov = loadWeaponOverrides();

    for (const base of WEAPONS) {
      const cur: WeaponOverride = ov[base.id] ?? {};
      const card = el('div', 'admCheck');
      card.appendChild(note(`${base.id} · ${base.archetype} · ${base.kind}`));
      card.appendChild(
        row('Имя', txtInput(cur.name ?? base.name, (v) => {
          ov[base.id] = { ...(ov[base.id] ?? {}), name: v };
          saveWeaponOverrides(ov);
        }))
      );
      card.appendChild(
        row('Урон ×', numInput(cur.dmgMul ?? base.dmgMul, 0.2, 4, 0.05, (v) => {
          ov[base.id] = { ...(ov[base.id] ?? {}), dmgMul: v };
          saveWeaponOverrides(ov);
        }))
      );
      card.appendChild(
        row('Частота ×', numInput(cur.rateMul ?? base.rateMul, 0.2, 3, 0.05, (v) => {
          ov[base.id] = { ...(ov[base.id] ?? {}), rateMul: v };
          saveWeaponOverrides(ov);
        }))
      );
      card.appendChild(
        row('Целей', numInput(cur.targets ?? base.targets, 1, 6, 1, (v) => {
          ov[base.id] = { ...(ov[base.id] ?? {}), targets: v };
          saveWeaponOverrides(ov);
        }))
      );
      card.appendChild(
        row('Цвет удара', txtInput(cur.anim?.color ?? base.anim.color, (v) => {
          ov[base.id] = { ...(ov[base.id] ?? {}), anim: { ...(ov[base.id]?.anim ?? {}), color: v } };
          saveWeaponOverrides(ov);
        }))
      );
      card.appendChild(
        row('Взмах, мс', numInput(cur.anim?.swingMs ?? base.anim.swingMs, 60, 900, 10, (v) => {
          ov[base.id] = { ...(ov[base.id] ?? {}), anim: { ...(ov[base.id]?.anim ?? {}), swingMs: v } };
          saveWeaponOverrides(ov);
        }))
      );
      card.appendChild(note(base.lore[0]));
      w.appendChild(card);
    }

    const reset = el('button', 'admBtn bad', 'Сбросить правки оружия');
    reset.addEventListener('click', () => {
      saveWeaponOverrides({});
      render();
    });
    w.appendChild(reset);
    return w;
  }

  function tabAmps(): HTMLElement {
    const w = el('div');
    const levels = loadAmpLevels();
    w.appendChild(
      note(`простой: ${AMP_TPL.simple.levels} уровней, +${Math.round(AMP_TPL.simple.dmgStep * 100)}% за шаг`)
    );
    w.appendChild(
      note(`особый: ${AMP_TPL.special.levels} уровней, +${Math.round(AMP_TPL.special.dmgStep * 100)}%, цепь +${AMP_TPL.special.chainStep}`)
    );

    for (const wp of WEAPONS) {
      const cur = levels[wp.id] ?? { simple: 0, special: 0 };
      const card = el('div', 'admCheck');
      card.appendChild(
        note(`${wp.name} · ${cur.simple}/${AMP_TPL.simple.levels} · ${cur.special}/${AMP_TPL.special.levels}`)
      );
      card.appendChild(
        row('Простой', numInput(cur.simple, 0, AMP_TPL.simple.levels, 1, (v) => {
          levels[wp.id] = { simple: v, special: cur.special };
          saveAmpLevels(levels);
        }))
      );
      card.appendChild(
        row('Особый', numInput(cur.special, 0, AMP_TPL.special.levels, 1, (v) => {
          levels[wp.id] = { simple: cur.simple, special: v };
          saveAmpLevels(levels);
        }))
      );
      w.appendChild(card);
    }

    const reset = el('button', 'admBtn bad', 'Сбросить усилители');
    reset.addEventListener('click', () => {
      saveAmpLevels({});
      render();
    });
    w.appendChild(reset);
    return w;
  }

  function tabLight(): HTMLElement {
    const w = el('div');

    const pick = el('div', 'admBar');
    pick.style.position = 'static';
    const p1 = el('button', `admBtn ${lightKey === 'profile' ? 'primary' : ''}`, 'профиль');
    p1.addEventListener('click', () => {
      lightKey = 'profile';
      render();
    });
    const p2 = el('button', `admBtn ${lightKey === 'battle' ? 'primary' : ''}`, 'бой');
    p2.addEventListener('click', () => {
      lightKey = 'battle';
      render();
    });
    pick.appendChild(p1);
    pick.appendChild(p2);
    w.appendChild(pick);

    const canvas = previewCanvas(260, 300);
    w.appendChild(canvas);
    paintPreview(canvas, true);

    const L: LightParams = lightSet[lightKey];

    for (const key of Object.keys(L) as (keyof LightParams)[]) {
      const [lo, hi] = lightRange(key);
      w.appendChild(
        row(
          lightLabel(key),
          rangeInput(L[key], lo, hi, 0.01, (v) => {
            lightSet[lightKey] = { ...L, [key]: v };
            saveLighting(lightSet);
            paintPreview(canvas, true);
          })
        )
      );
    }

    const reset = el('button', 'admBtn bad', 'Вернуть базовый свет');
    reset.addEventListener('click', () => {
      lightSet = { profile: { ...BASE_LIGHT.profile }, battle: { ...BASE_LIGHT.battle } };
      saveLighting(lightSet);
      render();
    });
    w.appendChild(reset);
    return w;
  }

  function tabFxLight(): HTMLElement {
    const w = el('div');
    w.appendChild(note('как свет ложится на героя: тень, ореол источника, затемнение вне луча, цвет.'));

    const canvas = previewCanvas(260, 300);
    w.appendChild(canvas);
    paintPreview(canvas, true);

    const keys: (keyof LightFxParams)[] = ['contact', 'contactWidth', 'halo', 'haloSize', 'dim'];
    for (const key of keys) {
      const v = fxLight[key];
      w.appendChild(
        row(
          lightFxLabel(key),
          rangeInput(typeof v === 'number' ? v : 0, 0, 1.4, 0.01, (val) => {
            fxLight = { ...fxLight, [key]: val };
            saveLightFx(fxLight);
            paintPreview(canvas, true);
          })
        )
      );
    }

    w.appendChild(
      row('Цвет источника', txtInput(fxLight.tint, (v) => {
        fxLight = { ...fxLight, tint: v };
        saveLightFx(fxLight);
        paintPreview(canvas, true);
      }))
    );

    const reset = el('button', 'admBtn bad', 'Сбросить взаимодействие');
    reset.addEventListener('click', () => {
      fxLight = { ...LIGHTFX_DEFAULT };
      saveLightFx(fxLight);
      render();
    });
    w.appendChild(reset);
    return w;
  }

  function tabStage(): HTMLElement {
    const w = el('div');
    w.appendChild(
      note('три плоскости: X — влево/вправо, Y — вверх/вниз, Z — ближе/дальше. дальше — меньше и выше.')
    );

    const canvas = previewCanvas(260, 300);
    w.appendChild(canvas);
    paintPreview(canvas, true);

    const put = (patch: Partial<StageTransform>): void => {
      stage = { ...stage, ...patch };
      saveStageTransform(stage);
      paintPreview(canvas, true);
    };

    w.appendChild(row('X вправо', rangeInput(stage.x, -0.4, 0.4, 0.01, (v) => put({ x: v }))));
    w.appendChild(row('Y вниз', rangeInput(stage.y, -0.3, 0.3, 0.01, (v) => put({ y: v }))));
    w.appendChild(row('Z глубина', rangeInput(stage.z, -1, 1, 0.02, (v) => put({ z: v }))));
    w.appendChild(row('Масштаб', rangeInput(stage.scale, 0.5, 2.5, 0.05, (v) => put({ scale: v }))));
    w.appendChild(row('Наклон', rangeInput(stage.tilt, -45, 45, 1, (v) => put({ tilt: v }))));

    w.appendChild(note(`сейчас: x ${stage.x.toFixed(2)} · y ${stage.y.toFixed(2)} · z ${stage.z.toFixed(2)}`));

    const reset = el('button', 'admBtn bad', 'Сбросить позицию');
    reset.addEventListener('click', () => {
      stage = { ...STAGE_DEFAULT };
      saveStageTransform(stage);
      render();
    });
    w.appendChild(reset);
    return w;
  }

  function tabLayers(): HTMLElement {
    const w = el('div');
    w.appendChild(note('чем меньше число, тем раньше слой рисуется. фигура должна быть выше тени и ниже засветки.'));

    const canvas = previewCanvas(260, 300);
    w.appendChild(canvas);
    paintPreview(canvas, true);

    const sorted = LAYER_IDS.slice().sort((a, b) => (layers[a] ?? 0) - (layers[b] ?? 0));
    for (const id of sorted) {
      w.appendChild(
        row(
          LAYER_LABEL[id],
          numInput(layers[id] ?? 0, 0, 999, 1, (v) => {
            layers = { ...layers, [id]: Math.round(v) };
            saveLayerOrder(layers);
            render();
          })
        )
      );
    }

    w.appendChild(
      note(
        'порядок: ' +
          LAYER_IDS.slice()
            .sort((a, b) => (layers[a] ?? 0) - (layers[b] ?? 0))
            .map((id) => LAYER_LABEL[id])
            .join(' → ')
      )
    );

    const reset = el('button', 'admBtn bad', 'Вернуть порядок по умолчанию');
    reset.addEventListener('click', () => {
      layers = { ...LAYER_DEFAULT };
      saveLayerOrder(layers);
      render();
    });
    w.appendChild(reset);
    return w;
  }

  function tabLore(): HTMLElement {
    const w = el('div');
    const local = loadLoreOverrides();

    w.appendChild(note('опись сущностей и носителей. правка сохраняется сразу и видна в описи.'));

    const pick = el('div', 'admBar');
    pick.style.position = 'static';
    const sel = el('select', 'admInput');
    const uniq = Array.from(
      new Set([...Object.keys(LORE_BASE), ...Object.keys(local), ...HEROES.map((h) => h.id)])
    ).sort();
    for (const id of uniq.slice(0, 400)) {
      const opt = el('option', '', id);
      opt.value = id;
      if (id === loreId) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener('change', () => {
      loreId = sel.value;
      const fromLocal = loadLoreOverrides()[loreId];
      const fromBase = LORE_BASE[loreId];
      loreBuf = fromLocal ?? fromBase ?? ['', ''];
      render();
    });
    pick.appendChild(sel);
    w.appendChild(pick);

    if (!loreId) {
      w.appendChild(note('выбери запись в списке. ниже её строки.'));
      return w;
    }

    const cur = loadLoreOverrides()[loreId] ?? LORE_BASE[loreId] ?? null;
    if (cur) loreBuf = [cur[0], cur[1]];

    w.appendChild(row('Строка 1', txtInput(loreBuf[0], (v) => { loreBuf = [v, loreBuf[1]]; })));
    w.appendChild(row('Строка 2', txtInput(loreBuf[1], (v) => { loreBuf = [loreBuf[0], v]; })));

    const save = el('button', 'admBtn primary', 'Сохранить лор');
    save.addEventListener('click', () => {
      saveLoreOverrides({ ...loadLoreOverrides(), [loreId]: loreBuf });
      render();
    });
    w.appendChild(save);

    const reset = el('button', 'admBtn bad', 'Сбросить к сгенерированному');
    reset.addEventListener('click', () => {
      const map = loadLoreOverrides();
      delete map[loreId];
      saveLoreOverrides(map);
      const hero = HEROES.find((h) => h.id === loreId);
      loreBuf = loreFor(loreId, hero ? hero.name : loreId, hero ? hero.archetype : 'admin', 'normal', 'enemy');
      render();
    });
    w.appendChild(reset);

    w.appendChild(note(loreBuf[0] || '—'));
    w.appendChild(note(loreBuf[1] || '—'));
    return w;
  }

  function tabWheel(): HTMLElement {
    const w = el('div');
    w.appendChild(note('подписи и цвета секторов. веса и EV правятся паком контента.'));

    const canvas = previewCanvas(260, 260);
    w.appendChild(canvas);

    function paintWheel(): void {
      const g = canvas.getContext('2d');
      if (!g) return;
      const W = canvas.width;
      const H = canvas.height;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      const cx = W / 2;
      const cy = H / 2;
      const r = Math.min(W, H) * 0.44;
      const count = Math.max(2, WHEEL.slots.length);
      const step = (Math.PI * 2) / count;

      g.fillStyle = '#070A10';
      g.beginPath();
      g.arc(cx, cy, r + 4, 0, Math.PI * 2);
      g.fill();

      for (let i = 0; i < count; i++) {
        const slot = WHEEL.slots[i]!;
        const a0 = i * step;
        const a1 = a0 + step;
        g.beginPath();
        g.moveTo(cx, cy);
        g.arc(cx, cy, r, a0, a1);
        g.closePath();
        g.fillStyle = slotColor(skin, slot.id, i);
        g.globalAlpha = 0.85;
        g.fill();
        g.globalAlpha = 1;
        g.strokeStyle = 'rgba(6,8,13,.8)';
        g.lineWidth = 1.5;
        g.stroke();
      }

      g.fillStyle = '#0C1119';
      g.beginPath();
      g.arc(cx, cy, r * 0.2, 0, Math.PI * 2);
      g.fill();
    }

    paintWheel();

    WHEEL.slots.forEach((s, i) => {
      const card = el('div', 'admCheck');
      const cur = skin[s.id] ?? { label: '', color: '' };
      card.appendChild(note(`${s.id} · вес ${s.weight} · EV ${s.evBits}`));
      card.appendChild(
        row('Подпись', txtInput(cur.label || s.label, (v) => {
          skin = { ...skin, [s.id]: { label: v, color: cur.color } };
          saveWheelSkin(skin);
          paintWheel();
        }))
      );
      card.appendChild(
        row('Цвет', txtInput(cur.color || slotColor(skin, s.id, i), (v) => {
          skin = { ...skin, [s.id]: { label: cur.label, color: v } };
          saveWheelSkin(skin);
          paintWheel();
        }))
      );
      card.appendChild(note(`сейчас: ${slotLabel(skin, s.id, s.label || s.id)}`));
      w.appendChild(card);
    });

    const reset = el('button', 'admBtn bad', 'Вернуть подписи по умолчанию');
    reset.addEventListener('click', () => {
      skin = {};
      saveWheelSkin(skin);
      render();
    });
    w.appendChild(reset);
    return w;
  }

  function tabContent(): HTMLElement {
    const w = el('div');
    const errs = validateContent();
    w.appendChild(
      note(`проверка описи: ${errs.length === 0 ? 'без замечаний' : errs.length + ' замечаний'}`)
    );
    for (const e of errs.slice(0, 20)) w.appendChild(note(`· ${e}`));
    w.appendChild(note(`носителей: ${HEROES.length} · секторов колеса: ${WHEEL.slots.length}`));
    return w;
  }

  return {
    open(): void {
      lightSet = loadLighting();
      stage = loadStageTransform();
      layers = loadLayerOrder();
      fxLight = loadLightFx();
      skin = loadWheelSkin();
      tab = 'about';
      render();
    },
    close(): void {
      host.innerHTML = '';
    },
  };
}

function injectStyle(): void {
  if (document.getElementById('admStyle2')) return;
  const st = document.createElement('style');
  st.id = 'admStyle2';
  st.textContent = `
  .adminHost{color:var(--txt);font-family:var(--font-ui);font-size:13px}
  .admBar{position:sticky;top:0;display:flex;gap:8px;align-items:center;padding:10px 12px;
    background:var(--bg-0);border-bottom:1px solid var(--line-soft);z-index:3;flex-wrap:wrap}
  .admBar .grow{flex:1;min-width:120px;font-size:12px;letter-spacing:.06em}
  .admBtn{min-height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .admBtn.primary{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12)}
  .admBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .admTabs{display:flex;gap:6px;padding:8px 12px;border-bottom:1px solid var(--line-soft);overflow-x:auto}
  .admTabs::-webkit-scrollbar{height:0}
  .admTab{padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:transparent;
    color:var(--txt);font-family:inherit;font-size:12px;white-space:nowrap}
  .admTab.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.1)}
  .admBody{padding:12px;display:grid;gap:10px}
  .admRow{display:grid;grid-template-columns:120px 1fr;gap:8px;align-items:center}
  .admLabel{font-size:11px;color:var(--txt-mute)}
  .admInput{width:100%;min-height:36px;padding:6px 8px;border-radius:8px;border:1px solid var(--line);
    background:var(--bg-2);color:var(--txt);font-family:inherit;font-size:13px}
  .admNote{font-size:11px;color:var(--txt-dim);line-height:1.5}
  .admRange{display:flex;gap:8px;align-items:center}
  .admRangeOut{min-width:40px;text-align:right;font-size:12px;color:var(--txt-mute)}
  .admCheck{padding:8px;border-radius:10px;border:1px solid var(--line-soft);
    margin-bottom:6px;background:var(--bg-2)}
  .admPreview{display:block;margin:8px 0;background:#070A10;border:1px solid var(--line-soft);
    border-radius:12px}
  `;
  document.head.appendChild(st);
}
