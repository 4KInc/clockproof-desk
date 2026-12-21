// Plain sentences for empty and partial states (src/core/states.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluate } from '../src/core/verdict.js';
import { STATE_TEXT, emptyStateOf, evidenceNotes, graphStateOf } from '../src/core/states.js';

const demo = JSON.parse(readFileSync(new URL('../demo/cases.json', import.meta.url)));
const file = (name) => readFileSync(new URL(`../demo/files/${name}`, import.meta.url));
const byKey = Object.fromEntries(demo.cases.map((c) => [c.key, c]));
const run = (c, over = {}) => evaluate({
  vin: c.vin, returnReading: { km: c.returnKm, date: c.returnDate }, allowanceKm: c.allowanceKm, rate: c.rate, currency: 'EUR',
  chains: c.files.filter((f) => f.endsWith('.cpx')).map((name) => ({ name, data: file(name) })),
  readingFiles: c.files.filter((f) => f.endsWith('.csv')).map((name) => ({ name, text: file(name).toString() })),
  enrolled: demo.enrolled, ...over,
});
const attached = (c) => ({ attachments: c.files.map((name) => ({ name })) });

test('a work item with no return details says what to enter; one with details says what to attach', () => {
  assert.equal(emptyStateOf({ vin: null, returnKm: null }), STATE_TEXT.noDetails);
  assert.equal(emptyStateOf(null), STATE_TEXT.noDetails);
  assert.equal(emptyStateOf({ vin: 'SAMPLECP000000001', returnKm: null }), STATE_TEXT.noEvidence);
  assert.equal(emptyStateOf({ vin: null, returnKm: 38950 }), STATE_TEXT.noEvidence);
});

test('a checked return with no evidence attached says to attach some', () => {
  const r = run(byKey.settled, { chains: [], readingFiles: [] });
  assert.deepEqual(evidenceNotes(r, { attachments: [] }), [STATE_TEXT.noEvidence]);
});

test('a return with no return reading says where to enter it', () => {
  const c = byKey.consistent;
  const r = run(c, { returnReading: null });
  assert.ok(evidenceNotes(r, attached(c)).includes(STATE_TEXT.noReturnReading));
});

test('an unknown key points the admin at the Vehicles tab', () => {
  const c = byKey.settled;
  const r = run(c, { enrolled: {} });
  assert.equal(r.verdict, 'CHAIN VOID');
  assert.deepEqual(evidenceNotes(r, attached(c)), [STATE_TEXT.unknownKey]);
  assert.match(STATE_TEXT.unknownKey, /Vehicles/);
});

test('every demo case with its evidence has no missing-evidence note', () => {
  for (const c of demo.cases) assert.deepEqual(evidenceNotes(run(c), attached(c)), [], c.key);
  assert.deepEqual(evidenceNotes({ skipped: true }, {}), []);
});

test('Teamwork Graph: empty says it may still be syncing; a failure says the verdict does not depend on it', () => {
  assert.equal(graphStateOf({ linked: [], reporterReturns: [] }), STATE_TEXT.graphEmpty);
  assert.match(STATE_TEXT.graphEmpty, /few minutes/);
  assert.equal(graphStateOf({ error: 'x' }), STATE_TEXT.graphDown);
  assert.equal(graphStateOf(null), STATE_TEXT.graphDown);
  assert.equal(graphStateOf({ linked: [], reporterReturns: [{ key: 'RET-2' }] }), null);
});

test('docs/readings-template.csv parses with no errors', async () => {
  const { parseReadings } = await import('../src/core/readings.js');
  const { readings, errors } = parseReadings(readFileSync(new URL('../docs/readings-template.csv', import.meta.url), 'utf8'), 'readings-template.csv');
  assert.deepEqual(errors, []);
  assert.equal(readings.length, 3);
});
