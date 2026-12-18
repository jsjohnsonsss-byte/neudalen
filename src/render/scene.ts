export type SceneElementId =
  | 'backdrop' | 'beam' | 'pool' | 'shadow' | 'trail' | 'aura' | 'halo'
  | 'figure' | 'wash' | 'pet' | 'pose' | 'nameplate' | 'showcase' | 'vignette';

export interface SceneElement {
  visible: boolean;
  layer: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  rot: number;
}

export type SceneMap = Record<SceneElementId, SceneElement>;

export type SceneGroup = 'hero' | 'scene';

export const SCENE_ELEMENTS: SceneElementId[] = [
  'backdrop', 'beam', 'pool', 'shadow', 'trail', 'aura', 'halo',
  'figure', 'wash', 'pet', 'pose', 'nameplate', 'showcase', 'vignette',
];

export const SCENE_LABEL: Record<SceneElementId, string> = {
  backdrop: 'фон',
  beam: 'луч света',
  pool: 'пятно на подиуме',
  shadow: 'тень под ногами',
  trail: 'след',
  aura: 'аура',
  halo: 'ореол источника',
  figure: 'фигура героя',
  wash: 'засветка фигуры',
  pet: 'питомец',
  pose: 'поза',
  nameplate: 'плашка с ником',
  showcase: 'витрина',
  vignette: 'затемнение краёв',
};

export const SCENE_GROUP: Record<SceneElementId, SceneGroup> = {
  backdrop: 'scene',
  beam: 'scene',
  pool: 'scene',
  shadow: 'hero',
  trail: 'hero',
  aura: 'hero',
  halo: 'hero',
  figure: 'hero',
  wash: 'hero',
  pet: 'hero',
  pose: 'hero',
  nameplate: 'hero',
  showcase: 'scene',
  vignette: 'scene',
};

function el(layer: number, patch: Partial<SceneElement> = {}): SceneElement {
  return { visible: true, layer, x: 0, y: 0, z: 0, scale: 1, rot: 0, ...patch };
}

export const SCENE_DEFAULT: SceneMap = {
  backdrop: el(5),
  beam: el(10),
  pool: el(20),
  shadow: el(25),
  trail: el(28),
  aura: el(30),
  halo: el(35),
  figure: el(40),
  wash: el(45),
  pet: el(50),
  pose: el(52),
  nameplate: el(60),
  showcase: el(65),
  vignette: el(70),
};

const KEY = 'neudalen.scene.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function one(id: SceneElementId, src: unknown): SceneElement {
  const base = SCENE_DEFAULT[id];
  if (!src || typeof src !== 'object') return { ...base };
  const p = src as Record<string, unknown>;
  const num = (k: string, lo: number, hi: number, fb: number): number => {
    const v = p[k];
    return typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fb;
  };
  return {
    visible: typeof p.visible === 'boolean' ? p.visible : base.visible,
    layer: Math.round(num('layer', 0, 999, base.layer)),
    x: num('x', -0.6, 0.6, base.x),
    y: num('y', -0.6, 0.6, base.y),
    z: num('z', -1, 1, base.z),
    scale: num('scale', 0.15, 4, base.scale),
    rot: num('rot', -180, 180, base.rot),
  };
}

export function loadScene(): SceneMap {
  const store = ls();
  const out: SceneMap = { ...SCENE_DEFAULT };
  if (!store) return out;
  try {
    const raw = store.getItem(KEY);
    if (!raw) return out;
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== 'object') return out;
    const src = p as Record<string, unknown>;
    for (const id of SCENE_ELEMENTS) out[id] = one(id, src[id]);
    return out;
  } catch {
    return out;
  }
}

export function saveScene(scene: SceneMap): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(scene));
  } catch {
    /* канал недоступен */
  }
}

export function resetSceneElement(id: SceneElementId, patch?: Partial<SceneElement>): SceneMap {
  const cur = loadScene();
  cur[id] = { ...SCENE_DEFAULT[id], ...(patch ?? {}) };
  saveScene(cur);
  return cur;
}

export function resetScene(): SceneMap {
  const fresh: SceneMap = { ...SCENE_DEFAULT };
  saveScene(fresh);
  return fresh;
}

export function sortedElementIds(scene: SceneMap): SceneElementId[] {
  return SCENE_ELEMENTS.slice().sort((a, b) => (scene[a].layer ?? 0) - (scene[b].layer ?? 0));
}

export function moveLayer(scene: SceneMap, id: SceneElementId, dir: -1 | 1): SceneMap {
  const order = sortedElementIds(scene);
  const i = order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return scene;
  const a = order[i]!;
  const b = order[j]!;
  const la = scene[a].layer;
  const lb = scene[b].layer;
  const next: SceneMap = { ...scene, [a]: { ...scene[a], layer: lb }, [b]: { ...scene[b], layer: la } };
  if (la === lb) {
    next[a] = { ...next[a], layer: la + dir };
    next[b] = { ...next[b], layer: lb - dir };
  }
  saveScene(next);
  return next;
}
