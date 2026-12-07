import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cashFigure, parseRate } from '../src/core/cash.js';

test('already over the allowance at the reported reading (the video figure)', () => {
  const c = cashFigure({ trueKm: 52424, reportedKm: 48212, allowanceKm: 45000, rate: '0.12', currency: 'EUR' });
  assert.equal(c.underKm, 4212);
  assert.equal(c.amount, '€505.44');
  assert.equal(c.line, 'Under-billed by at least 4,212 km × €0.12 = €505.44. Hold before remarketing.');
});

test('crossing the allowance: reported under it, true distance over it', () => {
  const c = cashFigure({ trueKm: 46000, reportedKm: 43000, allowanceKm: 45000, rate: '0.12' });
  assert.equal(c.underKm, 1000); // only the part above the allowance is billable
  assert.equal(c.amount, '€120.00');
  assert.equal(c.hiddenKm, 3000);
});

test('under the allowance: nothing to bill, resale risk only', () => {
  const c = cashFigure({ trueKm: 40000, reportedKm: 36000, allowanceKm: 45000, rate: '0.12' });
  assert.equal(c.underKm, 0);
  assert.equal(c.amount, '€0.00');
  assert.match(c.line, /^Within the allowance: .* at least 4,000 km more than reported/);
});

test('no hidden distance: no line', () => {
  const c = cashFigure({ trueKm: 48212, reportedKm: 48212, allowanceKm: 45000, rate: '0.12' });
  assert.equal(c.underKm, 0);
  assert.equal(c.line, null);
});

test('rates with four decimals and rounding to cents', () => {
  assert.equal(parseRate('0.1234'), 1234);
  assert.equal(parseRate('abc'), null);
  assert.equal(parseRate('0.12345'), null);
  const c = cashFigure({ trueKm: 1003, reportedKm: 1000, allowanceKm: 0, rate: '0.1255', currency: 'GBP' });
  assert.equal(c.amount, '£0.38'); // 3 × 0.1255 = 0.3765 → 0.38
});

test('missing inputs give no figure', () => {
  assert.equal(cashFigure({ trueKm: 1, reportedKm: 1, allowanceKm: NaN, rate: '0.12' }), null);
  assert.equal(cashFigure({ trueKm: 1, reportedKm: 1, allowanceKm: 0, rate: '' }), null);
});
