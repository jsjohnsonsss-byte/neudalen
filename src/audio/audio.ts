type SoundName = 'hit' | 'crit' | 'kill' | 'boss' | 'pickup' | 'levelup' | 'damaged' | 'ult';

const MIN_GAP: Record<SoundName, number> = {
  hit: 28,
  crit: 40,
  kill: 45,
  boss: 220,
  pickup: 35,
  levelup: 300,
  damaged: 60,
  ult: 300,
};

const MAX_OSC = 8;
const MASTER_GAIN = 0.42;

let ctxA: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let activeOsc = 0;
let lastAt: Partial<Record<SoundName, number>> = {};

type AudioCtor = new () => AudioContext;

function pickCtor(): AudioCtor | null {
  const g = globalThis as unknown as {
    AudioContext?: AudioCtor;
    webkitAudioContext?: AudioCtor;
  };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

export function ensureAudio(): void {
  if (ctxA) {
    if (ctxA.state === 'suspended') void ctxA.resume();
    return;
  }
  const Ctor = pickCtor();
  if (!Ctor) return;
  try {
    ctxA = new Ctor();
    master = ctxA.createGain();
    master.gain.value = muted ? 0 : MASTER_GAIN;
    master.connect(ctxA.destination);
  } catch {
    ctxA = null;
    master = null;
  }
}

export function setMuted(m: boolean): void {
  muted = m;
  if (master && ctxA) master.gain.value = m ? 0 : MASTER_GAIN;
}

export function isMuted(): boolean {
  return muted;
}

export function toggleMuted(): boolean {
  setMuted(!muted);
  return muted;
}

export function play(name: SoundName): void {
  if (muted) return;
  ensureAudio();
  if (!ctxA || !master) return;

  const now = Date.now();
  const prev = lastAt[name] ?? 0;
  if (now - prev < MIN_GAP[name]) return;
  lastAt[name] = now;

  if (activeOsc >= MAX_OSC) return;

  const t0 = ctxA.currentTime;
  switch (name) {
    case 'hit':
      tone(660, 880, t0, 0.05, 'triangle', 0.10);
      break;
    case 'crit':
      tone(880, 1760, t0, 0.09, 'sawtooth', 0.14);
      tone(1320, 1320, t0 + 0.01, 0.06, 'sine', 0.06);
      break;
    case 'kill':
      tone(240, 80, t0, 0.18, 'sine', 0.11);
      break;
    case 'boss':
      tone(120, 55, t0, 0.45, 'sawtooth', 0.15);
      tone(60, 40, t0, 0.55, 'sine', 0.09);
      break;
    case 'pickup':
      tone(880, 1320, t0, 0.06, 'sine', 0.05);
      break;
    case 'levelup':
      tone(440, 880, t0, 0.10, 'triangle', 0.11);
      tone(660, 1320, t0 + 0.08, 0.20, 'triangle', 0.09);
      break;
    case 'damaged':
      tone(220, 110, t0, 0.14, 'square', 0.10);
      break;
    case 'ult':
      tone(330, 660, t0, 0.18, 'sawtooth', 0.12);
      tone(660, 990, t0 + 0.08, 0.22, 'triangle', 0.08);
      break;
  }
}

function tone(
  f0: number,
  f1: number,
  when: number,
  dur: number,
  type: OscillatorType,
  gain: number
): void {
  if (!ctxA || !master) return;
  activeOsc += 1;
  const osc = ctxA.createOscillator();
  const g = ctxA.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, f0), when);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), when + dur);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(gain, when + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(when);
  osc.stop(when + dur + 0.02);
  osc.onended = () => {
    activeOsc = Math.max(0, activeOsc - 1);
  };
}

export function resetAudio(): void {
  lastAt = {};
  activeOsc = 0;
}
