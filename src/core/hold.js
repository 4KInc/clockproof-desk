// The release hold. Pure logic: what the hold is after a check, whether it blocks a release,
// how a person resolves it, and whether the visible label needs putting back. No I/O.
//
// A hold is set by a ROLLBACK or BLOCKER verdict. A person can resolve it with a reason; the
// verdict never changes. The hold state, not the label, decides whether a release is refused:
// the label is only a visible marker, put back if someone removes it while the car is held.
import { createHash } from 'node:crypto';

export const HOLD_VERDICTS = new Set(['ROLLBACK SUSPECTED', 'BLOCKER SUSPECTED']);

export const RESOLVE_REASONS = [
  'Reading corrected after inspection',
  'Rollback confirmed, billed',
  'Evidence was wrong or belongs to another car',
  'Other',
];

export const NOTE_MAX = 500;

// What the check concluded, as a short digest: the verdict, the amount and the findings. A
// resolved hold stays resolved while this is unchanged (a Re-verify, or a change elsewhere in
// the vehicle registry); new evidence that changes the outcome sets a fresh hold.
export function outcomeOf(result) {
  const h = createHash('sha256');
  h.update(JSON.stringify({
    v: result.verdict,
    a: result.cash?.amountUnits ?? null,
    c: Boolean(result.cash?.clerical),
    r: (result.reasons || []).map((x) => `${x.code}|${x.source || ''}|${x.seq ?? ''}|${x.detail}`).sort(),
  }));
  return h.digest('hex').slice(0, 16);
}

// The hold after a check. prev is the hold state stored with the last result (or null).
export function nextHoldState(prev, result, { fingerprint, now }) {
  const outcome = outcomeOf(result);
  const base = { verdict: result.verdict, fingerprint, outcome };
  if (!HOLD_VERDICTS.has(result.verdict)) return { ...base, hold: false, heldAt: null, resolved: null };
  // A hold recorded without an outcome (by an earlier version) counts as the same while the verdict is.
  const same = prev?.hold && (prev.outcome === outcome || (!prev.outcome && prev.verdict === result.verdict));
  if (same) {
    // Same outcome: keep the hold as it was, resolved or not.
    return { ...base, hold: true, heldAt: prev.heldAt || now, resolved: prev.resolved || null };
  }
  return { ...base, hold: true, heldAt: now, resolved: null };
}

// Results stored before hold states were kept: a hold verdict means held, unresolved.
export function holdStateOf(stored) {
  if (!stored || stored.skipped || !stored.verdict) return null;
  if (stored.hold && typeof stored.hold === 'object') return stored.hold;
  return { verdict: stored.verdict, fingerprint: stored.fingerprint || null, outcome: outcomeOf(stored),
    hold: HOLD_VERDICTS.has(stored.verdict), heldAt: stored.checkedAt || null, resolved: null };
}

export const isBlocked = (state) => Boolean(state?.hold && !state.resolved);

// The release validator's answer.
export const BLOCKED_MESSAGE = 'Clockproof Desk has this vehicle on hold: the mileage evidence suggests a rollback or a blocker. '
  + 'Resolve the hold with a reason in the Mileage evidence panel before releasing the vehicle. Removing the clockproof-hold label does not release it.';

export function validatorResult(state) {
  return isBlocked(state) ? { result: false, errorMessage: BLOCKED_MESSAGE } : { result: true };
}

// Whether the clockproof-hold label must be added or removed to match the hold state.
export function labelFix(state, labels, label = 'clockproof-hold') {
  const want = isBlocked(state);
  const has = (labels || []).includes(label);
  if (want && !has) return 'add';
  if (!want && has) return 'remove';
  return null;
}

// Check a resolution request. Returns { error } or { reason, note }.
export function checkResolution(state, { reason, note }) {
  if (!state?.hold) return { error: 'This vehicle is not on hold.' };
  if (state.resolved) return { error: 'This hold is already resolved.' };
  const r = String(reason || '');
  if (!RESOLVE_REASONS.includes(r)) return { error: 'Pick a reason for resolving the hold.' };
  const n = String(note || '').trim();
  if (r === 'Other' && !n) return { error: 'Say why the hold is resolved.' };
  if (n.length > NOTE_MAX) return { error: `Keep the note under ${NOTE_MAX} characters.` };
  return { reason: r, note: n || null };
}

// The resolved hold. commentId points at the internal comment that names the person, so the
// app stores no name or account ID: Jira already holds who wrote the comment.
export function resolveHold(state, { reason, note, at, commentId = null }) {
  const ok = checkResolution(state, { reason, note });
  if (ok.error) throw new Error(ok.error);
  return { ...state, resolved: { at, reason: ok.reason, note: ok.note, commentId } };
}

// "Verdict unchanged: ROLLBACK SUSPECTED, at least €381.60."
export function verdictLine(result) {
  const amount = result.cash?.underKm > 0 && result.cash.amount ? `, at least ${result.cash.amount}` : '';
  const clerical = result.cash?.clerical ? ' (no amount until the reading is checked)' : '';
  return `Verdict unchanged: ${result.verdict}${amount}${clerical}.`;
}

export function resolutionComment(name, { reason, note }, result) {
  const why = reason === 'Other' ? note : `${reason}${note ? ` (${note})` : ''}`;
  return `Hold resolved by ${name}: ${why}. ${verdictLine(result)}`;
}

// Where a checked return stands on the hold: held, resolved (car not yet released) or released
// (resolved and the work item is done). Returns null for returns that were never held.
export function holdStage(state, statusCategory) {
  if (!state?.hold) return null;
  if (!state.resolved) return 'held';
  return statusCategory === 'done' ? 'released' : 'resolved';
}

// The hold as the agent and MCP tools report it: no names, the reason and time only.
export function holdFacts(state) {
  if (!state?.hold) return { onHold: false, everHeld: false, resolved: null };
  return {
    onHold: isBlocked(state),
    everHeld: true,
    heldAt: state.heldAt || null,
    resolved: state.resolved ? { at: state.resolved.at, reason: state.resolved.reason, note: state.resolved.note || null } : null,
    note: isBlocked(state)
      ? 'On hold: the release transition is refused until a person resolves the hold with a reason.'
      : 'Hold resolved by a person with the reason given; the verdict itself is unchanged.',
  };
}
