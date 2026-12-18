import type { LightParams, LightingSet } from './types';

export function validateLighting(
  set: LightingSet,
  range: (k: keyof LightParams) => [number, number],
  label: (k: keyof LightParams) => string
): string[] {
  const errs: string[] = [];

  for (const key of ['profile', 'battle'] as const) {
    const p = set[key];
    for (const k of Object.keys(p) as (keyof LightParams)[]) {
      const v = p[k];
      const [lo, hi] = range(k);
      if (!Number.isFinite(v)) {
        errs.push(`свет ${key}: «${label(k)}» не число`);
        continue;
      }
      if (v < lo || v > hi) {
        errs.push(`свет ${key}: «${label(k)}» = ${v}, допустимо ${lo}…${hi}`);
      }
    }
  }

  if (set.profile.figureMin > set.profile.figureMax) {
    errs.push('свет профиля: минимум масштаба больше максимума');
  }
  if (set.profile.topWidth > set.profile.bottomWidth) {
    errs.push('свет профиля: луч сверху шире, чем у пола');
  }

  return errs;
}
