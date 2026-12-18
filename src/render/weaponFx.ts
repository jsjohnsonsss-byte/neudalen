import type { StrikeFx } from '../sim/types';

function progress(st: StrikeFx, now: number): number {
  const age = now - st.born;
  if (age <= 0) return 0;
  return Math.min(1, age / Math.max(1, st.durMs));
}

export function drawStrikes(ctx: CanvasRenderingContext2D, strikes: StrikeFx[], now: number): void {
  for (const st of strikes) {
    const p = progress(st, now);
    if (p >= 1) continue;
    const fade = 1 - p;

    ctx.save();
    ctx.globalAlpha = Math.max(0, fade);

    if (st.kind === 'arc') {
      const sweep = Math.PI * 0.9 * p;
      const a0 = st.angle - sweep / 2;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.thickness;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.radius * (0.75 + 0.25 * p), a0, a0 + sweep);
      ctx.stroke();
    } else if (st.kind === 'thrust') {
      const len = st.radius * (0.4 + 0.9 * p);
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.thickness;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(st.x + Math.cos(st.angle) * len, st.y + Math.sin(st.angle) * len);
      ctx.stroke();
    } else if (st.kind === 'beam') {
      const t = st.targets[0];
      const tx = t ? t.x : st.x + Math.cos(st.angle) * st.radius * 4;
      const ty = t ? t.y : st.y + Math.sin(st.angle) * st.radius * 4;
      const grad = ctx.createLinearGradient(st.x, st.y, tx, ty);
      grad.addColorStop(0, st.color);
      grad.addColorStop(1, 'rgba(232,238,246,0.1)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = st.thickness * (0.7 + 0.6 * (1 - p));
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    } else if (st.kind === 'orbit') {
      const r = st.radius * (0.8 + 0.2 * p);
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.thickness * 0.8;
      ctx.beginPath();
      ctx.ellipse(st.x, st.y, r, r * 0.45, st.angle, 0, Math.PI * 2);
      ctx.stroke();
    } else if (st.kind === 'chain') {
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.thickness * 0.8;
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      for (const t of st.targets) {
        const mx = (st.x + t.x) / 2 + Math.sin(p * 6 + t.x) * 8;
        const my = (st.y + t.y) / 2 + Math.cos(p * 6 + t.y) * 8;
        ctx.quadraticCurveTo(mx, my, t.x, t.y);
      }
      ctx.stroke();
    } else {
      for (const t of st.targets) {
        const k = 1 - p;
        ctx.fillStyle = st.color;
        ctx.beginPath();
        ctx.arc(t.x, t.y, st.thickness * 1.6 * k + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.thickness;
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(st.x + Math.cos(st.angle) * st.radius * 0.6, st.y + Math.sin(st.angle) * st.radius * 0.6);
      ctx.stroke();
    }

    ctx.restore();
  }
}
