import type { PaletteDef, RigParams } from '../sim/types';

export interface RigCtx {
  x: number;
  y: number;
  scale: number;
  tMs: number;
  moving: boolean;
  alpha: number;
  flash: number;
}

function headShape(
  ctx: CanvasRenderingContext2D,
  kind: RigParams['head'],
  cx: number,
  cy: number,
  r: number
): void {
  ctx.beginPath();
  if (kind === 'dot') {
    ctx.arc(cx, cy, r * 0.7, 0, Math.PI * 2);
  } else if (kind === 'ring') {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
  } else if (kind === 'poly') {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
}

export function drawRig(
  ctx: CanvasRenderingContext2D,
  rig: RigParams,
  pal: PaletteDef,
  c: RigCtx
): void {
  const s = c.scale * rig.height;
  const sway = Math.sin((c.tMs / 1000) * 0.35 * Math.PI * 2) * rig.sway;
  const stride = c.moving ? Math.sin((c.tMs / 1000) * 1.6 * Math.PI * 2) * rig.stride : 0;
  const bob = Math.sin((c.tMs / 1000) * 0.9 * Math.PI * 2) * rig.bob;

  ctx.save();
  ctx.globalAlpha = c.alpha;
  ctx.translate(c.x, c.y + bob * s * 0.5);
  ctx.scale(s, s);
  ctx.lineWidth = 2;
  ctx.strokeStyle = pal.main;
  ctx.fillStyle = pal.dark;

  const torsoH = 24;
  const shoulderW = 14 * rig.shoulders;
  const hipW = 10;

  if (rig.cape) {
    ctx.beginPath();
    ctx.moveTo(-shoulderW, -torsoH * 0.2);
    ctx.lineTo(-shoulderW - 6 + sway * 0.4, torsoH * 0.9);
    ctx.lineTo(shoulderW + 6 - sway * 0.4, torsoH * 0.9);
    ctx.lineTo(shoulderW, -torsoH * 0.2);
    ctx.closePath();
    ctx.globalAlpha = c.alpha * 0.35;
    ctx.fillStyle = pal.main;
    ctx.fill();
    ctx.globalAlpha = c.alpha;
    ctx.fillStyle = pal.dark;
  }

  if (rig.core !== 'dot') {
    ctx.beginPath();
    ctx.arc(0, -torsoH * 0.35, rig.core === 'ring' ? 8 : 6, 0, Math.PI * 2);
    ctx.strokeStyle = pal.accent;
    ctx.globalAlpha = c.alpha * (0.6 + 0.2 * Math.sin(c.tMs / 300));
    ctx.stroke();
    ctx.globalAlpha = c.alpha;
    ctx.strokeStyle = pal.main;
  }

  ctx.beginPath();
  if (rig.torso === 'block') {
    ctx.rect(-shoulderW * 0.8, -torsoH * 0.5, shoulderW * 1.6, torsoH);
  } else if (rig.torso === 'thin') {
    ctx.moveTo(-shoulderW * 0.5, -torsoH * 0.5);
    ctx.lineTo(shoulderW * 0.5, -torsoH * 0.5);
    ctx.lineTo(hipW * 0.6, torsoH * 0.5);
    ctx.lineTo(-hipW * 0.6, torsoH * 0.5);
    ctx.closePath();
  } else {
    ctx.moveTo(-shoulderW, -torsoH * 0.5);
    ctx.lineTo(shoulderW, -torsoH * 0.5);
    ctx.lineTo(hipW, torsoH * 0.5);
    ctx.lineTo(-hipW, torsoH * 0.5);
    ctx.closePath();
  }
  ctx.stroke();

  const headR = 10;
  const headY = -torsoH * 0.5 - headR - 4 + sway * 0.15;
  headShape(ctx, rig.head, 0, headY, headR);
  ctx.stroke();

  const armCount = Math.max(2, Math.min(4, rig.limbs));
  for (let i = 0; i < armCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const layer = i < 2 ? 0 : 1;
    const baseA = side > 0 ? 0.9 : Math.PI - 0.9;
    const ang = baseA + (side > 0 ? stride : -stride) * 0.02 + sway * 0.02 + layer * 0.35;
    const len = 16 + layer * 4;
    const ox = side * shoulderW * 0.9;
    const oy = -torsoH * 0.4 + layer * 4;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.cos(ang) * len * side, oy + Math.abs(Math.sin(ang)) * len);
    ctx.stroke();
  }

  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(side * hipW * 0.5, torsoH * 0.5);
    ctx.lineTo(side * (hipW * 0.5 + 3) + side * stride * 0.12, torsoH * 0.5 + 16);
    ctx.stroke();
  }

  if (c.flash > 0) {
    ctx.globalAlpha = c.flash * 0.6;
    ctx.strokeStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}
