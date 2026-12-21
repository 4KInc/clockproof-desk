// The release hold: set, resolved, restored, and what the release validator answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluate } from '../src/core/verdict.js';
import {
  nextHoldState, holdStateOf, isBlocked, validatorResult, labelFix, checkResolution, resolveHold,
  resolutionComment, holdStage, outcomeOf, RESOLVE_REASONS,
} from '../src/core/hold.js';

const demo = JSON.parse(readFileSync(new URL('../demo/cases.json', import.meta.url)));
const file = (name) => readFileSync(new URL(`../demo/files/${name}`, import.meta.url));
const byKey = Object.fromEntries(demo.cases.map((c) => [c.key, c]));
const run = (c, over = {}) => evaluate({
  vin: c.vin, returnReading: { km: c.returnKm, date: c.returnDate }, allowanceKm: c.allowanceKm, rate: c.rate, currency: 'EUR',
  chains: c.files.filter((f) => f.endsWith('.cpx')).map((name) => ({ name, data: file(name) })),
  readingFiles: c.files.filter((f) => f.endsWith('.csv')).map((name) => ({ name, text: file(name).toString() })),
  enrolled: demo.enrolled, ...over,
});

const T0 = '2026-12-21T09:00:00.000Z';
const T1 = '2026-12-21T10:00:00.000Z';
const rollback = run(byKey.rollback);
const blocker = run(byKey.blocker);

test('a rollback or blocker verdict sets a hold that blocks the release', () => {
  for (const r of [rollback, blocker]) {
    const s = nextHoldState(null, r, { fingerprint: 'f1', now: T0 });
    assert.equal(s.hold, true);
    assert.equal(s.resolved, null);
    assert.equal(s.heldAt, T0);
    assert.ok(isBlocked(s));
    assert.equal(validatorResult(s).result, false);
    assert.match(validatorResult(s).errorMessage, /Removing the clockproof-hold label does not release it/);
  }
});

test('the other verdicts set no hold', () => {
  for (const k of ['settled', 'tampered', 'fork', 'consistent']) {
    const r = run(byKey[k]);
    const s = nextHoldState(null, r, { fingerprint: 'f1', now: T0 });
    assert.equal(s.hold, false, k);
    assert.equal(isBlocked(s), false);
    assert.deepEqual(validatorResult(s), { result: true });
  }
  assert.deepEqual(validatorResult(null), { result: true }); // never checked: nothing to block
});

test('resolving records the reason and time, keeps the verdict, and lets the release through', () => {
  const held = nextHoldState(null, rollback, { fingerprint: 'f1', now: T0 });
  const done = resolveHold(held, { reason: RESOLVE_REASONS[1], note: '', at: T1, commentId: '10042' });
  assert.deepEqual(done.resolved, { at: T1, reason: 'Rollback confirmed, billed', note: null, commentId: '10042' });
  assert.equal(done.verdict, 'ROLLBACK SUSPECTED');
  assert.equal(done.hold, true);
  assert.equal(isBlocked(done), false);
  assert.deepEqual(validatorResult(done), { result: true });
  assert.equal(JSON.stringify(done).includes('accountId'), false);
});

test('a resolution needs a listed reason, and a note for Other', () => {
  const held = nextHoldState(null, rollback, { fingerprint: 'f1', now: T0 });
  assert.match(checkResolution(held, { reason: 'Because' }).error, /Pick a reason/);
  assert.match(checkResolution(held, { reason: 'Other', note: '  ' }).error, /Say why/);
  assert.match(checkResolution(held, { reason: 'Other', note: 'x'.repeat(501) }).error, /under 500/);
  assert.deepEqual(checkResolution(held, { reason: 'Other', note: ' Customer showed the service invoice ' }), { reason: 'Other', note: 'Customer showed the service invoice' });
  const free = nextHoldState(null, run(byKey.settled), { fingerprint: 'f1', now: T0 });
  assert.match(checkResolution(free, { reason: RESOLVE_REASONS[0] }).error, /not on hold/);
  const done = resolveHold(held, { reason: RESOLVE_REASONS[0], at: T1 });
  assert.match(checkResolution(done, { reason: RESOLVE_REASONS[0] }).error, /already resolved/);
  assert.throws(() => resolveHold(done, { reason: RESOLVE_REASONS[0], at: T1 }), /already resolved/);
});

