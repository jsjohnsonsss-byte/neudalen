import { HEROES, MODES, PALETTES, WHEEL, validateContent } from '../sim/content';
import { WEAPONS, loadWeaponOverrides, saveWeaponOverrides, type WeaponOverride } from '../sim/weapons';
import { AMP_TPL, loadAmpLevels, saveAmpLevels } from '../sim/amps';
import { loadWheelSkin, saveWheelSkin, slotColor, slotLabel, type WheelSkin } from '../sim/wheelSkin';
import { LORE_BASE, loadLoreOverrides, saveLoreOverrides, loreFor, type LorePair } from '../sim/lore';
import { loadTexts, saveTexts, clearText, type TextOverrides } from '../sim/texts';
import {
  SEASON_LIST, loadSeasonState, saveSeasonState, seasonCurrency, seasonDaysLeft, seasonName,
} from '../sim/seasonRuntime';
import {
  BASE_LIGHT, loadLighting, saveLighting, lightLabel, lightRange,
  loadStageTransform, saveStageTransform, STAGE_DEFAULT, type StageTransform,
} from '../render/stage';
import {
  LAYER_IDS, LAYER_LABEL, LAYER_DEFAULT,
  loadLayerOrder, saveLayerOrder, type LayerOrder,
} from '../render/layers';
import {
  LIGHTFX_DEFAULT, lightFxLabel, loadLightFx, saveLightFx, type LightFxParams,
} from '../render/lightFx';
import {
  SCENE_ELEMENTS, SCENE_GROUP, SCENE_LABEL,
  loadScene, saveScene, resetScene, resetSceneElement, moveLayer,
  sortedElementIds, type SceneElement, type SceneElementId, type SceneMap,
} from '../render/scene';
import { drawProfileScene } from '../render/profileScene';
import { drawRig } from '../render/rig';
import { buildStatsPanel } from '../ui/stats';
import { CosmeticStore } from '../store/cosmeticStore';
import { el, note, numInput, rangeInput, row, txtInput } from './fields';
import { tabAssets } from './tabs/assets';
import { tabPlayers } from './tabs/players';
import { tabTuning } from './tabs/tuning';
import { tabTheme } from './tabs/theme';
import { tabBackup } from './tabs/backup';
import { tabCalib } from './tabs/calib';
import { tabSynergy } from './tabs/synergy';
import { tabExtra } from './panelExtra';
import type { LightParams, LightingSet } from '../sim/types';

