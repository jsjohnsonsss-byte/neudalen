import { getRepo } from './index';
import { uuid } from './code';
import { earnSeason } from '../sim/seasonRuntime';
import { track } from '../sim/analytics';
import type { RunResult } from '../sim/run';

export interface CommitResult {
  carried: boolean;
  bits: number;
  total: number;
  advanced: boolean;
  seasonGain: number;
}

export interface AdvanceCtx {
  chapter: number;
  node: number;
}

export function commitRun(
  r: RunResult,
  meta: { mode: string; seed: number },
  advance?: AdvanceCtx
): CommitResult {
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
    nodeId: r.campaignNodeId,
    syn: r.syn ? [...r.syn] : [],
    at: Date.now(),
  });

  if (carried && bits > 0) repo.credit('bits', bits, 'run');
  const impulse = carried ? Math.max(10, Math.round(r.score / 40)) : 0;
  if (impulse > 0) repo.credit('impulse', impulse, 'run');

  let advanced = false;
  if (carried && advance && r.campaignNodeId) {
    repo.campaignAdvance(advance.chapter, advance.node, r.campaignNodeId);
    advanced = true;
  }

  const bossKill = carried && r.bossId ? 1 : 0;
  const seasonGain = earnSeason(1, bossKill);

  track('run_end', r.score, `${meta.mode}:${r.status}`);

  return { carried, bits, total: repo.wallet().bits, advanced, seasonGain };
}
