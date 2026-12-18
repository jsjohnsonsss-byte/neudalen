import { COSMETIC_BY_ID, STATUS_BY_ID } from '../sim/content';
import { equippedDef, colorOf, labelOf, type Equipped } from '../sim/cosmetics';
import { drawAura, drawPet, drawPose, drawTrail } from './cosmetics';
import { STAGE_DEFAULT, type StageTransform } from './stage';
import type { LightFxParams } from './lightFx';
import {
  SCENE_DEFAULT, sortedElementIds, type SceneElement, type SceneElementId, type SceneMap,
} from './scene';
import type { LightParams } from '../sim/types';

const RANK_COLOR: string[] = [
  '#8494A9', '#8494A9', '#46F090', '#6C8CFF', '#3FD1C1',
  '#FFE066', '#7BD66A', '#FF9F3D', '#FF4D7E', '#FFC65C', '#E8EEF6',
];

function rankColor(rank: number): string {
  return RANK_COLOR[Math.max(1, Math.min(10, rank))] ?? '#8494A9';
}

function hexAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return `rgba(232,238,246,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export interface SceneShowcaseItem {
  kind: 'status' | 'cosmetic';
  id: string;
}

export interface SceneDrawOpts {
  w: number;
  h: number;
  light: LightParams;
  lightFx: LightFxParams;
  scene: SceneMap;
  stage?: StageTransform;
  eq: Equipped;
  nick: string;
  tMs: number;
  showcase: SceneShowcaseItem[];
  drawFigure: (ctx: CanvasRenderingContext2D, scale: number) => void;
}

function anchorOf(
  id: SceneElementId,
  w: number,
  h: number,
  floorY: number,
  figureH: number
): [number, number] {
  const cx = w / 2;
  switch (id) {
    case 'beam':
    case 'pool':
    case 'shadow':
    case 'figure':
      return [cx, floorY];
    case 'trail':
      return [cx, floorY + 12];
    case 'aura':
      return [cx, floorY - figureH * 0.55];
    case 'halo':
    case 'pet':
      return [cx, floorY - figureH * 0.62];
    case 'wash':
      return [cx, floorY - figureH * 0.5];
    case 'pose':
      return [cx, floorY - figureH * 0.35];
    case 'nameplate':
      return [cx, floorY + 28];
    case 'showcase':
      return [cx, h - 14];
    default:
      return [cx, h / 2];
  }
}

export function drawProfileScene(g: CanvasRenderingContext2D, o: SceneDrawOpts): void {
  const { w, h, light } = o;
  const tr = o.stage ?? STAGE_DEFAULT;
  const gx = tr.x * w;
  const gy = tr.y * h;
  const gs = tr.scale;

  const floorY = h * light.floorY;
  const figureH = h * light.figureH * gs;
  const topW = figureH * light.topWidth;
  const bottomW = figureH * light.bottomWidth;
  const fx = o.lightFx;

  g.clearRect(0, 0, w, h);

  // фон и виньетка рисуются во весь холст и не масштабируются
  const fullCanvas = (id: SceneElementId): boolean => {
    if (id === 'backdrop') {
      const base = g.createLinearGradient(0, 0, 0, h);
      base.addColorStop(0, 'rgba(70,240,144,.05)');
      base.addColorStop(1, 'rgba(6,8,13,0)');
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      return true;
    }
    if (id === 'vignette') {
      if (light.vignette <= 0) return true;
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
      return true;
    }
    return false;
  };

  const drawLocal = (id: SceneElementId): void => {
    const el = o.scene[id] ?? SCENE_DEFAULT[id];

    if (id === 'beam') {
      const beam = g.createLinearGradient(0, -floorY, 0, 0);
      beam.addColorStop(0, `rgba(232,238,246,${light.topAlpha})`);
      beam.addColorStop(0.55, `rgba(232,238,246,${light.midAlpha})`);
      beam.addColorStop(1, `rgba(232,238,246,${light.bottomAlpha})`);
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(-topW / 2, -floorY);
      g.lineTo(topW / 2, -floorY);
      g.lineTo(bottomW / 2, 0);
      g.lineTo(-bottomW / 2, 0);
      g.closePath();
      g.fill();
      return;
    }

    if (id === 'pool') {
      const ringR = Math.min(w * 0.3, 96);
      if (light.poolAlpha > 0) {
        const pool = g.createRadialGradient(0, 0, 4, 0, 0, bottomW * light.poolSize);
        pool.addColorStop(0, `rgba(232,238,246,${light.poolAlpha})`);
        pool.addColorStop(0.6, 'rgba(70,240,144,.05)');
        pool.addColorStop(1, 'rgba(6,8,13,0)');
        g.fillStyle = pool;
        g.beginPath();
        g.ellipse(0, 0, bottomW * light.poolSize, 14, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = 'rgba(30,42,58,.95)';
      g.lineWidth = 1;
      g.beginPath();
      g.ellipse(0, 0, ringR, 14, 0, 0, Math.PI * 2);
      g.stroke();
      return;
    }

    if (id === 'shadow') {
      if (fx.contact <= 0) return;
      const rx = figureH * fx.contactWidth;
      const ry = Math.max(4, rx * 0.22);
      const grad = g.createRadialGradient(0, 0, 2, 0, 0, rx);
      grad.addColorStop(0, `rgba(0,0,0,${(fx.contact * 0.9).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
      return;
    }

    if (id === 'halo') {
      if (fx.halo <= 0) return;
      const radial = g.createRadialGradient(0, 0, 2, 0, 0, figureH * fx.haloSize);
      radial.addColorStop(0, hexAlpha(fx.tint, fx.halo));
      radial.addColorStop(0.45, hexAlpha(fx.tint, fx.halo * 0.35));
      radial.addColorStop(1, hexAlpha(fx.tint, 0));
      g.fillStyle = radial;
      g.fillRect(
        -figureH * fx.haloSize,
        -figureH * fx.haloSize,
        figureH * fx.haloSize * 2,
        figureH * fx.haloSize * 2
      );
      return;
    }

    if (id === 'trail') {
      drawTrail(g, equippedDef(o.eq, 'trail'), 0, 0, 0.8, 0.6, o.tMs, 1);
      return;
    }

    if (id === 'aura') {
      drawAura(g, equippedDef(o.eq, 'aura'), 0, 0, o.tMs, 1);
      return;
    }

    if (id === 'figure') {
      o.drawFigure(g, el.scale);
      return;
    }

    if (id === 'wash') {
      if (light.washAlpha <= 0) return;
      g.save();
      g.globalCompositeOperation = 'lighter';
      const wash = g.createRadialGradient(0, 0, 3, 0, 0, figureH * light.washSize);
      wash.addColorStop(0, `rgba(232,238,246,${light.washAlpha})`);
      wash.addColorStop(0.45, `rgba(232,238,246,${(light.washAlpha * 0.3).toFixed(3)})`);
      wash.addColorStop(1, 'rgba(232,238,246,0)');
      g.fillStyle = wash;
      g.fillRect(-bottomW, -figureH, bottomW * 2, figureH * 1.6);
      g.restore();
      return;
    }

    if (id === 'pet') {
      drawPet(g, equippedDef(o.eq, 'pet'), 0, 0, o.tMs, 1);
      return;
    }

    if (id === 'pose') {
      drawPose(g, equippedDef(o.eq, 'pose'), 0, 0, o.tMs);
      return;
    }

    if (id === 'nameplate') {
      const plate = equippedDef(o.eq, 'nameplate');
      if (!plate || !o.nick) return;
      const color = colorOf(plate);
      g.globalAlpha = 0.95;
      g.fillStyle = color;
      g.font = '600 10px ui-monospace, monospace';
      g.textAlign = 'center';
      g.fillText(o.nick, 0, 0);
      g.globalAlpha = 0.4;
      g.strokeStyle = color;
      g.lineWidth = 1;
      g.strokeRect(-46, -10, 92, 15);
      g.globalAlpha = 1;
      g.textAlign = 'start';
      return;
    }

    if (id === 'showcase') {
      const step = 38;
      const start = -((3 - 1) * step) / 2;
      for (let i = 0; i < 3; i++) {
        const s = o.showcase[i];
        const x = start + i * step;
        g.globalAlpha = 0.28;
        g.fillStyle = '#0C1119';
        g.fillRect(x - 11, -11, 22, 22);
        g.globalAlpha = 0.35;
        g.strokeStyle = '#1E2A3A';
        g.lineWidth = 1.4;
        g.strokeRect(x - 10.5, -10.5, 21, 21);

        if (s && s.id) {
          let col = '#46F090';
          let ch = '·';
          if (s.kind === 'status') {
            const def = STATUS_BY_ID.get(s.id);
            col = def ? rankColor(def.rank) : '#8494A9';
            ch = def ? def.name.charAt(0).toUpperCase() : '?';
          } else {
            const def = COSMETIC_BY_ID.get(s.id) ?? null;
            col = colorOf(def);
            ch = labelOf(def);
          }
          g.globalAlpha = 1;
          g.fillStyle = col;
          g.font = '700 11px ui-monospace, monospace';
          g.textAlign = 'center';
          g.fillText(ch, x, 4);
          g.textAlign = 'start';
        }
        g.globalAlpha = 1;
      }
    }
  };

  for (const id of sortedElementIds(o.scene)) {
    const el = o.scene[id] ?? SCENE_DEFAULT[id];
    if (!el.visible) continue;
    if (fullCanvas(id)) continue;

    const [bx, by] = anchorOf(id, w, h, floorY, figureH);
    const zk = 1 + el.z * 0.3;
    const ax = bx + gx + el.x * w;
    const ay = by + gy + el.y * h + el.z * h * 0.06;

    g.save();
    g.translate(ax, ay);
    if (Math.abs(el.rot) > 0.01) g.rotate((el.rot * Math.PI) / 180);
    g.scale(gs * zk, gs * zk);
    drawLocal(id);
    g.restore();
  }
}
