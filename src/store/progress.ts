import { getRepo } from './index';
import { uuid } from './code';
import type { RunResult } from '../sim/run';
import type { LocalRepo } from './localRepo';

export interface CommitResult {
  carried: boolean;
  bits: number;
  total: number;
  advanced: boolean;
  ticketReady: boolean;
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
    bossId: r.bossId,
    at: Date.now(),
  });

  const local = repo as unknown as LocalRepo;
  if (typeof local.creditFamilyKills === 'function') local.creditFamilyKills(r.familyKills);

  if (carried && bits > 0) repo.credit('bits', bits, 'run');
  if (carried) repo.credit('impulse', Math.max(10, Math.round(r.score / 40)), 'run');
  if (r.bossId) repo.bossKillDone(r.bossId);

  let advanced = false;
  if (carried && advance && r.campaignNodeId) {
    repo.campaignAdvance(advance.chapter, advance.node, r.campaignNodeId);
    advanced = true;
  }

  const ticketReady = carried ? repo.runTicketTick() : false;

  return { carried, bits, total: repo.wallet().bits, advanced, ticketReady };
}
