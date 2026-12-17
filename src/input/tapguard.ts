export interface TapCfg {
  maxMove: number;
  maxMs: number;
  edge: number;
  ghostMs: number;
  minTarget: number;
}

export const DEFAULT_TAP_CFG: TapCfg = {
  maxMove: 12,
  maxMs: 260,
  edge: 24,
  ghostMs: 150,
  minTarget: 48,
};

export type TapResult = 'tap' | 'drag' | 'ghost' | 'edge' | 'multitouch';

export interface TapSample {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  dtMs: number;
  pointerId: number;
  activePointer: number | null;
  sinceSceneMs: number;
  screenW: number;
  screenH: number;
}

export interface TapVerdict {
  result: TapResult;
  consumed: boolean;
}

export function resolveTap(s: TapSample, cfg: TapCfg = DEFAULT_TAP_CFG): TapVerdict {
  if (s.sinceSceneMs < cfg.ghostMs) return { result: 'ghost', consumed: false };
  if (s.activePointer !== null && s.activePointer !== s.pointerId) {
    return { result: 'multitouch', consumed: false };
  }
  if (
    s.startX < cfg.edge || s.startY < cfg.edge ||
    s.startX > s.screenW - cfg.edge || s.startY > s.screenH - cfg.edge
  ) {
    return { result: 'edge', consumed: false };
  }
  const move = Math.hypot(s.endX - s.startX, s.endY - s.startY);
  if (move > cfg.maxMove) return { result: 'drag', consumed: true };
  if (s.dtMs > cfg.maxMs) return { result: 'drag', consumed: true };
  return { result: 'tap', consumed: true };
}
