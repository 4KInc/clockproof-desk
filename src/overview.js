// The returns overview: every checked return the user can see, with its verdict and money.
// Shared by the Apps page and the read-only list-returns action (Rovo agent and MCP).
import { listResults } from './store.js';
import { visibleReturns } from './jira.js';
import { VERDICTS } from './core/verdict.js';
import { formatMoney } from './core/cash.js';

const HOLD = new Set([VERDICTS.ROLLBACK, VERDICTS.BLOCKER]);
const ORDER = [VERDICTS.ROLLBACK, VERDICTS.BLOCKER, VERDICTS.VOID, VERDICTS.INSUFFICIENT, VERDICTS.CONSISTENT, VERDICTS.SETTLED];

export async function returnsOverview() {
  const results = (await listResults()).filter((r) => r.verdict);
  const visible = await visibleReturns(results.map((r) => r.issueId));
  const rows = results
    .filter((r) => visible[r.issueId] && r.verdict)
    .map((r) => ({
      issueId: r.issueId,
      key: visible[r.issueId].key,
      summary: visible[r.issueId].summary,
      status: visible[r.issueId].status,
      vin: r.vin || null,
      verdict: r.verdict,
      hold: HOLD.has(r.verdict),
      underBilledKm: r.cash?.underKm > 0 ? r.cash.underKm : 0,
      amountUnits: r.cash?.underKm > 0 ? r.cash.amountUnits : 0,
      amount: r.cash?.underKm > 0 ? r.cash.amount : null,
      hiddenKm: r.cash?.hiddenKm || 0,
      currency: r.currency || 'EUR',
      cashLine: r.cash?.line || null,
      checkedAt: r.checkedAt,
    }))
    .sort((a, b) => (b.hold - a.hold) || (b.amountUnits - a.amountUnits)
      || (ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict)) || a.key.localeCompare(b.key, 'en', { numeric: true }));

  const totals = {};
  for (const r of rows) {
    if (!r.amountUnits) continue;
    totals[r.currency] = (totals[r.currency] || 0) + r.amountUnits;
  }
  const counts = Object.fromEntries(ORDER.map((v) => [v, rows.filter((r) => r.verdict === v).length]));
  return {
    rows,
    checked: rows.length,
    onHold: rows.filter((r) => r.hold).length,
    hiddenKm: rows.reduce((s, r) => s + (r.hold ? r.hiddenKm : 0), 0),
    underBilled: Object.entries(totals).map(([currency, units]) => ({ currency, units, amount: formatMoney(units, currency) })),
    counts,
  };
}
