import { LocalRepo } from './localRepo';
import type { Repo } from './repo';

let current: Repo | null = null;

export function getRepo(): Repo {
  if (!current) current = new LocalRepo();
  return current;
}

export function setRepo(r: Repo | null): void {
  current = r;
}

export function getWalletBits(): number {
  return getRepo().wallet().bits;
}