test('the internal comment names the person and repeats the unchanged verdict and amount', () => {
  assert.equal(resolutionComment('Dana Reyes', { reason: 'Rollback confirmed, billed', note: null }, rollback),
    'Hold resolved by Dana Reyes: Rollback confirmed, billed. Verdict unchanged: ROLLBACK SUSPECTED, at least €381.60.');
  assert.equal(resolutionComment('Dana Reyes', { reason: 'Other', note: 'Odometer replaced under warranty' }, blocker),
    'Hold resolved by Dana Reyes: Odometer replaced under warranty. Verdict unchanged: BLOCKER SUSPECTED, at least €505.44.');
});

test('the label is put back while the car is held, and taken off once resolved', () => {
  const held = nextHoldState(null, rollback, { fingerprint: 'f1', now: T0 });
  assert.equal(labelFix(held, []), 'add'); // someone removed it by hand
  assert.equal(labelFix(held, ['clockproof-hold', 'vip']), null);
  const done = resolveHold(held, { reason: RESOLVE_REASONS[0], at: T1 });
  assert.equal(labelFix(done, ['clockproof-hold']), 'remove');
  assert.equal(labelFix(done, []), null);
  assert.equal(labelFix(null, ['clockproof-hold']), 'remove');
});

test('the same outcome keeps a resolution; new evidence with a new outcome sets a fresh hold', () => {
  const held = nextHoldState(null, rollback, { fingerprint: 'f1', now: T0 });
  const done = resolveHold(held, { reason: RESOLVE_REASONS[0], at: T1 });
  // Re-verify, or an unrelated change to the registry: same outcome, still resolved.
  const again = nextHoldState(done, rollback, { fingerprint: 'f2', now: T1 });
  assert.deepEqual(again.resolved, done.resolved);
  assert.equal(again.heldAt, T0);
  // A lower return reading: a different amount, so a fresh hold.
  const c = byKey.rollback;
  const lower = run(c, { returnReading: { km: c.returnKm - 1000, date: c.returnDate } });
  assert.notEqual(outcomeOf(lower), outcomeOf(rollback));
  const fresh = nextHoldState(done, lower, { fingerprint: 'f3', now: '2026-12-22T08:00:00.000Z' });
  assert.equal(fresh.resolved, null);
  assert.equal(fresh.heldAt, '2026-12-22T08:00:00.000Z');
  assert.ok(isBlocked(fresh));
  // Evidence that clears the rollback ends the hold.
  const cleared = nextHoldState(done, run(c, { returnReading: { km: 47000, date: c.returnDate } }), { fingerprint: 'f4', now: T1 });
  assert.equal(cleared.hold, false);
  assert.equal(cleared.resolved, null);
});

test('results stored before hold states were kept read as held and unresolved', () => {
  assert.ok(isBlocked(holdStateOf({ verdict: 'ROLLBACK SUSPECTED', checkedAt: T0 })));
  assert.equal(isBlocked(holdStateOf({ verdict: 'SETTLED' })), false);
  assert.equal(holdStateOf({ skipped: true }), null);
  const s = nextHoldState(null, rollback, { fingerprint: 'f1', now: T0 });
  assert.equal(holdStateOf({ verdict: rollback.verdict, hold: s }), s);
  // Resolving such a hold, then pressing Re-verify, keeps the resolution.
  const legacy = holdStateOf({ ...rollback, fingerprint: 'f1', checkedAt: T0 });
  const done = resolveHold(legacy, { reason: RESOLVE_REASONS[0], at: T1 });
  assert.deepEqual(nextHoldState(done, rollback, { fingerprint: 'f1', now: T1 }).resolved, done.resolved);
});

test('held, resolved and released are told apart', () => {
  const held = nextHoldState(null, rollback, { fingerprint: 'f1', now: T0 });
  const done = resolveHold(held, { reason: RESOLVE_REASONS[0], at: T1 });
  assert.equal(holdStage(held, 'indeterminate'), 'held');
  assert.equal(holdStage(held, 'done'), 'held'); // released without the validator on the workflow
  assert.equal(holdStage(done, 'new'), 'resolved');
  assert.equal(holdStage(done, 'done'), 'released');
  assert.equal(holdStage(nextHoldState(null, run(byKey.settled), { fingerprint: 'f', now: T0 }), 'done'), null);
});
