// The one-desk projection is computed from the stored backtest results, and the README and the
// backtest write-up quote it exactly as computed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deskProjection, loadResults } from '../tools/desk-projection.mjs';

const results = loadResults();

test('holds and likely typing slips per 1,000 returns come from the backtest counts', () => {
  const p = deskProjection(results, 1000);
  assert.equal(results.pairs, 2018611);
  assert.ok(Math.abs(p.holds - (1000 * 3432) / 2018611) < 1e-12);
  assert.ok(Math.abs(p.slipHolds - (1000 * 491) / 2018611) < 1e-12);
  assert.match(p.line, /about 1\.7 holds a year/);
  assert.match(p.line, /unproven/);
  assert.equal(deskProjection(results, 2000).holds, 2 * p.holds);
});

test('README and docs/real-data-backtest.md quote the computed line word for word', () => {
  const { line } = deskProjection(results, 1000);
  for (const f of ['../README.md', '../docs/real-data-backtest.md']) {
    assert.ok(readFileSync(new URL(f, import.meta.url), 'utf8').includes(line), f);
  }
});
