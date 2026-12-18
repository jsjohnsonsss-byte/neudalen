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
import { drawRig } from '../render/rig';
import { el, note, numInput, rangeInput, row, txtInput } from './fields';
import type { LightParams, LightingSet } from '../sim/types';

type Tab = 'about' | 'weapons' | 'amps' | 'light' | 'stage' | 'lore' | 'wheel' | 'content';

export function mountAdmin(
  host: HTMLElement,
  opts: { onClose: () => void }
): { open(): void; close(): void } {
  injectStyle();

  let tab: Tab = 'about';
  let lightSet: LightingSet = loadLighting();
  let lightKey: 'profile' | 'battle' = 'profile';
  let stage: StageTransform = loadStageTransform();
  let skin: WheelSkin = loadWheelSkin();
  let loreId = '';
  let loreBuf: LorePair = ['', ''];

  function render(): void {
    host.innerHTML = '';

    const bar = el('div', 'admBar');
    bar.appendChild(el('div', 'grow', 'ОПИСЬ · админка'));

    const btnClose = el('button', 'admBtn bad', 'Закрыть');
    btnClose.addEventListener('click', () => {
      opts.onClose();
    });
    bar.appendChild(btnClose);
    host.appendChild(bar);

    const tabs = el('div', 'admTabs');
    const defs: [Tab, string][] = [
      ['about', 'Обзор'],
      ['weapons', 'Оружие'],
      ['amps', 'Усилители'],
      ['light', 'Свет'],
      ['stage', 'Позиция'],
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
    else if (tab === 'stage') body.appendChild(tabStage());
    else if (tab === 'lore') body.appendChild(tabLore());
    else if (tab === 'wheel') body.appendChild(tabWheel());
    else body.appendChild(tabContent());
    host.appendChild(body);
  }

  function tabAbout(): HTMLElement {
    const w = el('div');
    const errs = validateContent();
    w.appendChild(note('всё меняется здесь и сохраняется сразу. контент-пак публикуется отдельно.'));
    w.appendChild(note(errs.length === 0 ? 'проверка описи: без замечаний' : `замечаний: ${errs.length}`));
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
      note(`простой: ${AMP_TPL.simple.levels} уровней, +${Math.round(AMP_TPL.simple.dmgStep * 100)}% урона за шаг`)
    );
    w.appendChild(
      note(`особый: ${AMP_TPL.special.levels} уровней, +${Math.round(AMP_TPL.special.dmgStep * 100)}%, цепь +${AMP_TPL.special.chainStep}`)
    );

    for (const wp of WEAPONS) {
      const cur = levels[wp.id] ?? { simple: 0, special: 0 };
      const card = el('div', 'admCheck');
      card.appendChild(
        note(`${wp.name} · простой ${cur.simple}/${AMP_TPL.simple.levels} · особый ${cur.special}/${AMP_TPL.special.levels}`)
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

    const canvas = el('canvas', 'admPreview');
    canvas.width = 260;
    canvas.height = 260;
    canvas.style.width = '100%';
    canvas.style.maxWidth = '260px';
    canvas.style.height = 'auto';
    w.appendChild(canvas);

    const L: LightParams = lightSet[lightKey];

    function paint(): void {
      const g = canvas.getContext('2d');
      if (!g) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, 260, 260);
      const floorY = Math.round(260 * L.floorY);
      const figureH = 260 * L.figureH;
      const hh = HEROES.find((h) => h.unlock.type === 'default') ?? HEROES[0]!;
      const pal = PALETTES.find((p) => p.id === hh.rig.palette) ?? PALETTES[0]!;
      drawStage(g, {
        w: 260,
        h: 260,
        light: L,
        floorY,
        figureH,
        transform: tab === 'stage' ? stage : STAGE_DEFAULT,
        nick: 'носитель',
        drawFigure: (ctx, cx, fy, scale) => {
          drawRig(ctx, hh.rig, pal, { x: cx, y: fy, scale, tMs: 0, moving: false, alpha: 1, flash: 0 });
        },
      });
    }

    paint();

    for (const key of Object.keys(L) as (keyof LightParams)[]) {
      const [lo, hi] = lightRange(key);
      w.appendChild(
        row(
          lightLabel(key),
          rangeInput(L[key], lo, hi, 0.01, (v) => {
            lightSet[lightKey] = { ...L, [key]: v };
            saveLighting(lightSet);
            paint();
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

  function tabStage(): HTMLElement {
    const w = el('div');
    w.appendChild(note('положение и масштаб героя в профиле. справа от нуля — вправо, ниже — вниз.'));

    const canvas = el('canvas', 'admPreview');
    canvas.width = 260;
    canvas.height = 300;
    canvas.style.width = '100%';
    canvas.style.maxWidth = '260px';
    canvas.style.height = 'auto';
    w.appendChild(canvas);

    const L = lightSet.profile;

    function paint(): void {
      const g = canvas.getContext('2d');
      if (!g) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, 260, 300);
      const floorY = Math.round(300 * L.floorY);
      const figureH = 300 * L.figureH * stage.scale;
      const hh = HEROES.find((h) => h.unlock.type === 'default') ?? HEROES[0]!;
      const pal = PALETTES.find((p) => p.id === hh.rig.palette) ?? PALETTES[0]!;
      drawStage(g, {
        w: 260,
        h: 300,
        light: L,
        floorY,
        figureH,
        transform: stage,
        nick: 'носитель',
        drawFigure: (ctx, cx, fy, scale) => {
          drawRig(ctx, hh.rig, pal, { x: cx, y: fy, scale, tMs: 0, moving: false, alpha: 1, flash: 0 });
        },
      });
    }

    paint();

    w.appendChild(
      row('Сдвиг вправо', rangeInput(stage.x, -0.4, 0.4, 0.01, (v) => {
        stage = { ...stage, x: v };
        saveStageTransform(stage);
        paint();
      }))
    );
    w.appendChild(
      row('Сдвиг вниз', rangeInput(stage.y, -0.3, 0.3, 0.01, (v) => {
        stage = { ...stage, y: v };
        saveStageTransform(stage);
        paint();
      }))
    );
    w.appendChild(
      row('Масштаб', rangeInput(stage.scale, 0.5, 2.5, 0.05, (v) => {
        stage = { ...stage, scale: v };
        saveStageTransform(stage);
        paint();
      }))
    );
    w.appendChild(
      row('Наклон', rangeInput(stage.tilt, -45, 45, 1, (v) => {
        stage = { ...stage, tilt: v };
        saveStageTransform(stage);
        paint();
      }))
    );

    const reset = el('button', 'admBtn bad', 'Вернуть позицию по умолчанию');
    reset.addEventListener('click', () => {
      stage = { ...STAGE_DEFAULT };
      saveStageTransform(stage);
      render();
    });
    w.appendChild(reset);
    return w;
  }

  function tabLore(): HTMLElement {
    const w = el('div');
    const local = loadLoreOverrides();
    const ids: string[] = [...HEROES.map((h) => h.id)];

    w.appendChild(note('опись сущностей и носителей. правка сохраняется сразу и видна в описи.'));

    const pick = el('div', 'admBar');
    pick.style.position = 'static';
    const sel = el('select', 'admInput');
    const all = Object.keys(LORE_BASE).concat(
      Array.from(new Set([...ids, ...Object.keys(local)]))
    );
    const uniq = Array.from(new Set(all)).sort();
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
      w.appendChild(note('выбери запись в списке выше. ниже — её текущие строки.'));
      return w;
    }

    const cur = loadLoreOverrides()[loreId] ?? LORE_BASE[loreId] ?? null;
    if (cur) loreBuf = [cur[0], cur[1]];

    w.appendChild(
      row('Строка 1', txtInput(loreBuf[0], (v) => {
        loreBuf = [v, loreBuf[1]];
      }))
    );
    w.appendChild(
      row('Строка 2', txtInput(loreBuf[1], (v) => {
        loreBuf = [loreBuf[0], v];
      }))
    );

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
      const gen = loreFor(loreId, hero ? hero.name : loreId, hero ? hero.archetype : 'admin', 'normal', 'enemy');
      loreBuf = gen;
      render();
    });
    w.appendChild(reset);

    w.appendChild(note(`сейчас в описи: ${loreBuf[0] || '—'}`));
    w.appendChild(note(`${loreBuf[1] || '—'}`));
    return w;
  }

  function tabWheel(): HTMLElement {
    const w = el('div');
    w.appendChild(note('подписи и цвета секторов. веса и EV правятся в content/wheel.json и публикуются паком.'));

    WHEEL.slots.forEach((s, i) => {
      const card = el('div', 'admCheck');
      const rowData = skin[s.id] ?? { label: '', color: '' };
      card.appendChild(note(`${s.id} · вес ${s.weight} · EV ${s.evBits}`));
      card.appendChild(
        row('Подпись', txtInput(rowData.label || s.label, (v) => {
          skin = { ...skin, [s.id]: { label: v, color: rowData.color } };
          saveWheelSkin(skin);
        }))
      );
      card.appendChild(
        row('Цвет', txtInput(rowData.color || slotColor(skin, s.id, i), (v) => {
          skin = { ...skin, [s.id]: { label: rowData.label, color: v } };
          saveWheelSkin(skin);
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
    w.appendChild(note(`проверка описи: ${errs.length === 0 ? 'без замечаний' : errs.length + ' замечаний'}`));
    for (const e of errs.slice(0, 20)) w.appendChild(note(`· ${e}`));
    w.appendChild(note(`сущностей: ${HEROES.length} носителей · ${WHEEL.slots.length} секторов колеса`));
    return w;
  }

  return {
    open(): void {
      lightSet = loadLighting();
      stage = loadStageTransform();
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
