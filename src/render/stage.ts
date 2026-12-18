import lightJson from '../content/lighting.json';
import type { LightParams, LightingSet } from '../sim/types';
import { loadLayerOrder, type LayerId, type LayerOrder } from './layers';
import { loadLightFx, type LightFxParams } from './lightFx';

const LKEY = 'neudalen.lighting.v1';
const SKEY = 'neudalen.stage.v1';

export interface StageTransform {
  x: number;
  y: number;
  z: number;
  scale: number;
  tilt: number;
}

export const STAGE_DEFAULT: StageTransform = { x: 0, y: 0, z: 0, scale: 1, tilt: 0 };

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export const BASE_LIGHT = lightJson as unknown as LightingSet;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function merge(base: LightParams, o: unknown): LightParams {
  if (!o || typeof o !== 'object') return { ...base };
  const src = o as Record<string, unknown>;
  const out: LightParams = { ...base };
  for (const k of Object.keys(base) as (keyof LightParams)[]) {
    const v = src[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

export function loadLighting(): LightingSet {
  const store = ls();
  const fallback = { profile: { ...BASE_LIGHT.profile }, battle: { ...BASE_LIGHT.battle } };
  if (!store) return fallback;
  try {
    const s = store.getItem(LKEY);
    if (!s) return fallback;
    const p = JSON.parse(s) as { profile?: unknown; battle?: unknown };
    return {
      profile: merge(BASE_LIGHT.profile, p.profile),
      battle: merge(BASE_LIGHT.battle, p.battle),
    };
  } catch {
    return fallback;
  }
}

export function saveLighting(set: LightingSet): void {
  try {
    ls()?.setItem(LKEY, JSON.stringify(set));
  } catch {
    /* канал недоступен */
  }
}

export function loadStageTransform(): StageTransform {
  const store = ls();
  if (!store) return { ...STAGE_DEFAULT };
  try {
    const raw = store.getItem(SKEY);
    if (!raw) return { ...STAGE_DEFAULT };
    const p = JSON.parse(raw) as Partial<StageTransform>;
    return {
      x: typeof p.x === 'number' && Number.isFinite(p.x) ? clamp(p.x, -0.4, 0.4) : 0,
      y: typeof p.y === 'number' && Number.isFinite(p.y) ? clamp(p.y, -0.3, 0.3) : 0,
      z: typeof p.z === 'number' && Number.isFinite(p.z) ? clamp(p.z, -1, 1) : 0,
      scale:
        typeof p.scale === 'number' && Number.isFinite(p.scale) ? clamp(p.scale, 0.5, 2.5) : 1,
      tilt: typeof p.tilt === 'number' && Number.isFinite(p.tilt) ? clamp(p.tilt, -45, 45) : 0,
    };
  } catch {
    return { ...STAGE_DEFAULT };
  }
}

export function saveStageTransform(t: StageTransform): void {
  try {
    ls()?.setItem(SKEY, JSON.stringify(t));
  } catch {
    /* канал недоступен */
  }
}

export const LIGHTING = loadLighting();
export const STAGE = loadStageTransform();

export function lightLabel(key: keyof LightParams): string {
  const map: Record<keyof LightParams, string> = {
    topWidth: 'ширина луча сверху',
    bottomWidth: 'ширина луча у пола',
    topAlpha: 'яркость у лампы',
    midAlpha: 'яркость середины',
    bottomAlpha: 'яркость у пола',
    washAlpha: 'засветка фигуры',
    washSize: 'размер засветки',
    poolAlpha: 'пятно на подиуме',
    poolSize: 'размер пятна',
    floorY: 'линия пола',
    figureH: 'высота фигуры',
    figureMax: 'масштаб максимум',
    figureMin: 'масштаб минимум',
    lampGlow: 'свечение лампы',
    vignette: 'затемнение краёв',
  };
  return map[key] ?? key;
}

export function lightRange(key: keyof LightParams): [number, number] {
  if (key === 'floorY' || key === 'figureH' || key === 'washSize' || key === 'poolSize') {
    return [0.3, 0.98];
  }
  if (key === 'figureMax' || key === 'figureMin') return [0.8, 3];
  if (key === 'topWidth' || key === 'bottomWidth') return [0.2, 2.4];
  return [0, 0.5];
}

export interface StageOpts {
  w: number;
  h: number;
  light: LightParams;
  floorY: number;
  figureH: number;
  transform?: StageTransform;
  layers?: LayerOrder;
  lightFx?: LightFxParams;
  drawFigure: (ctx: CanvasRenderingContext2D, cx: number, floorY: number, scale: number) => void;
  drawBackFx?: (ctx: CanvasRenderingContext2D, cx: number, y: number) => void;
  drawFrontFx?: (ctx: CanvasRenderingContext2D, cx: number, y: number) => void;
  nick?: string;
}

export function drawStage(g: CanvasRenderingContext2D, o: StageOpts): void {
  const { w, h, light } = o;
  const tr = o.transform ?? STAGE_DEFAULT;
  const order = o.layers ?? loadLayerOrder();
  const fx = o.lightFx ?? loadLightFx();

  const z = clamp(tr.z, -1, 1);
  const persp = 1 + z * 0.35;
  const beamX = w / 2;
  const cx = w / 2 + tr.x * w;
  const floorY = o.floorY + tr.y * h + z * h * 0.08;
  const figureH = Math.max(10, o.figureH * tr.scale * persp);

  const topW = figureH * light.topWidth;
  const bottomW = figureH * light.bottomWidth;

  const offset = Math.min(1, Math.abs(cx - beamX) / Math.max(1, bottomW * 0.6));
  const dim = offset * fx.dim;

  const scale = clamp(figureH / 62, light.figureMin, light.figureMax);

  const queue: { id: LayerId; p: number; run: () => void }[] = [];
  const add = (id: LayerId, run: () => void): void => {
    queue.push({ id, p: typeof order[id] === 'number' ? order[id] : 0, run });
  };

  // подложка — всегда первая, не участвует в порядке
  const base = g.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, 'rgba(70,240,144,.05)');
  base.addColorStop(1, 'rgba(6,8,13,0)');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  add('beam', () => {
    const beam = g.createLinearGradient(0, 0, 0, floorY);
    beam.addColorStop(0, `rgba(232,238,246,${light.topAlpha})`);
    beam.addColorStop(0.55, `rgba(232,238,246,${light.midAlpha})`);
    beam.addColorStop(1, `rgba(232,238,246,${light.bottomAlpha})`);
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(beamX - topW / 2, 0);
    g.lineTo(beamX + topW / 2, 0);
    g.lineTo(beamX + bottomW / 2, floorY);
    g.lineTo(beamX - bottomW / 2, floorY);
    g.closePath();
    g.fill();
  });

  add('pool', () => {
    if (light.poolAlpha > 0) {
      const pool = g.createRadialGradient(beamX, floorY, 4, beamX, floorY, bottomW * light.poolSize);
      pool.addColorStop(0, `rgba(232,238,246,${light.poolAlpha})`);
      pool.addColorStop(0.6, 'rgba(70,240,144,.05)');
      pool.addColorStop(1, 'rgba(6,8,13,0)');
      g.fillStyle = pool;
      g.beginPath();
      g.ellipse(beamX, floorY, bottomW * light.poolSize, 14, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(30,42,58,.95)';
    g.lineWidth = 1;
    g.beginPath();
    g.ellipse(beamX, floorY, Math.min(w * 0.3, 96) * tr.scale, 14, 0, 0, Math.PI * 2);
    g.stroke();
  });

  add('shadow', () => {
    if (fx.contact <= 0) return;
    const rx = figureH * fx.contactWidth * (1 - z * 0.12);
    const ry = Math.max(4, rx * 0.22);
    const grad = g.createRadialGradient(cx, floorY, 2, cx, floorY, rx);
    grad.addColorStop(0, `rgba(0,0,0,${(fx.contact * 0.9).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(cx, floorY, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  });

  add('backfx', () => {
    if (o.drawBackFx) o.drawBackFx(g, cx, floorY);
  });

  add('halo', () => {
    if (fx.halo <= 0) return;
    const hy = floorY - figureH * 0.62 + 0;
    const radial = g.createRadialGradient(cx, hy, 2, cx, hy, figureH * fx.haloSize);
    radial.addColorStop(0, `${hexAlpha(fx.tint, fx.halo)}`);
    radial.addColorStop(0.45, `${hexAlpha(fx.tint, fx.halo * 0.35)}`);
    radial.addColorStop(1, hexAlpha(fx.tint, 0));
    g.fillStyle = radial;
    g.fillRect(cx - figureH * fx.haloSize, hy - figureH * fx.haloSize, figureH * fx.haloSize * 2, figureH * fx.haloSize * 2);
  });

  add('figure', () => {
    if (Math.abs(tr.tilt) > 0.01) {
      g.save();
      g.translate(cx, floorY);
      g.rotate((tr.tilt * Math.PI) / 180);
      g.translate(-cx, -floorY);
      o.drawFigure(g, cx, floorY - 2, scale);
      g.restore();
    } else {
      o.drawFigure(g, cx, floorY - 2, scale);
    }
  });

  add('dim', () => {
    if (dim <= 0.01) return;
    const bx = cx - figureH * 0.55;
    const by = floorY - figureH * 1.15;
    g.fillStyle = `rgba(6,8,13,${dim.toFixed(3)})`;
    g.fillRect(bx, by, figureH * 1.1, figureH * 1.25);
  });

  add('wash', () => {
    if (light.washAlpha <= 0) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const wash = g.createRadialGradient(
      cx,
      floorY - figureH * 0.78,
      3,
      cx,
      floorY - figureH * 0.5,
      figureH * light.washSize
    );
    wash.addColorStop(0, `rgba(232,238,246,${light.washAlpha})`);
    wash.addColorStop(0.45, `rgba(232,238,246,${(light.washAlpha * 0.3).toFixed(3)})`);
    wash.addColorStop(1, 'rgba(232,238,246,0)');
    g.fillStyle = wash;
    g.fillRect(cx - bottomW, floorY - figureH * 1.2, bottomW * 2, figureH * 1.5);
    g.restore();
  });

  add('frontfx', () => {
    if (o.drawFrontFx) o.drawFrontFx(g, cx, floorY);
  });

  add('plate', () => {
    if (!o.nick) return;
    g.globalAlpha = 0.9;
    g.fillStyle = '#8494A9';
    g.font = '600 10px ui-monospace, monospace';
    g.textAlign = 'center';
    g.fillText(o.nick, cx, floorY + 28);
    g.textAlign = 'start';
    g.globalAlpha = 1;
  });

  add('vignette', () => {
    if (light.vignette <= 0) return;
    const vg = g.createRadialGradient(
      w / 2,
      h * 0.45,
      Math.min(w, h) * 0.3,
      w / 2,
      h * 0.5,
      Math.max(w, h) * 0.78
    );
    vg.addColorStop(0, 'rgba(6,8,13,0)');
    vg.addColorStop(1, `rgba(6,8,13,${light.vignette})`);
    g.fillStyle = vg;
    g.fillRect(0, 0, w, h);
  });

  queue.sort((a, b) => a.p - b.p);

  for (const item of queue) {
    g.save();
    item.run();
    g.restore();
  }
}

function hexAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return `rgba(232,238,246,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const gr = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${gr},${b},${alpha})`;
}
