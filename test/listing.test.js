// The read-only list-returns answer (src/core/listing.js) and the wording shared with SKILL.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listReturnsAnswer } from '../src/core/listing.js';
import { MEANING, CLERICAL_MEANING } from '../src/core/meaning.js';

const overview = {
  checked: 4,
  underBilled: [{ currency: 'EUR', units: 8870400, amount: '€887.04' }],
  rows: [
    { key: 'RET-3', vin: 'V3', verdict: 'BLOCKER SUSPECTED', hold: true, holdStage: 'held', resolved: null, amount: '€505.44', underBilledKm: 4212, cashLine: 'At least €505.44 under-billed.', status: 'Open' },
    { key: 'RET-2', vin: 'V2', verdict: 'ROLLBACK SUSPECTED', hold: false, holdStage: 'released', resolved: { at: '2026-12-21T07:10:00Z', reason: 'Rollback confirmed, billed', note: 'Dev test' }, resolvedBy: 'A. Person', amount: '€381.60', status: 'Done' },
    { key: 'RET-7', vin: 'V7', verdict: 'ROLLBACK SUSPECTED', hold: false, holdStage: 'resolved', resolved: { at: '2026-12-21T08:00:00Z', reason: 'Reading corrected after inspection', note: null }, clerical: true, status: 'Open' },
    { key: 'RET-1', vin: 'V1', verdict: 'SETTLED', hold: false, holdStage: null, resolved: null, status: 'Open' },
  ],
};

test('by default only unresolved holds are listed, and resolved ones are counted apart', () => {
  const a = listReturnsAnswer(overview, {});
  assert.equal(a.onHold, 1);
  assert.equal(a.holdsResolved, 2);
  assert.deepEqual(a.returns.map((r) => r.workItem), ['RET-3']);
  assert.equal(a.resolvedHolds, undefined);
  assert.equal(a.returns[0].meaning, MEANING['BLOCKER SUSPECTED']);
  assert.match(a.note, /includeResolved/);
});

test('resolved holds are listed on request with reason, note, time and whether the car was released', () => {
  const a = listReturnsAnswer(overview, { includeResolved: true });
  assert.deepEqual(a.resolvedHolds.map((r) => [r.workItem, r.reason, r.released]), [
    ['RET-2', 'Rollback confirmed, billed', true],
    ['RET-7', 'Reading corrected after inspection', false],
  ]);
  assert.equal(a.resolvedHolds[0].resolvedAt, '2026-12-21T07:10:00Z');
  assert.equal(a.resolvedHolds[0].note, 'Dev test');
  assert.equal(a.returns.length, 1, 'resolved holds never appear in the on-hold list');
});

test('onlyOnHold false lists every checked return, each marked on hold or not', () => {
  for (const flag of [false, 'false']) {
    const a = listReturnsAnswer(overview, { onlyOnHold: flag });
    assert.equal(a.returns.length, 4);
    assert.deepEqual(a.returns.filter((r) => r.onHold).map((r) => r.workItem), ['RET-3']);
  }
  const slip = listReturnsAnswer(overview, { onlyOnHold: false }).returns.find((r) => r.workItem === 'RET-7');
  assert.equal(slip.meaning, CLERICAL_MEANING);
});

test('SKILL.md quotes every verdict meaning and the typing-slip line word for word', () => {
  const skill = readFileSync(new URL('../skills/clockproof-mileage/SKILL.md', import.meta.url), 'utf8');
  for (const [verdict, meaning] of Object.entries(MEANING)) {
    assert.ok(skill.includes(`| ${verdict} | ${meaning} |`), `${verdict} row`);
  }
  assert.ok(skill.includes(CLERICAL_MEANING));
  assert.match(skill, /Never call a resolved hold "on hold"/);
});

test('the agent prompt and the list-returns action describe resolved holds the same way', () => {
  const manifest = readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8');
  assert.match(manifest, /never list a resolved hold as\s+on hold/);
  assert.match(manifest, /includeResolved:/);
});
