// Re-run Clockproof Desk's verifier on the 200 real MOT pairs in test/fixtures/mot-sample.json
// and compare each verdict with the one recorded when the sample was drawn.
// Usage: npm run backtest:sample
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { evaluate } from '../src/core/verdict.js';

export const loadSample = () => JSON.parse(readFileSync(new URL('../test/fixtures/mot-sample.json', import.meta.url)));

// The same ticket the full backtest builds: the earlier MOT reading as a trusted (tier B)
// reading, the later one as the return reading, no contract.
export function replay(p) {
  const text = `date,odometer_km,tier,source\n${p.prevDate},${p.prevMiles},B,DVSA MOT test ${p.prevDate}`;
  const r = evaluate({ vin: null, returnReading: { km: p.curMiles, date: p.curDate }, allowanceKm: NaN, rate: '', readingFiles: [{ name: 'mot.csv', text }] });
  return { verdict: r.verdict, clerical: Boolean(r.cash?.clerical), pattern: r.cash?.clerical ? r.reasons.find((x) => x.pattern)?.pattern || null : null, result: r };
}

export function runSample(sample = loadSample()) {
  const tally = {};
  const mismatches = [];
  for (const p of sample.pairs) {
    const got = replay(p);
    const k = got.verdict + (got.clerical ? ` (${got.pattern})` : '');
    tally[k] = (tally[k] || 0) + 1;
    if (got.verdict !== p.verdict || got.clerical !== p.clerical || got.pattern !== p.pattern) mismatches.push({ pair: p, got: k });
  }
  return { pairs: sample.pairs.length, tally, mismatches };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = loadSample();
  const out = runSample(s);
  console.log(`${out.pairs} real pairs from ${s.source}`);
  for (const [k, n] of Object.entries(out.tally)) console.log(`  ${String(n).padStart(4)}  ${k}`);
  console.log(out.mismatches.length ? `${out.mismatches.length} differ from the recorded verdict` : 'Every verdict matches the one recorded when the sample was drawn.');
  process.exit(out.mismatches.length ? 1 : 0);
}
