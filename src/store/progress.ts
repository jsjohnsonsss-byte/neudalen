import { getRepo } from './index';
import { uuid } from './code';
import type { RunResult } from '../sim/run';

export interface CommitResult {
  carried: boolean;
  bits: number;
  total: number;
}

export function commitRun(r: RunResult, meta: { mode: string; seed: number }): CommitResult {
  const repo = getRepo();
  const carried = r.status === 'won';
  const bits = carried ? r.bits : 0;

  repo.addRun({
    id: uuid(),
    mode: meta.mode,
    seed: meta.seed,
    score: r.score,
    bits,
    kills: r.kills,
    level: r.level,
    seconds: r.seconds,
    status: carried ? 'won' : 'dead',
    mutator: r.mutator,
    heroId: r.heroId,
    at: Date.now(),
  });

  if (carried && bits > 0) repo.credit('bits', bits, 'run');
  if (carried) repo.credit('impulse', Math.max(10, Math.round(r.score / 40)), 'run');

  return { carried, bits, total: repo.wallet().bits };
}
