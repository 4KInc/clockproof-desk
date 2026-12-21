// Headline verdicts. The six demo returns carry hand-set expectations (tools/make-demo.py);
// the other cases cover paths the demo does not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluate, VERDICTS } from '../src/core/verdict.js';

const demo = JSON.parse(readFileSync(new URL('../demo/cases.json', import.meta.url)));
const file = (name) => readFileSync(new URL(`../demo/files/${name}`, import.meta.url));

function inputFor(c, overrides = {}) {
  return {
    vin: c.vin,
    returnReading: { km: c.returnKm, date: c.returnDate },
    allowanceKm: c.allowanceKm,
    rate: c.rate,
    currency: 'EUR',
    chains: c.files.filter((f) => f.endsWith('.cpx')).map((name) => ({ name, data: file(name) })),
    readingFiles: c.files.filter((f) => f.endsWith('.csv')).map((name) => ({ name, text: file(name).toString() })),
    enrolled: demo.enrolled,
    ...overrides,
  };
}

for (const c of demo.cases) {
  test(`demo ${c.key}: ${c.expect.verdict}`, () => {
    const r = evaluate(inputFor(c));
    assert.equal(r.verdict, c.expect.verdict);
    const codes = r.reasons.map((x) => x.code);
    for (const code of c.expect.codes) assert.ok(codes.includes(code), `missing ${code} in ${codes}`);
    assert.equal(r.cash?.amount ?? null, c.expect.cash);
    if (c.expect.underKm) assert.equal(r.cash.underKm, c.expect.underKm);
    if (c.expect.badIndex !== undefined) assert.equal(r.reasons.find((x) => x.code === 'TAMPERED').seq, c.expect.badIndex);
    if (c.expect.forkSeq !== undefined) assert.equal(r.reasons.find((x) => x.code === 'FORK').seq, c.expect.forkSeq);
    // Same input, same verdict, every time.
    assert.deepEqual(evaluate(inputFor(c)), r);
  });
}

const byKey = Object.fromEntries(demo.cases.map((c) => [c.key, c]));

test('blocker case prints the video line', () => {
  const r = evaluate(inputFor(byKey.blocker));
  assert.equal(r.cash.line, 'Under-billed by at least 4,212 km × €0.12 = €505.44. Hold before remarketing.');
  assert.equal(r.trueKmLowerBound, 52424);
});

test('an older copy of a signed history is a rollback', () => {
  const c = byKey.settled;
  const data = file(c.files[0]);
  const cut = data.subarray(0, 40 + 192 * 500); // the first 500 records only
  const r = evaluate(inputFor(c, { chains: [{ name: 'old-copy.cpx', data: cut }], returnReading: { km: 20000, date: c.returnDate } }));
  assert.equal(r.verdict, VERDICTS.ROLLBACK);
  assert.ok(r.reasons.some((x) => x.code === 'ROLLBACK' && x.tier === 'A'));
});

test('signed odometer higher than the return reading is a rollback, not settled', () => {
  const c = byKey.settled;
  const r = evaluate(inputFor(c, { returnReading: { km: 35000, date: c.returnDate } }));
  assert.equal(r.verdict, VERDICTS.ROLLBACK);
  assert.equal(r.trueKmLowerBound, 38950);
});

test('a key that is not enrolled voids the chain', () => {
  const c = byKey.settled;
  const r = evaluate(inputFor(c, { enrolled: {} }));
  assert.equal(r.verdict, VERDICTS.VOID);
  assert.ok(r.reasons.some((x) => x.code === 'UNKNOWN KEY'));
});

test("another car's key voids the chain", () => {
  const c = byKey.settled;
  const r = evaluate(inputFor(c, { vin: 'SAMPLECP000000003' }));
  assert.equal(r.verdict, VERDICTS.VOID);
  assert.match(r.reasons.find((x) => x.code === 'UNKNOWN KEY').detail, /enrolled for SAMPLECP000000001/);
});

test('a void chain does not hide a registry rollback', () => {
  const c = byKey.tampered;
  const r = evaluate(inputFor(c, { returnReading: { km: 50000, date: c.returnDate } }));
  assert.equal(r.verdict, VERDICTS.ROLLBACK);
  assert.ok(r.reasons.some((x) => x.code === 'TAMPERED'));
});

test('no return reading: insufficient evidence', () => {
  const r = evaluate(inputFor(byKey.consistent, { returnReading: null }));
  assert.equal(r.verdict, VERDICTS.INSUFFICIENT);
});

test('no evidence at all: insufficient evidence', () => {
  const r = evaluate({ vin: 'X', returnReading: { km: 1000, date: '2026-11-30' }, allowanceKm: 0, rate: '0.12', chains: [], readingFiles: [], enrolled: {} });
  assert.equal(r.verdict, VERDICTS.INSUFFICIENT);
});

test('readings that fall over time are flagged even when the return reading is highest', () => {
  const text = 'date,odometer_km,tier,source\n2026-01-01,30000,B,T\n2026-05-01,25000,B,T\n';
  const r = evaluate({ vin: 'X', returnReading: { km: 31000, date: '2026-11-30' }, allowanceKm: 40000, rate: '0.12',
    readingFiles: [{ name: 't.csv', text }], chains: [], enrolled: {} });
  assert.equal(r.verdict, VERDICTS.ROLLBACK);
});

