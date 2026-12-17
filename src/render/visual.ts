import type { CombatEvent } from '../sim/events';

interface Floater {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  size: number;
  bold: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'spark' | 'ring';
}

const COMBO_WINDOW_MS = 900;
const MAX_FLOATERS = 90;
const MAX_PARTICLES = 420;

const FAMILY_COLOR: Record<string, string> = {
  malware: '#FF2E88',
  garbage: '#8A7BFF',
  daemons: '#4C7DFF',
  threads: '#39FF88',
  bots: '#E8C46A',
  firewall: '#FF9F3D',
  glitch: '#3FD1C1',
  cryptid: '#9AA7B8',
  admin: '#E6EDF3',
};

function familyColor(fam: string): string {
  return FAMILY_COLOR[fam] ?? '#E6EDF3';
}

function critDur(size: number): number {
  return size >= 22 ? 640 : 440;
}

export class VisualState {
  private floaters: Floater[] = [];
  private particles: Particle[] = [];
  private shakeMs = 0;
  private shakeMax = 1;
  private shakePower = 0;
  private comboCount = 0;
  private comboUntil = 0;
  private elapsed = 0;

  get combo(): number {
    return this.comboCount;
  }

  applyEvents(events: CombatEvent[]): void {
    for (const ev of events) {
      if (ev.kind === 'hit') {
        this.pushDamage(ev.x, ev.y, ev.amount, ev.crit);
        this.bumpCombo(ev.x, ev.y);
        if (ev.crit) this.addShake(3, 110);
      } else if (ev.kind === 'damaged') {
        this.pushFloater(ev.x, ev.y - 14, `−${ev.amount}`, '#FF2E88', 18, true);
        this.burst(ev.x, ev.y, '#FF2E88', 5);
        this.addShake(5, 200);
      } else if (ev.kind === 'kill') {
        const col = familyColor(ev.family);
        this.burst(ev.x, ev.y, col, ev.boss ? 28 : 8);
        this.ring(ev.x, ev.y, col, ev.boss ? 42 : 18);
        if (ev.boss) {
          this.pushFloater(ev.x, ev.y - 34, ev.name, '#E8C46A', 22, true);
          this.addShake(14, 520);
          this.ring(ev.x, ev.y, '#E8C46A', 62);
        } else {
          this.addShake(2, 90);
        }
      } else if (ev.kind === 'pickup') {
        this.pushFloater(ev.x, ev.y - 10, `+${ev.bits}`, '#39FF88', 13, false);
      } else if (ev.kind === 'levelup') {
        this.pushFloater(ev.x, ev.y - 42, `слой ${ev.level}`, '#39FF88', 22, true);
        this.ring(ev.x, ev.y, '#39FF88', 44);
        this.addShake(8, 260);
      } else if (ev.kind === 'skill') {
        this.pushFloater(ev.x, ev.y - 42, ev.name, '#E8C46A', 16, true);
        this.ring(ev.x, ev.y, '#E8C46A', 34);
      }
    }
  }

  reset(): void {
    this.floaters = [];
    this.particles = [];
    this.shakeMs = 0;
    this.shakePower = 0;
    this.comboCount = 0;
    this.comboUntil = 0;
  }

  update(dtMs: number): void {
    this.elapsed += dtMs;

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i]!;
      f.life += dtMs;
      f.y += f.vy * (dtMs / 1000);
      if (f.life >= f.maxLife) this.floaters.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life += dtMs;
      p.x += p.vx * (dtMs / 1000);
      p.y += p.vy * (dtMs / 1000);
      p.vx *= 0.94;
      p.vy *= 0.94;
      if (p.life >= p.maxLife) this.particles.splice(i, 1);
    }

    if (this.shakeMs > 0) this.shakeMs = Math.max(0, this.shakeMs - dtMs);
    if (this.comboUntil < this.elapsed) this.comboCount = 0;
  }

  shakeOffset(): { x: number; y: number } {
    if (this.shakeMs <= 0) return { x: 0, y: 0 };
    const k = this.shakeMs / Math.max(1, this.shakeMax);
    const amp = this.shakePower * k;
    return {
      x: (Math.random() * 2 - 1) * amp,
      y: (Math.random() * 2 - 1) * amp,
    };
  }

  addShake(power: number, ms: number): void {
    if (ms > this.shakeMs) {
      this.shakeMs = ms;
      this.shakeMax = ms;
      this.shakePower = power;
    } else {
      this.shakePower = Math.max(this.shakePower, power);
    }
  }

  draw(ctx: CanvasRenderingContext2D, scale: number): void {
    const inv = 1 / Math.max(0.1, scale);

    for (const p of this.particles) {
      const k = 1 - p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, k);
      if (p.kind === 'spark') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * inv, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2 * inv;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.6 + (1 - k) * 1.6) * inv, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    for (const f of this.floaters) {
      const k = 1 - f.life / f.maxLife;
      ctx.globalAlpha = Math.max(0, Math.min(1, k * 1.7));
      ctx.fillStyle = f.color;
      ctx.font = `${f.bold ? '700 ' : '500 '}${Math.max(9, Math.round(f.size * inv))}px ui-monospace, monospace`;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'start';
  }

  private pushDamage(x: number, y: number, amount: number, crit: boolean): void {
    const color = crit ? '#E8C46A' : '#E6EDF3';
    const size = crit ? 22 : 15;
    const text = crit ? `${amount}` : `${amount}`;
    this.pushFloater(x, y - 10, text, color, size, crit);
  }

  private pushFloater(
    x: number,
    y: number,
    text: string,
    color: string,
    size: number,
    bold: boolean
  ): void {
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i]!;
      if (
        f.text === text &&
        Math.abs(f.x - x) < 28 &&
        Math.abs(f.y - y) < 28 &&
        f.life < 220
      ) {
        f.life = 0;
        f.y = Math.min(f.y, y - 10);
        return;
      }
    }

    this.floaters.push({
      x,
      y,
      vy: -44,
      life: 0,
      maxLife: critDur(size),
      text,
      color,
      size,
      bold,
    });
    if (this.floaters.length > MAX_FLOATERS) this.floaters.shift();
  }

  private bumpCombo(x: number, y: number): void {
    if (this.comboUntil > this.elapsed) this.comboCount += 1;
    else this.comboCount = 1;
    this.comboUntil = this.elapsed + COMBO_WINDOW_MS;

    if (this.comboCount > 0 && this.comboCount % 5 === 0) {
      this.pushFloater(x, y - 36, `×${this.comboCount}`, '#39FF88', 21, true);
      this.addShake(2, 80);
    }
  }

  private burst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 150;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0,
        maxLife: 380 + Math.random() * 240,
        size: 2 + Math.random() * 2,
        color,
        kind: 'spark',
      });
    }
    if (this.particles.length > MAX_PARTICLES) {
      this.particles.splice(0, this.particles.length - MAX_PARTICLES);
    }
  }

  private ring(x: number, y: number, color: string, radius: number): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 380,
      size: radius,
      color,
      kind: 'ring',
    });
    if (this.particles.length > MAX_PARTICLES) {
      this.particles.splice(0, this.particles.length - MAX_PARTICLES);
    }
  }
}
