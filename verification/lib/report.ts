/**
 * Human-first report model shared by every verification command.
 *
 * A check is either observed on chain (`live`) or reconstructed from the
 * committed evidence file (`evidence`). Offline runs never claim to be live
 * verification.
 */
export type CheckStatus = 'pass' | 'fail' | 'skip' | 'unavailable';

export interface Check {
  readonly id: string;
  readonly label: string;
  readonly status: CheckStatus;
  readonly detail: string;
  readonly source: 'live' | 'evidence';
}

export interface CheckGroup {
  readonly title: string;
  readonly checks: readonly Check[];
}

export interface VerificationReport {
  readonly title: string;
  readonly subtitle: string;
  readonly mode: 'live' | 'offline';
  readonly groups: readonly CheckGroup[];
}

export function check(
  source: 'live' | 'evidence',
  id: string,
  label: string,
  status: CheckStatus,
  detail: string,
): Check {
  return { id, label, status, detail, source };
}

export function pass(source: Check['source'], id: string, label: string, detail: string): Check {
  return check(source, id, label, 'pass', detail);
}

export function fail(source: Check['source'], id: string, label: string, detail: string): Check {
  return check(source, id, label, 'fail', detail);
}

export function unavailable(source: Check['source'], id: string, label: string, detail: string): Check {
  return check(source, id, label, 'unavailable', detail);
}

export function skip(source: Check['source'], id: string, label: string, detail: string): Check {
  return check(source, id, label, 'skip', detail);
}

const STATUS_LABELS: Record<CheckStatus, string> = {
  pass: 'PASS',
  fail: 'FAIL',
  skip: 'SKIP',
  unavailable: 'N/A ',
};

export function hasFailure(report: VerificationReport): boolean {
  return report.groups.some((group) => group.checks.some((entry) => entry.status === 'fail'));
}

export function countByStatus(report: VerificationReport): Record<CheckStatus, number> {
  const counts: Record<CheckStatus, number> = { pass: 0, fail: 0, skip: 0, unavailable: 0 };
  for (const group of report.groups) {
    for (const entry of group.checks) {
      counts[entry.status] += 1;
    }
  }
  return counts;
}

export function formatReport(report: VerificationReport): string {
  const lines: string[] = [];
  lines.push(report.title);
  lines.push('');
  lines.push(
    report.mode === 'live'
      ? 'Source: live onchain reads on Arc Testnet'
      : 'Source: committed evidence file (offline fixture verification, not a live read)',
  );
  for (const group of report.groups) {
    if (group.checks.length === 0) continue;
    lines.push('');
    lines.push(group.title);
    for (const entry of group.checks) {
      lines.push(`  ${STATUS_LABELS[entry.status]}  ${entry.label}`);
      if (entry.detail) lines.push(`        ${entry.detail}`);
    }
  }
  const counts = countByStatus(report);
  lines.push('');
  lines.push(
    `${counts.pass} passed, ${counts.fail} failed, ${counts.skip} skipped, ${counts.unavailable} unavailable`,
  );
  return lines.join('\n');
}

export function formatJson(report: VerificationReport): string {
  return JSON.stringify(
    {
      title: report.title,
      mode: report.mode,
      generatedAt: new Date().toISOString(),
      ok: !hasFailure(report),
      counts: countByStatus(report),
      groups: report.groups,
    },
    null,
    2,
  );
}
