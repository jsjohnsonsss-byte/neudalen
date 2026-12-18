import { HEROES, PALETTES, STATUS_BY_ID, COSMETIC_BY_ID } from '../sim/content';
import { equippedDef } from '../sim/cosmetics';
import { drawRig } from '../render/rig';
import { getSprite } from '../render/sprites';
import { LIGHTING, loadLighting, loadStageTransform } from '../render/stage';
import { loadLightFx } from '../render/lightFx';
import {
  SCENE_DEFAULT, SCENE_ELEMENTS, SCENE_GROUP, SCENE_LABEL,
  loadScene, moveLayer, resetScene, resetSceneElement, saveScene,
  sortedElementIds, type SceneElement, type SceneElementId, type SceneMap,
} from '../render/scene';
import { drawProfileScene } from '../render/profileScene';
import { CosmeticStore } from '../store/cosmeticStore';
import { el, note, rangeInput, row } from './fields';

export interface SceneTabDeps {
  rerender(): void;
}

export function tabScene(deps: SceneTabDeps): HTMLElement {
  const w = el('div');
  let scene: SceneMap = loadScene();
  let selected: SceneElementId = 'figure';
  let groupEdit = false;

  w.appendChild(
    note('каждый элемент двигается сам. правки применяются сразу и сохраняются. слой решает, кто выше.')
  );

  const canvas = el('canvas', 'admPreview');
  canvas.width = 240;
  canvas.height = 320;
  canvas.style.width = '100%';
  canvas.style.maxWidth = '240px';
  canvas.style.height = 'auto';
  w.appendChild(canvas);

  const paint = (): void => {
    const g = canvas.getContext('2d');
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);

    const store = new CosmeticStore();
    const eq = store.equipped();
    const hh = HEROES.find((h) => h.unlock.type === 'default') ?? HEROES[0]!;
    const pal = PALETTES.find((p) => p.id === hh.rig.palette) ?? PALETTES[0]!;
    const img = (() => {
      const mode = (hh as unknown as { spriteMode?: string }).spriteMode;
      void mode;
      return getSprite(`sprite:${hh.id}`);
    })();
    void img;

    drawProfileScene(g, {
      w: 240,
      h: 320,
      light: LIGHTING.profile,
      lightFx: loadLightFx(),
      scene,
      stage: loadStageTransform(),
      eq,
      nick: 'носитель',
      tMs: 0,
      showcase: [{ kind: 'status', id: '' }, { kind: 'status', id: '' }, { kind: 'status', id: '' }],
      drawFigure: (ctx, scale) => {
        drawRig(ctx, hh.rig, pal, { x: 0, y: 0, scale, tMs: 0, moving: false, alpha: 1, flash: 0 });
      },
    });
  };

  paint();

  const list = el('div');
  const commit = (next: SceneMap): void => {
    scene = next;
    saveScene(scene);
    paint();
    renderList();
  };

  function renderList(): void {
    list.innerHTML = '';
    const order = sortedElementIds(scene);

    for (let i = 0; i < order.length; i++) {
      const id = order[i]!;
      const item = scene[id];
      const isHeroGroup = SCENE_GROUP[id] === 'hero';

      const box = el('div', 'admCheck');
      const head = el('div', 'admBar');
      head.style.position = 'static';
      head.style.padding = '0 0 6px';

      const name = el('button', `admBtn ${selected === id ? 'primary' : ''}`, SCENE_LABEL[id]);
      name.addEventListener('click', () => {
        selected = id;
        deps.rerender();
      });
      head.appendChild(name);

      const vis = el('button', `admBtn ${item.visible ? 'primary' : ''}`, item.visible ? 'виден' : 'скрыт');
      vis.addEventListener('click', () => {
        commit({ ...scene, [id]: { ...item, visible: !item.visible } });
        deps.rerender();
      });
      head.appendChild(vis);

      const up = el('button', 'admBtn', '▲');
      up.addEventListener('click', () => {
        commit(moveLayer(scene, id, -1));
        deps.rerender();
      });
      head.appendChild(up);

      const down = el('button', 'admBtn', '▼');
      down.addEventListener('click', () => {
        commit(moveLayer(scene, id, 1));
        deps.rerender();
      });
      head.appendChild(down);

      box.appendChild(head);
      box.appendChild(
        note(
          `слой ${item.layer} · x ${item.x.toFixed(2)} · y ${item.y.toFixed(2)} · z ${item.z.toFixed(
            2
          )} · ×${item.scale.toFixed(2)}${isHeroGroup ? ' · группа героя' : ''}`
        )
      );

      if (selected === id) {
        const patch = (p: Partial<SceneElement>): void => {
          if (groupEdit && isHeroGroup) {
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
          paint();
          deps.rerender();
        });
        box.appendChild(rst);
      }

      list.appendChild(box);
    }
  }

  const groupToggle = el('button', `admBtn ${groupEdit ? 'primary' : ''}`, 'правки на группу героя');
  groupToggle.addEventListener('click', () => {
    groupEdit = !groupEdit;
    deps.rerender();
  });
  w.appendChild(groupToggle);

  w.appendChild(list);
  renderList();

  w.appendChild(
    note(
      'порядок: ' +
        sortedElementIds(scene)
          .map((id) => SCENE_LABEL[id])
          .join(' → ')
    )
  );

  const all = el('button', 'admBtn bad', 'Сбросить всю сцену');
  all.addEventListener('click', () => {
    scene = resetScene();
    paint();
    deps.rerender();
  });
  w.appendChild(all);

  void SCENE_DEFAULT;
  void STATUS_BY_ID;
  void COSMETIC_BY_ID;
  void equippedDef;

  return w;
}