type Tab =
  | 'about' | 'players' | 'assets' | 'calib' | 'theme' | 'weapons' | 'amps'
  | 'tuning' | 'synergy' | 'light' | 'fxlight' | 'stage' | 'layers' | 'scene'
  | 'lore' | 'texts' | 'wheel' | 'calendar' | 'stats' | 'extra' | 'backup' | 'content';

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
  let scene: SceneMap = loadScene();
  let sceneSelected: SceneElementId = 'figure';
  let groupEdit = false;
  let loreId = '';
  let loreBuf: LorePair = ['', ''];
  let textId = '';
  let textFirst = '';
  let textSecond = '';

  function previewHero(): { rig: (typeof HEROES)[number]['rig']; pal: (typeof PALETTES)[number] } {
    const hh = HEROES.find((h) => h.unlock.type === 'default') ?? HEROES[0]!;
    const pal = PALETTES.find((p) => p.id === hh.rig.palette) ?? PALETTES[0]!;
    return { rig: hh.rig, pal };
  }

  function scenePaint(canvas: HTMLCanvasElement): void {
    const g = canvas.getContext('2d');
    if (!g) return;
    const W = canvas.width;
    const H = canvas.height;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);

    const store = new CosmeticStore();
    const eq = store.equipped();
    const { rig, pal } = previewHero();

    drawProfileScene(g, {
      w: W,
      h: H,
      light: lightSet.profile,
      lightFx: fxLight,
      scene,
      stage,
      eq,
      nick: 'носитель',
      tMs: 0,
      showcase: [
        { kind: 'status', id: '' },
        { kind: 'status', id: '' },
        { kind: 'status', id: '' },
      ],
      drawFigure: (ctx, scale) => {
        drawRig(ctx, rig, pal, { x: 0, y: 0, scale, tMs: 0, moving: false, alpha: 1, flash: 0 });
      },
    });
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
      ['players', 'Игроки'],
      ['assets', 'Спрайты'],
      ['calib', 'Калибровка'],
      ['theme', 'Оформление'],
      ['weapons', 'Оружие'],
      ['amps', 'Усилители'],
      ['tuning', 'Баланс'],
      ['synergy', 'Синергии'],
      ['light', 'Свет'],
      ['fxlight', 'Взаимодействие'],
      ['stage', 'Позиция'],
      ['layers', 'Слои'],
      ['scene', 'Сцена'],
      ['lore', 'Лор'],
      ['texts', 'Тексты'],
      ['wheel', 'Колесо'],
      ['calendar', 'Календарь'],
      ['stats', 'Статистика'],
      ['extra', 'События'],
      ['backup', 'Копия'],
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
    else if (tab === 'players') body.appendChild(tabPlayers({ rerender: render }));
    else if (tab === 'assets') body.appendChild(tabAssets({ rerender: render }));
    else if (tab === 'calib') body.appendChild(tabCalib({ rerender: render }));
    else if (tab === 'theme') body.appendChild(tabTheme({ rerender: render }));
    else if (tab === 'weapons') body.appendChild(tabWeapons());
    else if (tab === 'amps') body.appendChild(tabAmps());
    else if (tab === 'tuning') body.appendChild(tabTuning({ rerender: render }));
    else if (tab === 'synergy') body.appendChild(tabSynergy({ rerender: render }));
    else if (tab === 'light') body.appendChild(tabLight());
    else if (tab === 'fxlight') body.appendChild(tabFxLight());
    else if (tab === 'stage') body.appendChild(tabStage());
    else if (tab === 'layers') body.appendChild(tabLayers());
    else if (tab === 'scene') body.appendChild(tabSceneEditor());
    else if (tab === 'lore') body.appendChild(tabLore());
    else if (tab === 'texts') body.appendChild(tabTexts());
    else if (tab === 'wheel') body.appendChild(tabWheel());
    else if (tab === 'calendar') body.appendChild(tabCalendar());
    else if (tab === 'stats') body.appendChild(buildStatsPanel());
    else if (tab === 'extra') body.appendChild(tabExtra({ rerender: render }));
    else if (tab === 'backup') body.appendChild(tabBackup({ rerender: render }));
    else body.appendChild(tabContent());
    host.appendChild(body);
  }

  function tabAbout(): HTMLElement {
    const w = el('div');
    const errs = validateContent();
    w.appendChild(note('правки сохраняются сразу. каждая вкладка меняет свой кусок сцены, описи, текстов или оформления.'));
    w.appendChild(note(errs.length === 0 ? 'проверка описи: без замечаний' : `замечаний: ${errs.length}`));
    for (const e of errs.slice(0, 10)) w.appendChild(note(`· ${e}`));
    w.appendChild(
      note(
        'игроки — выдача и компенсации. спрайты и калибровка — картинки. баланс и синергии — числа и связки. статистика и события — что происходит у игрока. копия — сохранение и перенос.'
      )
    );
    return w;
  }

  function tabWeapons(): HTMLElement {
    const w = el('div');
    const ov = loadWeaponOverrides();

    for (const base of WEAPONS) {
      const cur: WeaponOverride = ov[base.id] ?? {};
      const card = el('div', 'admCheck');
      card.appendChild(note(`${base.id} · ${base.archetype} · ${base.kind}`));
      card.appendChild(row('Имя', txtInput(cur.name ?? base.name, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), name: v };
        saveWeaponOverrides(ov);
      })));
      card.appendChild(row('Урон ×', numInput(cur.dmgMul ?? base.dmgMul, 0.2, 4, 0.05, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), dmgMul: v };
        saveWeaponOverrides(ov);
      })));
      card.appendChild(row('Частота ×', numInput(cur.rateMul ?? base.rateMul, 0.2, 3, 0.05, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), rateMul: v };
        saveWeaponOverrides(ov);
      })));
      card.appendChild(row('Целей', numInput(cur.targets ?? base.targets, 1, 6, 1, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), targets: v };
        saveWeaponOverrides(ov);
      })));
      card.appendChild(row('Цвет удара', txtInput(cur.anim?.color ?? base.anim.color, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), anim: { ...(ov[base.id]?.anim ?? {}), color: v } };
        saveWeaponOverrides(ov);
      })));
      card.appendChild(row('Взмах, мс', numInput(cur.anim?.swingMs ?? base.anim.swingMs, 60, 900, 10, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), anim: { ...(ov[base.id]?.anim ?? {}), swingMs: v } };
        saveWeaponOverrides(ov);
      })));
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
    w.appendChild(note(`простой: ${AMP_TPL.simple.levels} уровней, +${Math.round(AMP_TPL.simple.dmgStep * 100)}% за шаг`));
    w.appendChild(note(`особый: ${AMP_TPL.special.levels} уровней, +${Math.round(AMP_TPL.special.dmgStep * 100)}%, цепь +${AMP_TPL.special.chainStep}`));

    for (const wp of WEAPONS) {
      const cur = levels[wp.id] ?? { simple: 0, special: 0 };
      const card = el('div', 'admCheck');
      card.appendChild(note(`${wp.name} · ${cur.simple}/${AMP_TPL.simple.levels} · ${cur.special}/${AMP_TPL.special.levels}`));
      card.appendChild(row('Простой', numInput(cur.simple, 0, AMP_TPL.simple.levels, 1, (v) => {
        levels[wp.id] = { simple: v, special: cur.special };
        saveAmpLevels(levels);
      })));
      card.appendChild(row('Особый', numInput(cur.special, 0, AMP_TPL.special.levels, 1, (v) => {
        levels[wp.id] = { simple: cur.simple, special: v };
        saveAmpLevels(levels);
      })));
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
    scenePaint(canvas);

    const L: LightParams = lightSet[lightKey];

    for (const key of Object.keys(L) as (keyof LightParams)[]) {
      const [lo, hi] = lightRange(key);
      w.appendChild(row(lightLabel(key), rangeInput(L[key], lo, hi, 0.01, (v) => {
        lightSet[lightKey] = { ...L, [key]: v };
        saveLighting(lightSet);
        scenePaint(canvas);
      })));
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
    scenePaint(canvas);

    const keys: (keyof LightFxParams)[] = ['contact', 'contactWidth', 'halo', 'haloSize', 'dim'];
    for (const key of keys) {
      const v = fxLight[key];
      w.appendChild(row(lightFxLabel(key), rangeInput(typeof v === 'number' ? v : 0, 0, 1.4, 0.01, (val) => {
        fxLight = { ...fxLight, [key]: val };
        saveLightFx(fxLight);
        scenePaint(canvas);
      })));
    }

    w.appendChild(row('Цвет источника', txtInput(fxLight.tint, (v) => {
      fxLight = { ...fxLight, tint: v };
      saveLightFx(fxLight);
      scenePaint(canvas);
    })));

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
    w.appendChild(note('общий сдвиг сцены: X вправо/влево, Y вверх/вниз, Z ближе/дальше. отдельные элементы — во вкладке «Сцена».'));

    const canvas = previewCanvas(260, 300);
    w.appendChild(canvas);
    scenePaint(canvas);

    const put = (patch: Partial<StageTransform>): void => {
      stage = { ...stage, ...patch };
      saveStageTransform(stage);
      scenePaint(canvas);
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
    w.appendChild(note('чем меньше число, тем раньше слой. порядок ниже — то, как рисуется сейчас.'));

    const canvas = previewCanvas(260, 300);
    w.appendChild(canvas);
    scenePaint(canvas);

    const sorted = LAYER_IDS.slice().sort((a, b) => (layers[a] ?? 0) - (layers[b] ?? 0));
    for (const id of sorted) {
      w.appendChild(row(LAYER_LABEL[id], numInput(layers[id] ?? 0, 0, 999, 1, (v) => {
        layers = { ...layers, [id]: Math.round(v) };
        saveLayerOrder(layers);
        render();
      })));
    }

    w.appendChild(note('порядок: ' + sorted.map((id) => LAYER_LABEL[id]).join(' → ')));

    const reset = el('button', 'admBtn bad', 'Вернуть порядок по умолчанию');
    reset.addEventListener('click', () => {
      layers = { ...LAYER_DEFAULT };
      saveLayerOrder(layers);
      render();
    });
    w.appendChild(reset);
    return w;
  }

  function tabSceneEditor(): HTMLElement {
    const w = el('div');
    w.appendChild(note('каждый элемент двигается сам. правка видна сразу. слой решает, кто выше; ▲ и ▼ меняют порядок.'));

    const canvas = previewCanvas(240, 320);
    w.appendChild(canvas);
    scenePaint(canvas);

    const groupBtn = el(
      'button',
      `admBtn ${groupEdit ? 'primary' : ''}`,
      groupEdit ? 'правки: группа героя' : 'правки: только элемент'
    );
    groupBtn.addEventListener('click', () => {
      groupEdit = !groupEdit;
      render();
    });
    w.appendChild(groupBtn);

    const commit = (next: SceneMap): void => {
      scene = next;
      saveScene(scene);
      scenePaint(canvas);
      render();
    };

    const list = el('div');
    const order = sortedElementIds(scene);

    for (const id of order) {
      const item = scene[id];
      const heroGroup = SCENE_GROUP[id] === 'hero';

      const box = el('div', 'admCheck');
      const head = el('div', 'admBar');
      head.style.position = 'static';
      head.style.padding = '0 0 6px';

      const name = el('button', `admBtn ${sceneSelected === id ? 'primary' : ''}`, SCENE_LABEL[id]);
      name.addEventListener('click', () => {
        sceneSelected = id;
        render();
      });
      head.appendChild(name);

      const vis = el('button', `admBtn ${item.visible ? 'primary' : ''}`, item.visible ? 'виден' : 'скрыт');
      vis.addEventListener('click', () => commit({ ...scene, [id]: { ...item, visible: !item.visible } }));
      head.appendChild(vis);

      const up = el('button', 'admBtn', '▲');
      up.addEventListener('click', () => commit(moveLayer(scene, id, -1)));
      head.appendChild(up);

      const down = el('button', 'admBtn', '▼');
      down.addEventListener('click', () => commit(moveLayer(scene, id, 1)));
      head.appendChild(down);

      box.appendChild(head);
      box.appendChild(
        note(
          `слой ${item.layer} · x ${item.x.toFixed(2)} · y ${item.y.toFixed(2)} · z ${item.z.toFixed(
            2
          )} · ×${item.scale.toFixed(2)}${heroGroup ? ' · группа героя' : ''}`
        )
      );

      if (sceneSelected === id) {
        const patch = (p: Partial<SceneElement>): void => {
          if (groupEdit && heroGroup) {
            const next: SceneMap = { ...scene };
            for (const gid of SCENE_ELEMENTS) {
              if (SCENE_GROUP[gid] !== 'hero') continue;
              next[gid] = { ...next[gid], ...p };
            }
            commit(next);
            return;
          }
          commit({ ...scene, [id]: { ...item, ...p } });
        };

        box.appendChild(row('X', rangeInput(item.x, -0.6, 0.6, 0.01, (v) => patch({ x: v }))));
        box.appendChild(row('Y', rangeInput(item.y, -0.6, 0.6, 0.01, (v) => patch({ y: v }))));
        box.appendChild(row('Z ближе', rangeInput(item.z, -1, 1, 0.02, (v) => patch({ z: v }))));
        box.appendChild(row('Масштаб', rangeInput(item.scale, 0.15, 4, 0.05, (v) => patch({ scale: v }))));
        box.appendChild(row('Поворот', rangeInput(item.rot, -180, 180, 1, (v) => patch({ rot: v }))));

        const rst = el('button', 'admBtn bad', 'Сбросить элемент');
        rst.addEventListener('click', () => {
          scene = resetSceneElement(id);
          scenePaint(canvas);
          render();
        });
        box.appendChild(rst);
      }

      list.appendChild(box);
    }

    w.appendChild(list);
    w.appendChild(note(`порядок: ${order.map((id) => SCENE_LABEL[id]).join(' → ')}`));

    const all = el('button', 'admBtn bad', 'Сбросить всю сцену');
    all.addEventListener('click', () => {
      scene = resetScene();
      scenePaint(canvas);
      render();
    });
    w.appendChild(all);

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

  function tabTexts(): HTMLElement {
    const w = el('div');
    let map: TextOverrides = loadTexts();

    w.appendChild(note('строки карт, режимов, артефактов и колеса. правка подменяет сгенерированный текст сразу во всей игре.'));

    const pick = el('div', 'admBar');
    pick.style.position = 'static';
    const sel = el('select', 'admInput');
    const ids = Array.from(
      new Set([...MODES.map((m) => m.id), ...WHEEL.slots.map((s) => s.id), ...Object.keys(map)])
    ).sort();
    for (const v of ids.slice(0, 500)) {
      const opt = el('option', '', v);
      opt.value = v;
      if (v === textId) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener('change', () => {
      textId = sel.value;
      map = loadTexts();
      const cur = map[textId];
      textFirst = cur ? cur.line1 : '';
      textSecond = cur ? cur.line2 : '';
      render();
    });
    pick.appendChild(sel);
    w.appendChild(pick);

    if (!textId) {
      w.appendChild(note('выбери запись. если ручного текста нет, игра показывает сгенерированный.'));
      w.appendChild(note(`ручных текстов сейчас: ${Object.keys(map).length}`));
      return w;
    }

    w.appendChild(row('Строка 1', txtInput(textFirst, (v) => { textFirst = v; })));
    w.appendChild(row('Строка 2', txtInput(textSecond, (v) => { textSecond = v; })));

    const save = el('button', 'admBtn primary', 'Сохранить текст');
    save.addEventListener('click', () => {
      saveTexts({ ...loadTexts(), [textId]: { line1: textFirst, line2: textSecond } });
      render();
    });
    w.appendChild(save);

    const reset = el('button', 'admBtn bad', 'Убрать ручной текст');
    reset.addEventListener('click', () => {
      clearText(textId);
      textFirst = '';
      textSecond = '';
      render();
    });
    w.appendChild(reset);

    const cur = loadTexts()[textId];
    w.appendChild(note(cur ? `сейчас: ${cur.line1} · ${cur.line2}` : 'ручного текста нет, работает сгенерированный'));
    w.appendChild(note('подсказка длин: строка 1 до 60 знаков, строка 2 до 90.'));

    return w;
  }

  function tabWheel(): HTMLElement {
    const w = el('div');
    w.appendChild(note('подписи и цвета секторов. веса и EV правятся во вкладке «Баланс».'));

    const canvas = previewCanvas(260, 260);
    w.appendChild(canvas);

    const paintWheel = (): void => {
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
        g.globalAlpha = 0.85;
        g.fillStyle = slotColor(skin, slot.id, i);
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
    };

    paintWheel();

    WHEEL.slots.forEach((s, i) => {
      const card = el('div', 'admCheck');
      const cur = skin[s.id] ?? { label: '', color: '' };
      card.appendChild(note(`${s.id} · вес ${s.weight} · EV ${s.evBits}`));
      card.appendChild(row('Подпись', txtInput(cur.label || s.label, (v) => {
        skin = { ...skin, [s.id]: { label: v, color: cur.color } };
        saveWheelSkin(skin);
        paintWheel();
      })));
      card.appendChild(row('Цвет', txtInput(cur.color || slotColor(skin, s.id, i), (v) => {
        skin = { ...skin, [s.id]: { label: cur.label, color: v } };
        saveWheelSkin(skin);
        paintWheel();
      })));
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

  function tabCalendar(): HTMLElement {
    const w = el('div');
    let st = loadSeasonState();

    const stamp = new Date(st.startedAt);
    const iso = `${stamp.getUTCFullYear()}-${String(stamp.getUTCMonth() + 1).padStart(2, '0')}-${String(
      stamp.getUTCDate()
    ).padStart(2, '0')}`;

    w.appendChild(note('сезон назначается паком контента. здесь меняется старт, валюта и отметки.'));
    w.appendChild(
      note(`сейчас: ${seasonName()} · старт ${iso} · осталось ${seasonDaysLeft(st)} дн. · валюта ${seasonCurrency()}`)
    );

    w.appendChild(row('Дата старта', txtInput(iso, (v) => {
      const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return;
      const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      if (!Number.isFinite(t)) return;
      st = { ...st, startedAt: t };
    })));

    const applyDate = el('button', 'admBtn primary', 'Сохранить дату старта');
    applyDate.addEventListener('click', () => {
      saveSeasonState(st);
      render();
    });
    w.appendChild(applyDate);

    w.appendChild(row('Валюта сезона', numInput(st.currency, 0, 999999, 10, (v) => {
      st = { ...st, currency: Math.round(v) };
    })));

    const applyCur = el('button', 'admBtn primary', 'Сохранить валюту');
    applyCur.addEventListener('click', () => {
      saveSeasonState(st);
      render();
    });
    w.appendChild(applyCur);

    const grant = el('button', 'admBtn', '+100 валюты');
    grant.addEventListener('click', () => {
      st = { ...st, currency: st.currency + 100 };
      saveSeasonState(st);
      render();
    });
    w.appendChild(grant);

    const clear = el('button', 'admBtn bad', 'Сбросить полученные награды сезона');
    clear.addEventListener('click', () => {
      st = { ...st, claimed: [] };
      saveSeasonState(st);
      render();
    });
    w.appendChild(clear);

    w.appendChild(note('паки сезонов:'));
    for (const s of SEASON_LIST) w.appendChild(note(`· ${s.id} · ${s.name} · ${s.currencyName}`));

    return w;
  }

  function tabContent(): HTMLElement {
    const w = el('div');
    const errs = validateContent();
    w.appendChild(note(`проверка описи: ${errs.length === 0 ? 'без замечаний' : errs.length + ' замечаний'}`));
    for (const e of errs.slice(0, 20)) w.appendChild(note(`· ${e}`));
    w.appendChild(
      note(
        `носителей: ${HEROES.length} · режимов: ${MODES.length} · оружий: ${WEAPONS.length} · секторов колеса: ${WHEEL.slots.length}`
      )
    );
    return w;
  }

  return {
    open(): void {
      lightSet = loadLighting();
      stage = loadStageTransform();
      layers = loadLayerOrder();
      fxLight = loadLightFx();
      skin = loadWheelSkin();
      scene = loadScene();
      sceneSelected = 'figure';
      groupEdit = false;
      textId = '';
      textFirst = '';
      textSecond = '';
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
  .admPreview{display:block;margin:8px auto;background:#070A10;border:1px solid var(--line-soft);
    border-radius:12px}
  .admSect{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--txt-mute);
    display:flex;align-items:center;gap:10px;margin-top:6px}
  .admSect::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
  .admOk{font-size:11px;color:var(--ok);line-height:1.5}
  .admBad{font-size:11px;color:var(--bad);line-height:1.5}
  `;
  document.head.appendChild(st);
                                                  }
