# Backtest on real data: 2.0 million UK MOT histories

The demo returns in Clockproof Desk are sample data. To see how the verifier behaves on real
odometer readings, we ran its own verdict code (`src/core/verdict.js`, unchanged, no model) on
the UK's public MOT test records.

## Data

- **Source:** DVSA, *Anonymised MOT tests and results*, test result extracts for 2024 and 2025
  (published June 2026): https://open.data.dvsa.gov.uk/mot-anonymised/index.html
- **Files used:** the March 2024 and March 2025 monthly files (4,052,394 and 4,199,270 test rows).
- **Filter:** cars (test class 4), normal tests (not retests), result pass, fail or pass after
  rectification, mileage above zero. Where a car had several tests in a month, the latest one.
- **Pairs:** a car tested in March 2024 and again 300 to 430 days later in March 2025:
  **2,018,611 cars**. The anonymised vehicle ID links the two tests; as a check, every linked
  pair also has the same first-use date (0 mismatches).
- Licence: Contains public sector information licensed under the Open Government Licence v3.0.

## Method

Each car becomes one return ticket: the March 2024 MOT reading is a trusted (tier B) reading and
the March 2025 MOT reading is the return reading. MOT readings are in miles; the verifier does
not depend on the unit. There is no contract, so no cash figure is computed. Script:
`tools/mot-backtest.mjs`. Results: `docs/mot-backtest-results.json`.

## Results

| Verdict | Cars | Share |
|---|---|---|
| CONSISTENT, NOT PROVEN | 2,015,179 | 99.83% |
| ROLLBACK SUSPECTED | 2,941 | 0.15% |
| ROLLBACK SUSPECTED, data-entry pattern (no amount) | 491 | 0.02% |

3,432 cars (17 per 10,000) had a 2025 reading lower than their 2024 reading. Size of the drop:

| Drop (miles) | Cars |
|---|---|
| under 100 | 83 |
| 100 to 999 | 249 |
| 1,000 to 4,999 | 590 |
| 5,000 to 19,999 | 1,021 |
| 20,000 or more | 1,489 |

For comparison, a 2026 analysis of the same dataset (Car Control, 2022 to 2025, all months)
found about 20 drops of 1,000 miles or more per 10,000 cars a year; this backtest finds 15.4 per
10,000 for one month-to-month pairing.

## What it changed

A drop is not proof of a rolled-back odometer. Looking at the shapes of the flagged drops:

- 371 match a **km/miles mix-up**: the higher reading is 1.61 times the lower one.
- About 520 look like a **missing digit**: the lower reading has one digit fewer and is roughly a
  tenth of the higher one.

Before the backtest, the verifier treated these like any other rollback, so on a lease return it
would have priced thousands of kilometres that were never driven. It now recognises both shapes:
the car still goes on hold (the reading must be corrected before resale), the finding says which
pattern it matches, and **no amount is shown until a person confirms the reading**. 491 of the
3,432 flagged cars now get that treatment; tests in `test/verdict.test.js` cover both patterns.

## Check it without the 9 GB download

`test/fixtures/mot-sample.json` holds 200 real pairs drawn from the same run in a stable
pseudo-random order: 120 consistent, 40 rollbacks, 20 km/miles mix-ups and 20 missing digits
(vehicle IDs and postcodes left out; OGL v3.0). `npm run backtest:sample` re-runs the verifier on
them and compares each verdict with the one recorded when they were drawn; `test/backtest.test.js`
checks the same in `npm test`. Re-running the full backtest on 21 December 2026 reproduced
`docs/mot-backtest-results.json` exactly.

## At one return desk

At a desk taking 1,000 returns a year, that rate means about 1.7 holds a year, of which about 0.2 would be likely typing slips held with no amount (1 in 7). This assumes the MOT drop rate (0.17%) carries over to lease returns, which is unproven.

Computed by `tools/desk-projection.mjs` from `docs/mot-backtest-results.json`; pass another
yearly volume to scale it (for example `node tools/desk-projection.mjs 25000`).

## Limits

- One pairing (March to March) covers about 2 million cars, not the whole fleet.
- MOT readings are typed by testers; the dataset does not say which drops were fraud.
- These are private and fleet cars, not a lessor's returns; the point is how the verifier behaves
  on real readings, not a fraud rate for leasing.
