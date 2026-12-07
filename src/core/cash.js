// The cash figure for a suspect return.
//
//   under_billed_km = max(0, true − allowance) − max(0, reported − allowance)
//   amount          = rate × under_billed_km
//
// "true" is a lower bound (the highest trustworthy reading we have), so the amount is
// "at least". All money arithmetic is done in integers (1/10,000 of a currency unit).

const SCALE = 10000;

export function parseRate(rate) {
  const s = String(rate ?? '').trim();
  if (!/^\d+(\.\d{1,4})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  return Number(whole) * SCALE + Number(frac.padEnd(4, '0'));
}

export function formatMoney(units, currency) {
  // units are 1/10,000 of the currency; round half up to cents.
  const cents = Math.floor((units + 50) / 100);
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(cents / 100);
}

export function formatRate(rate4, currency) {
  const frac = rate4 % 100 === 0 ? 2 : 4;
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: frac })
    .format(rate4 / SCALE);
}

const km = (n) => new Intl.NumberFormat('en-GB').format(n);

// trueKm, reportedKm and allowanceKm are whole kilometres (trueKm is floored by the caller).
export function cashFigure({ trueKm, reportedKm, allowanceKm, rate, currency = 'EUR' }) {
  const rate4 = parseRate(rate);
  if (rate4 === null || !Number.isFinite(allowanceKm) || !Number.isFinite(reportedKm) || !Number.isFinite(trueKm)) {
    return null;
  }
  const excessTrue = Math.max(0, trueKm - allowanceKm);
  const excessReported = Math.max(0, reportedKm - allowanceKm);
  const underKm = excessTrue - excessReported;
  const units = underKm * rate4;
  const amount = formatMoney(units, currency);
  const hidden = Math.max(0, trueKm - reportedKm);
  let line;
  if (underKm > 0) {
    line = `Under-billed by at least ${km(underKm)} km × ${formatRate(rate4, currency)} = ${amount}. Hold before remarketing.`;
  } else if (hidden > 0) {
    line = `Within the allowance: nothing extra to bill, but the car has driven at least ${km(hidden)} km more than reported. Correct the reading before resale.`;
  } else {
    line = null;
  }
  return { underKm, hiddenKm: hidden, amount, amountUnits: units, rate: formatRate(rate4, currency), currency, line };
}
