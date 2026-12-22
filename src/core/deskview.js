// The returns page's filters and its "needs you" list. Pure: no I/O.
// Rows are the returns overview's rows (src/overview.js).

// A return needs someone when its car is on hold and no one has resolved it, or when its
// signed history is void and the ticket is still open: both stop the car being released or billed.
export function needsYou(r) {
  if (r.holdStage === 'held') return true;
  return r.verdict === 'CHAIN VOID' && !r.done;
}

// Why it needs someone, in one line.
export function needReason(r) {
  if (r.holdStage === 'held') {
    if (r.amount) return `On hold: at least ${r.amount} under-billed (${r.underBilledKm.toLocaleString('en-GB')} km over the allowance). Resolve the hold to release it.`;
    if (r.hiddenKm) return `On hold: ${r.hiddenKm.toLocaleString('en-GB')} km hidden, within the allowance. Resolve the hold to release it.`;
    return 'On hold. Resolve the hold to release it.';
  }
  return 'The signed history fails its check, so its readings count for nothing. Ask for the original file before billing.';
}

// Most money first, then the most hidden distance, then held before void, then by key.
export function needsList(rows) {
  return rows.filter(needsYou).sort((a, b) => (b.amountUnits - a.amountUnits) || (b.hiddenKm - a.hiddenKm)
    || ((b.holdStage === 'held') - (a.holdStage === 'held')) || a.key.localeCompare(b.key, 'en', { numeric: true }));
}

export const VIEWS = [
  ['all', 'All', () => true],
  ['needs', 'Needs you', needsYou],
  ['hold', 'On hold', (r) => r.holdStage === 'held'],
  ['money', 'Under-billed', (r) => r.amountUnits > 0],
  ['look', 'Needs a look', (r) => ['CHAIN VOID', 'INSUFFICIENT EVIDENCE', 'CONSISTENT, NOT PROVEN'].includes(r.verdict)],
  ['settled', 'Settled', (r) => r.verdict === 'SETTLED'],
];

// Rows for one view, verdict and search text (ticket key, vehicle or summary, any case).
export function filterRows(rows, { view = 'all', verdict = null, text = '' } = {}) {
  const test = (VIEWS.find(([k]) => k === view) || VIEWS[0])[2];
  const q = String(text || '').trim().toLowerCase();
  return rows.filter((r) => test(r)
    && (!verdict || r.verdict === verdict)
    && (!q || [r.key, r.vin, r.summary].some((s) => String(s || '').toLowerCase().includes(q))));
}

export function viewCounts(rows) {
  return Object.fromEntries(VIEWS.map(([k, , test]) => [k, rows.filter(test).length]));
}
