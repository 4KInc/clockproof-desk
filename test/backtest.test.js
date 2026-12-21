// The real-data backtest, locked in: 200 real DVSA MOT pairs (OGL v3.0) covering every verdict
// the data produces and both data-entry patterns. See docs/real-data-backtest.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSample, replay, runSample } from '../tools/backtest-sample.mjs';

const sample = loadSample();

test('the sample keeps its source and licence, and leaves out vehicle IDs and postcodes', () => {
  assert.match(sample.source, /DVSA/);
  assert.match(sample.licence, /Open Government Licence v3\.0/);
  assert.equal(sample.pairs.length, 200);
  for (const p of sample.pairs) {
    assert.deepEqual(Object.keys(p).sort(), ['clerical', 'curDate', 'curMiles', 'firstUse', 'make', 'pattern', 'prevDate', 'prevMiles', 'verdict']);
  }
});

test('every pair gets the same verdict as when the sample was drawn', () => {
  const out = runSample(sample);
  assert.deepEqual(out.mismatches, []);
  assert.deepEqual(out.tally, {
    'CONSISTENT, NOT PROVEN': 120,
    'ROLLBACK SUSPECTED': 40,
    'ROLLBACK SUSPECTED (UNIT MIX-UP)': 20,
    'ROLLBACK SUSPECTED (MISSING DIGIT)': 20,
  });
});

test('a later reading lower than the earlier one is always held; a typing slip is held with no amount', () => {
  for (const p of sample.pairs) {
    const r = replay(p).result;
    assert.equal(r.verdict === 'ROLLBACK SUSPECTED', p.curMiles < p.prevMiles, `${p.prevMiles} → ${p.curMiles}`);
    if (p.clerical) assert.ok(!(r.cash?.underKm > 0), 'no amount for a likely typing slip');
  }
});

test('the two data-entry patterns look like what they are named', () => {
  for (const p of sample.pairs.filter((x) => x.pattern === 'UNIT MIX-UP')) {
    const ratio = Math.max(p.prevMiles, p.curMiles) / Math.min(p.prevMiles, p.curMiles);
    assert.ok(Math.abs(ratio - 1.609344) < 0.1, `${p.prevMiles} / ${p.curMiles}`);
  }
  for (const p of sample.pairs.filter((x) => x.pattern === 'MISSING DIGIT')) {
    assert.equal(String(p.prevMiles).length, String(p.curMiles).length + 1, `${p.prevMiles} → ${p.curMiles}`);
  }
});
