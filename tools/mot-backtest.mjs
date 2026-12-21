// Backtest (run locally; the data is not in this repo): run Clockproof Desk's own verifier (src/core/verdict.js) on real UK MOT histories.
// Usage: node --max-old-space-size=8192 tools/mot-backtest.mjs <2024-03.csv> <2025-03.csv> <out.json> [sample.json]
// With sample.json, also writes about 200 real pairs covering every verdict and both data-entry
// patterns (test/fixtures/mot-sample.json, checked by test/backtest.test.js and npm run backtest:sample).
// The two monthly CSVs are inside the DVSA 2024 and 2025 "test result extracts" zips:
// https://open.data.dvsa.gov.uk/mot-anonymised/index.html
// Pairs each car's March 2025 MOT reading (as the "return reading") with its March 2024 MOT
// reading (as a trusted, tier B reading). Source: DVSA anonymised MOT tests and results, OGL v3.0.
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { writeFileSync } from 'node:fs';
import { evaluate } from '../src/core/verdict.js';

import { createHash } from 'node:crypto';

const [, , prevPath, curPath, outPath, samplePath] = process.argv;
const OK = new Set(['P', 'F', 'PRS']);

async function load(path, onRow) {
  const rl = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  let header = null, n = 0;
  for await (const line of rl) {
    const c = line.split(',');
    if (!header) { header = Object.fromEntries(c.map((h, i) => [h, i])); continue; }
    n++;
    if (c[header.test_class_id] !== '4' || c[header.test_type] !== 'NT' || !OK.has(c[header.test_result])) continue;
    const miles = Math.round(Number(c[header.test_mileage]));
    if (!(miles > 0)) continue;
    onRow({ vid: c[header.vehicle_id], date: c[header.test_date], miles, make: c[header.make], first: c[header.first_use_date], done: c[header.completed_date] });
  }
  return n;
}

const prev = new Map();
const nPrev = await load(prevPath, (r) => {
  const p = prev.get(r.vid);
  if (!p || r.done > p.done) prev.set(r.vid, r); // latest completed test that month
});
console.error('prev rows', nPrev, 'cars', prev.size);

const cur = new Map();
const nCur = await load(curPath, (r) => {
  const p = cur.get(r.vid);
  if (!p || r.done > p.done) cur.set(r.vid, r);
});
console.error('cur rows', nCur, 'cars', cur.size);

const tally = {}; const drops = []; const kept = []; let pairs = 0, mismatch = 0;
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
for (const [vid, b] of cur) {
  const a = prev.get(vid);
  if (!a) continue;
  if (a.first !== b.first) { mismatch++; continue; } // linkage sanity check
  const gap = days(a.date, b.date);
  if (gap < 300 || gap > 430) continue;
  pairs++;
  const text = `date,odometer_km,tier,source\n${a.date},${a.miles},B,DVSA MOT test ${a.date}`;
  const r = evaluate({ vin: null, returnReading: { km: b.miles, date: b.date }, allowanceKm: NaN, rate: '', readingFiles: [{ name: 'mot.csv', text }] });
  const k = r.verdict + (r.cash?.clerical ? ' (data-entry pattern, no amount)' : ''); tally[k] = (tally[k] || 0) + 1;
  if (samplePath) {
    // A stable pseudo-random order, so the same files always give the same sample.
    const rank = createHash('sha256').update(String(vid)).digest('hex').slice(0, 12);
    const pattern = r.cash?.clerical ? r.reasons.find((x) => x.pattern)?.pattern || null : null;
    kept.push({ rank, k, pattern, row: { prevDate: a.date, prevMiles: a.miles, curDate: b.date, curMiles: b.miles, make: a.make, firstUse: a.first, verdict: r.verdict, clerical: Boolean(r.cash?.clerical), pattern } });
    if (kept.length > 400000) { // trim only the common verdict; drops are rare and all kept
      const rare = kept.filter((x) => x.k !== 'CONSISTENT, NOT PROVEN');
      const common = kept.filter((x) => x.k === 'CONSISTENT, NOT PROVEN').sort((x, y) => (x.rank < y.rank ? -1 : 1)).slice(0, 1000);
      kept.length = 0; kept.push(...rare, ...common);
    }
  }
  if (b.miles < a.miles) drops.push({ prev: a.miles, cur: b.miles, gap, make: a.make, first: a.first });
}

// Classify the drops the verifier flags.
const cls = (d) => {
  const ratio = d.prev / d.cur;
  const diff = d.prev - d.cur;
  if (Math.abs(ratio - 1.609344) < 0.06) return 'km/miles mix-up (earlier reading in km)';
  if (Math.abs(d.cur / d.prev - 1.609344) < 0.06) return 'km/miles mix-up (later reading in km)';
  if (diff < 1000) return 'drop under 1,000 miles';
  const s1 = String(d.prev), s2 = String(d.cur);
  if (s1.length === s2.length + 1) return 'missing digit';
  if (d.cur < 1000) return 'token reading under 1,000';
  return 'drop of 1,000+ miles, other';
};
const byClass = {};
for (const d of drops) byClass[cls(d)] = (byClass[cls(d)] || 0) + 1;
const bins = [[1, 100], [100, 1000], [1000, 5000], [5000, 20000], [20000, 1e9]];
const bySize = Object.fromEntries(bins.map(([lo, hi]) => [`${lo}-${hi === 1e9 ? '+' : hi}`, drops.filter((d) => d.prev - d.cur >= lo && d.prev - d.cur < hi).length]));
const out = { source: 'DVSA anonymised MOT tests and results (2024 and 2025 extracts, March files). Contains public sector information licensed under the Open Government Licence v3.0.',
  rowsRead: { prev: nPrev, cur: nCur }, carsPrev: prev.size, carsCur: cur.size, linkMismatches: mismatch, pairs, verdicts: tally,
  drops: drops.length, dropRate: drops.length / pairs, byClass, bySize,
  examples: drops.filter((d) => cls(d) === 'drop of 1,000+ miles, other').slice(0, 15) };
writeFileSync(outPath, JSON.stringify(out, null, 2));
if (samplePath) writeSample();
console.log(JSON.stringify(out, null, 2));

function writeSample() {
  kept.sort((x, y) => (x.rank < y.rank ? -1 : 1));
  const take = (pred, n) => kept.filter(pred).slice(0, n).map((x) => x.row);
  const isMix = (x) => x.row.pattern === 'UNIT MIX-UP';
  const pairsOut = [
    ...take((x) => x.k === 'CONSISTENT, NOT PROVEN', 120),
    ...take((x) => x.k === 'ROLLBACK SUSPECTED', 40),
    ...take((x) => x.row.clerical && isMix(x), 20),
    ...take((x) => x.row.clerical && !isMix(x), 20),
  ];
  writeFileSync(samplePath, JSON.stringify({
    source: out.source,
    licence: 'Open Government Licence v3.0: https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
    note: 'Real pairs from the DVSA anonymised MOT data (March 2024 and March 2025 tests of the same car), picked in a stable pseudo-random order: 120 consistent, 40 rollbacks, 20 km/miles mix-ups and 20 other data-entry slips. Vehicle IDs and postcodes are left out. Readings are in miles, as recorded.',
    pairs: pairsOut,
  }, null, 1));
  console.error('sample pairs', pairsOut.length);
}
