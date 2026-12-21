// The read-only list-returns answer (Rovo agent and MCP), shaped from the returns overview.
// Pure: no I/O. "On hold" means held and not yet resolved; resolved holds are listed apart,
// only when asked for, with their reason and time.
import { meaningOf } from './meaning.js';

const MAX = 50;

function row(r) {
  return {
    workItem: r.key,
    vehicle: r.vin,
    verdict: r.verdict,
    meaning: meaningOf(r.verdict, r.clerical),
    onHold: Boolean(r.hold),
    cash: r.cashLine || null,
    underBilled: r.amount || null,
    underBilledKm: r.underBilledKm || null,
    status: r.status || null,
    checkedAt: r.checkedAt || null,
  };
}

function resolvedRow(r) {
  return {
    workItem: r.key,
    vehicle: r.vin,
    verdict: r.verdict,
    resolvedAt: r.resolved?.at || null,
    reason: r.resolved?.reason || null,
    note: r.resolved?.note || null,
    resolvedBy: r.resolvedBy || null,
    released: r.holdStage === 'released',
    status: r.status || null,
  };
}

const truthy = (v, dflt) => (v === undefined || v === null || v === '' ? dflt : String(v) !== 'false');

export function listReturnsAnswer(o, payload = {}) {
  const onlyOnHold = truthy(payload.onlyOnHold, true);
  const includeResolved = truthy(payload.includeResolved, false);
  const held = o.rows.filter((r) => r.hold);
  const resolved = o.rows.filter((r) => r.resolved);
  const rows = onlyOnHold ? held : o.rows;
  const out = {
    returnsChecked: o.checked,
    onHold: held.length,
    holdsResolved: resolved.length,
    underBilledTotal: o.underBilled.map((t) => t.amount),
    returns: rows.slice(0, MAX).map(row),
  };
  if (rows.length > MAX) out.more = rows.length - MAX;
  if (includeResolved) out.resolvedHolds = resolved.slice(0, MAX).map(resolvedRow);
  out.note = 'Deterministic results from Clockproof Desk for work items the caller can see. "onHold" counts holds no one has resolved yet; '
    + (includeResolved ? 'resolvedHolds lists holds a person resolved with a reason (the verdict is unchanged). ' : 'holdsResolved counts holds a person already resolved; ask with includeResolved true to list them. ')
    + 'Call verify-evidence on a work item for its findings.';
  return out;
}
