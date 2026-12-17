export type Severity = 'blocker' | 'warning' | 'info';

export interface Check {
  code: string;
  severity: Severity;
  message: string;
  where?: { file: string; path: string };
  fix?: string;
  impact?: string;
}

export interface DiffEntry {
  action: 'add' | 'modify' | 'remove';
  key: string;
  before?: unknown;
  after?: unknown;
}

export interface Report {
  ok: boolean;
  entity: string;
  version: { from: number; to: number };
  checks: Check[];
  diff: DiffEntry[];
  affected: { players: number };
  gates: Record<string, 'pass' | 'fail' | 'skip'>;
}

export function blocker(code: string, message: string, extra: Partial<Check> = {}): Check {
  return { code, severity: 'blocker', message, ...extra };
}

export function warning(code: string, message: string, extra: Partial<Check> = {}): Check {
  return { code, severity: 'warning', message, ...extra };
}

export function info(code: string, message: string, extra: Partial<Check> = {}): Check {
  return { code, severity: 'info', message, ...extra };
}

export function gatesOf(checks: Check[]): Record<string, 'pass' | 'fail' | 'skip'> {
  const groups: Record<string, 'pass' | 'fail' | 'skip'> = {};
  for (const c of checks) {
    const g = c.code.split('-').slice(0, 2).join('-');
    if (c.severity === 'blocker') groups[g] = 'fail';
    else if (c.severity === 'warning') groups[g] = groups[g] === 'fail' ? 'fail' : 'pass';
    else if (!groups[g]) groups[g] = 'pass';
  }
  return groups;
}

export function finalize(
  entity: string,
  from: number,
  checks: Check[],
  diff: DiffEntry[]
): Report {
  const ok = !checks.some((c) => c.severity === 'blocker');
  return {
    ok,
    entity,
    version: { from, to: from + 1 },
    checks,
    diff,
    affected: { players: 0 },
    gates: gatesOf(checks),
  };
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderReportHtml(r: Report): string {
  const blockers = r.checks.filter((c) => c.severity === 'blocker');
  const warnings = r.checks.filter((c) => c.severity === 'warning');
  const infos = r.checks.filter((c) => c.severity === 'info');

  const renderList = (list: Check[], cls: string): string => {
    if (list.length === 0) return '';
    return `<div class="admChecks ${cls}">${list
      .map(
        (c) =>
          `<div class="admCheck">
             <div class="admCode">${esc(c.code)}</div>
             <div class="admMsg">${esc(c.message)}</div>
             ${c.where ? `<div class="admWhere">${esc(c.where.file)} · ${esc(c.where.path)}</div>` : ''}
             ${c.fix ? `<div class="admFix">Как исправить: ${esc(c.fix)}</div>` : ''}
             ${c.impact ? `<div class="admImpact">${esc(c.impact)}</div>` : ''}
           </div>`
      )
      .join('')}</div>`;
  };

  return `
    <div class="admReportHead">
      <span class="admVerdict ${r.ok ? 'ok' : 'bad'}">${r.ok ? 'МОЖНО ПРИНЯТЬ' : 'ПРИНЯТЬ НЕЛЬЗЯ'}</span>
      <span class="admVer">версия ${r.version.from} → ${r.version.to}</span>
    </div>
    <div class="admGates">${Object.entries(r.gates)
      .map(([k, v]) => `<span class="admGate ${v}">${esc(k)} ${v === 'pass' ? 'ок' : 'нет'}</span>`)
      .join('')}</div>
    ${renderList(blockers, 'blocker')}
    ${renderList(warnings, 'warning')}
    ${renderList(infos, 'info')}
    ${
      r.diff.length
        ? `<div class="admDiff">${r.diff
            .map((d) => `<div class="admDiffRow ${d.action}">${esc(d.action)} · ${esc(d.key)}</div>`)
            .join('')}</div>`
        : ''
    }`;
}
