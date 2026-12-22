import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsYou, needsList, filterRows, viewCounts, needReason } from '../src/core/deskview.js';

const row = (o) => ({ key: 'RET-1', vin: 'V1', summary: 'Return', verdict: 'SETTLED', holdStage: null, done: false, amountUnits: 0, amount: null, underBilledKm: 0, hiddenKm: 0, ...o });
const rows = [
  row({ key: 'RET-7', verdict: 'SETTLED' }),
  row({ key: 'RET-8', verdict: 'ROLLBACK SUSPECTED', holdStage: 'held', amountUnits: 38160, amount: '€381.60', underBilledKm: 3180, hiddenKm: 3180 }),
  row({ key: 'RET-9', verdict: 'BLOCKER SUSPECTED', holdStage: 'held', amountUnits: 50544, amount: '€505.44', underBilledKm: 4212, hiddenKm: 4212, vin: 'WVWZZZ1KZ' }),
  row({ key: 'RET-10', verdict: 'CHAIN VOID' }),
  row({ key: 'RET-11', verdict: 'CHAIN VOID', done: true }),
  row({ key: 'RET-12', verdict: 'CONSISTENT, NOT PROVEN', summary: 'Readings agree' }),
  row({ key: 'RET-2', verdict: 'ROLLBACK SUSPECTED', holdStage: 'released', amountUnits: 38160, amount: '€381.60' }),
];

test('needs you: unresolved holds and open void histories only', () => {
  assert.deepEqual(rows.filter(needsYou).map((r) => r.key), ['RET-8', 'RET-9', 'RET-10']);
});

test('needs list puts the most money first, void last', () => {
  assert.deepEqual(needsList(rows).map((r) => r.key), ['RET-9', 'RET-8', 'RET-10']);
});

test('views, verdict and search combine', () => {
  assert.deepEqual(filterRows(rows, { view: 'hold' }).map((r) => r.key), ['RET-8', 'RET-9']);
  assert.deepEqual(filterRows(rows, { view: 'money' }).map((r) => r.key), ['RET-8', 'RET-9', 'RET-2']);
  assert.deepEqual(filterRows(rows, { view: 'look' }).map((r) => r.key), ['RET-10', 'RET-11', 'RET-12']);
  assert.deepEqual(filterRows(rows, { verdict: 'CHAIN VOID' }).map((r) => r.key), ['RET-10', 'RET-11']);
  assert.deepEqual(filterRows(rows, { text: 'wvwz' }).map((r) => r.key), ['RET-9']);
  assert.deepEqual(filterRows(rows, { text: 'agree' }).map((r) => r.key), ['RET-12']);
  assert.deepEqual(filterRows(rows, { view: 'hold', text: 'ret-8' }).map((r) => r.key), ['RET-8']);
  assert.equal(filterRows(rows, { view: 'nope' }).length, rows.length);
});

test('counts per view', () => {
  assert.deepEqual(viewCounts(rows), { all: 7, needs: 3, hold: 2, money: 3, look: 3, settled: 1 });
});

test('reason says what to do', () => {
  assert.match(needReason(rows[1]), /€381\.60 under-billed \(3,180 km/);
  assert.match(needReason(rows[3]), /signed history fails/);
});
