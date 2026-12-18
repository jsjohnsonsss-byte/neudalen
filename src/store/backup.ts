import { fingerprint, fromB64, RepoError, toB64 } from './code';
import { exportProv, importProv, countProv } from '../sim/provenance';
import type { Repo } from './repo';

const HEAD = 'NEUDALEN-BACKUP|v2';

interface Payload {
  save: string;
  prov: unknown;
  meta: { exportedAt: number; provEvents: number };
}

export interface BackupInfo {
  exportedAt: number;
  provEvents: number;
  bytes: number;
}

export function exportBackup(repo: Repo): string {
  const payload: Payload = {
    save: repo.exportFile(),
    prov: exportProv(),
    meta: { exportedAt: Date.now(), provEvents: countProv() },
  };

  const body = toB64(JSON.stringify(payload));
  const code = fingerprint(body);
  return `${HEAD}|${code}\n${body}`;
}

export function importBackup(text: string, repo: Repo): BackupInfo {
  const raw = text.trim();
  const nl = raw.indexOf('\n');
  if (nl < 0) throw new RepoError('E_FORMAT', 'копия повреждена');

  const head = raw.slice(0, nl).trim();
  const body = raw.slice(nl + 1).trim();
  if (!head.startsWith('NEUDALEN-BACKUP')) throw new RepoError('E_FORMAT', 'чужая копия');

  const parts = head.split('|');
  const code = parts[2] ?? '';
  if (code !== fingerprint(body)) throw new RepoError('E_CODE', 'код копии не совпадает');

  let payload: Payload;
  try {
    payload = JSON.parse(fromB64(body)) as Payload;
  } catch {
    throw new RepoError('E_FORMAT', 'копия не читается');
  }

  if (typeof payload.save !== 'string') throw new RepoError('E_FORMAT', 'в копии нет описи');

  repo.importFile(payload.save);
  const provEvents = importProv(payload.prov);

  return {
    exportedAt: payload.meta?.exportedAt ?? Date.now(),
    provEvents,
    bytes: body.length,
  };
}

export function describeBackup(text: string): BackupInfo | null {
  const raw = text.trim();
  const nl = raw.indexOf('\n');
  if (nl < 0) return null;
  const head = raw.slice(0, nl).trim();
  const body = raw.slice(nl + 1).trim();
  if (!head.startsWith('NEUDALEN-BACKUP')) return null;

  const parts = head.split('|');
  if ((parts[2] ?? '') !== fingerprint(body)) return null;

  try {
    const payload = JSON.parse(fromB64(body)) as Payload;
    return {
      exportedAt: payload.meta?.exportedAt ?? 0,
      provEvents: payload.meta?.provEvents ?? 0,
      bytes: body.length,
    };
  } catch {
    return null;
  }
}