test('readings dated after the return are not used against it', () => {
  const text = 'date,odometer_km,tier,source\n2026-12-15,90000,B,T\n';
  const r = evaluate({ vin: 'X', returnReading: { km: 31000, date: '2026-11-30' }, allowanceKm: 40000, rate: '0.12',
    readingFiles: [{ name: 't.csv', text }], chains: [], enrolled: {} });
  assert.equal(r.verdict, VERDICTS.INSUFFICIENT);
});

test('a garbage attachment does not crash the verifier', () => {
  const r = evaluate({ vin: 'X', returnReading: { km: 31000, date: '2026-11-30' }, allowanceKm: 0, rate: '0.12',
    chains: [{ name: 'junk.cpx', data: Buffer.from('hello') }], readingFiles: [{ name: 'x.csv', text: 'date,odometer_km\nnot,a,row\n' }], enrolled: {} });
  assert.equal(r.verdict, VERDICTS.VOID);
  assert.ok(r.reasons.some((x) => x.code === 'UNREADABLE'));
});

// Data-entry slips found in the UK MOT backtest: hold, but no amount until the reading is checked.
const readingsFile = (rows) => ({ name: 'r.csv', text: `date,odometer_km,tier,source\n${rows.join('\n')}` });
test('km/miles mix-up: hold, no cash figure', () => {
  const r = evaluate({ returnReading: { km: 37280, date: '2026-10-01' }, allowanceKm: 30000, rate: '0.12', currency: 'EUR',
    readingFiles: [readingsFile(['2026-03-01,60000,B,Registry'])] });
  assert.equal(r.verdict, VERDICTS.ROLLBACK);
  assert.equal(r.reasons.find((x) => x.code === 'ROLLBACK').pattern, 'UNIT MIX-UP');
  assert.equal(r.cash.amount, null);
  assert.match(r.cash.line, /km\/miles mix-up/);
  assert.match(r.nextStep, /check the reading/i);
});
test('missing digit: hold, no cash figure', () => {
  const r = evaluate({ returnReading: { km: 4520, date: '2026-10-01' }, allowanceKm: 30000, rate: '0.12', currency: 'EUR',
    readingFiles: [readingsFile(['2026-03-01,41200,C,Inspection'])] });
  assert.equal(r.reasons.find((x) => x.code === 'ROLLBACK').pattern, 'MISSING DIGIT');
  assert.equal(r.cash.amount, null);
});
test('an ordinary drop still gets its cash figure', () => {
  const r = evaluate({ returnReading: { km: 43210, date: '2026-10-01' }, allowanceKm: 40000, rate: '0.12', currency: 'EUR',
    readingFiles: [readingsFile(['2026-09-28,46390,B,Registry'])] });
  assert.equal(r.reasons.find((x) => x.code === 'ROLLBACK').pattern, undefined);
  assert.equal(r.cash.amount, '€381.60');
});

// Fixes from the pre-submission code review.
test('a return reading above the signed odometer is not SETTLED', () => {
  const r = evaluate(inputFor(byKey.settled, { returnReading: { km: 60000, date: byKey.settled.returnDate } }));
  assert.equal(r.verdict, VERDICTS.CONSISTENT);
  assert.ok(r.reasons.some((x) => x.code === 'SIGNED BELOW RETURN'));
  assert.match(r.nextStep, /Bill on the return reading/);
});
test('a ticket with no vehicle cannot be settled by an enrolled history', () => {
  const r = evaluate(inputFor(byKey.settled, { vin: null }));
  assert.equal(r.verdict, VERDICTS.VOID);
  assert.match(r.reasons.find((x) => x.code === 'UNKNOWN KEY').detail, /names no vehicle/);
});
test('blank, malformed and impossible readings are rejected, not read as 0 km', () => {
  const r = evaluate({ returnReading: { km: 40000, date: '2026-10-01' }, allowanceKm: 30000, rate: '0.12', currency: 'EUR',
    readingFiles: [readingsFile(['2026-02-01,35000,B,Registry', '2026-03-01,,B,Blank', '2026-13-45,1000,B,Bad date', '2026-04-01,0x10000,B,Hex', '2026-05-01,1e5,B,Exponent'])] });
  assert.equal(r.verdict, VERDICTS.CONSISTENT);
  assert.equal(r.reasons.filter((x) => x.code === 'UNREADABLE').length, 4);
  assert.equal(r.timeline.filter((x) => x.tier === 'B').length, 1);
});
test('a data-entry slip adds no hidden distance', () => {
  const r = evaluate({ returnReading: { km: 50000, date: '2026-10-01' }, allowanceKm: 30000, rate: '0.12', currency: 'EUR',
    readingFiles: [readingsFile(['2026-03-01,80467,B,Registry'])] });
  assert.equal(r.cash.clerical, true);
  assert.equal(r.cash.hiddenKm, 0);
});
