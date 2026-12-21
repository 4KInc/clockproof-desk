// What the MOT backtest would mean at one return desk, computed from the stored results
// (docs/mot-backtest-results.json), never typed in. Assumes the MOT drop rate carries over to
// lease returns, which is unproven. Usage: node tools/desk-projection.mjs [returnsPerYear]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CLERICAL = 'ROLLBACK SUSPECTED (data-entry pattern, no amount)';

export function deskProjection(results, returnsPerYear = 1000) {
  const held = (results.verdicts['ROLLBACK SUSPECTED'] || 0) + (results.verdicts[CLERICAL] || 0);
  const slips = results.verdicts[CLERICAL] || 0;
  const holds = (returnsPerYear * held) / results.pairs;
  const slipHolds = (returnsPerYear * slips) / results.pairs;
  return {
    returnsPerYear,
    holdRate: held / results.pairs,
    holds,
    slipHolds,
    slipShare: slips / held,
    line: `At a desk taking ${returnsPerYear.toLocaleString('en-GB')} returns a year, that rate means about ${holds.toFixed(1)} holds a year, of which about ${slipHolds.toFixed(1)} would be likely typing slips held with no amount (1 in ${Math.round(held / slips)}). This assumes the MOT drop rate (${(100 * held / results.pairs).toFixed(2)}%) carries over to lease returns, which is unproven.`,
  };
}

export const loadResults = () => JSON.parse(readFileSync(new URL('../docs/mot-backtest-results.json', import.meta.url)));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(deskProjection(loadResults(), Number(process.argv[2]) || 1000).line);
}
