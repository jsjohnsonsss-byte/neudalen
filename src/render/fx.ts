import type { FxDef } from '../sim/types';

function hash(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export function drawSpawnFx(
  ctx: CanvasRenderingContext2D,
  fx: FxDef,
  x: number,
  y: number,
  r: number,
  progress: number,
  color: string
): void {
  if (progress >= 1 || progress <= 0) return;
  const p = Math.max(0, Math.min(1, progress));
  const bands = Number(fx.params.bands ?? 6);
  const offset = Number(fx.params.offset ?? 8);
  const rings = Number(fx.params.rings ?? 3);
  const layers = Number(fx.params.layers ?? 3);

  ctx.save();

  if (fx.renderer === 'glitchIn') {
    ctx.globalAlpha = p;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    for (let i = 0; i < bands; i++) {
      const yy = y - r + (i / bands) * r * 2;
      const dx = (hash(i * 7 + x) - 0.5) * offset * (1 - p);
      ctx.beginPath();
      ctx.moveTo(x - r + dx, yy);
      ctx.lineTo(x + r + dx, yy);
      ctx.stroke();
    }
    ctx.globalAlpha = p * 0.6;
    ctx.beginPath();
    ctx.arc(x, y, r * (0.6 + 0.4 * p), 0, Math.PI * 2);
    ctx.stroke();
  } else if (fx.renderer === 'glitchOut') {
    ctx.globalAlpha = 1 - p;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    for (let i = 0; i < bands; i++) {
      const yy = y - r + (i / bands) * r * 2;
      const dx = (hash(i * 13 + y) - 0.5) * offset * p;
      ctx.beginPath();
      ctx.moveTo(x - r + dx, yy);
      ctx.lineTo(x + r + dx, yy);
      ctx.stroke();
    }
  } else if (fx.renderer === 'rift') {
    ctx.globalAlpha = 1 - p * 0.7;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    for (let i = 0; i < rings; i++) {
      const k = Math.max(0, p - i * 0.12);
      ctx.beginPath();
      ctx.arc(x, y, r * (0.4 + 1.6 * k), 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (fx.renderer === 'materialize') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = Math.min(1, p * 2);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    if (p > 0.35 && layers >= 2) {
      ctx.globalAlpha = (p - 0.35) / 0.65;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.7, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (p > 0.7 && layers >= 3) {
      ctx.globalAlpha = (p - 0.7) / 0.3;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (fx.renderer === 'dissolve') {
    ctx.globalAlpha = p;
    ctx.fillStyle = color;
    const n = Math.round(18 * p);
    for (let i = 0; i < n; i++) {
      const a = hash(i * 3.1) * Math.PI * 2;
      const d = r * (0.3 + hash(i * 7.7) * 1.2) * p;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (fx.renderer === 'bootUp') {
    ctx.globalAlpha = Math.min(1, p * 1.4);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    const gather = 1 - p;
    for (let i = 0; i < 5; i++) {
      const yy = y - r + (i / 4) * r * 2;
      ctx.beginPath();
      ctx.moveTo(x - r * (1 + gather), yy);
      ctx.lineTo(x + r * (1 + gather), yy);
      ctx.stroke();
    }
    ctx.globalAlpha = p * 0.8;
    ctx.beginPath();
    ctx.arc(x, y, r * p, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.globalAlpha = p;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r * (0.5 + 0.5 * p), 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}
