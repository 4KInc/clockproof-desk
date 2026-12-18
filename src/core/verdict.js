// One headline verdict per return ticket, with reason codes underneath.
// Pure function: same input, same verdict, every time. No model is involved.
import { verifyChain, embeddedKeyOf, ChainError } from './chain.js';
import { parseReadings, daysBetween } from './readings.js';
import { cashFigure } from './cash.js';
import { describe } from './record.js';

const NOTABLE = new Set(['GENESIS', 'TAMPER_ATTEMPT', 'BLOCKER_SUSPECT', 'BLOCKER_CLEAR', 'SENSOR_MISMATCH', 'CONFIG', 'GAP']);

export const VERDICTS = {
  SETTLED: 'SETTLED',
  ROLLBACK: 'ROLLBACK SUSPECTED',
  BLOCKER: 'BLOCKER SUSPECTED',
  VOID: 'CHAIN VOID',
  CONSISTENT: 'CONSISTENT, NOT PROVEN',
  INSUFFICIENT: 'INSUFFICIENT EVIDENCE',
};

export const NEXT_STEP = {
  [VERDICTS.SETTLED]: 'Bill on the signed distance and release to remarketing.',
  [VERDICTS.ROLLBACK]: 'Hold the car and escalate. Cite the readings below and the cash figure.',
  [VERDICTS.BLOCKER]: 'Hold the car and escalate. Cite the blocker window and the witness distance.',
  [VERDICTS.VOID]: 'Treat the signed file as void. The readings that remain do not show a rollback.',
  [VERDICTS.CONSISTENT]: 'Proceed normally. The readings agree, but this is not proof.',
  [VERDICTS.INSUFFICIENT]: 'Request an inspection reading before billing.',
};

const MAX_KM_PER_DAY = 1500;

// Drops that match a data-entry slip rather than a rolled-back odometer. Found by running this
// verifier on 2.0 million real UK MOT histories (DVSA open data): this rule matches 491 of the
// 3,432 drops it flagged (about 1 in 7). They keep the hold but get no cash figure until checked.
export function clericalPattern(high, low) {
  if (!(high > 0 && low > 0)) return null;
  const ratio = high / low;
  if (Math.abs(ratio - 1.609344) <= 0.06) return { code: 'UNIT MIX-UP', text: `matches a km/miles mix-up (one reading is ${ratio.toFixed(2)} times the other)` };
  if (ratio >= 7 && ratio <= 14 && String(Math.round(high)).length === String(Math.round(low)).length + 1) {
    return { code: 'MISSING DIGIT', text: 'matches a reading typed with a digit missing' };
  }
  return null;
}
const withPattern = (reason, high, low) => {
  const p = clericalPattern(high, low);
  return p ? { ...reason, pattern: p.code, detail: `${reason.detail} The drop ${p.text}: check the source record before billing.` } : reason;
};
const KM_TOLERANCE = 1; // a dashboard shows whole kilometres

const fmt = (n) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format(n);

// Check one signed chain against the desk's registry (enrolled keys and anchored records).
export function checkChain({ name, data }, { vin, enrolled }) {
  const keyHex = embeddedKeyOf(data);
  const base = { source: name, tier: 'A' };
  if (!keyHex) return { ...base, status: 'TAMPERED', reasons: [{ code: 'TAMPERED', tier: 'A', source: name, detail: 'Not a Clockproof export (bad header).' }] };
  const entry = enrolled?.[keyHex];
  // A signed history only counts for the car its key is enrolled for, so the ticket must name that car.
  if (!entry || !vin || (entry.vin && entry.vin !== vin)) {
    const detail = !entry
      ? `Signed with key ${keyHex.slice(0, 16)}…, which is not enrolled for any vehicle.`
      : !vin
        ? `Signed with the key enrolled for ${entry.vin}, but this ticket names no vehicle, so the history cannot be matched to it.`
        : `Signed with the key enrolled for ${entry.vin}, not for ${vin}.`;
    return { ...base, status: 'UNKNOWN KEY', reasons: [{ code: 'UNKNOWN KEY', tier: 'A', source: name, detail }] };
  }
  let result;
  try {
    result = verifyChain(data, Buffer.from(keyHex, 'hex'));
  } catch (e) {
    if (!(e instanceof ChainError)) throw e;
    return { ...base, status: 'TAMPERED', badIndex: e.index,
      reasons: [{ code: 'TAMPERED', tier: 'A', source: name, seq: e.index, detail: `Record ${e.index}: ${e.detail}.` }] };
  }
  const { records } = result;
  const last = records.at(-1);
  const out = {
    ...base, status: 'VERIFIED', records: records.length, lastSeq: last.seq,
    km: last.dist_mm / 1e6, witnessKm: last.dist_b_mm / 1e6, reasons: [],
    // Notable events only (boots and checkpoints are routine), capped to keep stored results small.
    events: records.filter((r) => NOTABLE.has(r.name)).slice(0, 50)
      .map((r) => ({ seq: r.seq, type: r.name, km: r.dist_mm / 1e6, detail: describe(r) })),
  };
  const anchoredSeq = entry.anchoredSeq;
  if (Number.isInteger(anchoredSeq)) {
    if (last.seq < anchoredSeq) {
      out.status = 'ROLLBACK';
      out.reasons.push({ code: 'ROLLBACK', tier: 'A', source: name, seq: last.seq,
        detail: `The file ends at record ${last.seq}, but the registry already anchored record ${anchoredSeq}: this is an older copy of the history.` });
      return out;
    }
    if (records[anchoredSeq].hash !== entry.anchoredHash) {
      out.status = 'FORK';
      out.reasons.push({ code: 'FORK', tier: 'A', source: name, seq: anchoredSeq,
        detail: `Record ${anchoredSeq} differs from the one the registry anchored: the history was rewritten from that point.` });
      return out;
    }
  }
  out.reasons.push({ code: 'VERIFIED', tier: 'A', source: name, seq: last.seq,
    detail: `${records.length} records; every signature and link checks out. Signed odometer ${fmt(out.km)} km.` });
  const blocker = records.find((r) => r.name === 'BLOCKER_SUSPECT');
  if (blocker) {
    out.blocker = true;
    out.reasons.push({ code: 'BLOCKER SUSPECT', tier: 'A', source: name, seq: blocker.seq,
      detail: `From record ${blocker.seq} the cluster feed stopped while the wheel witness kept counting: ${fmt(out.witnessKm - out.km)} km driven but not on the odometer.` });
  }
  return out;
}

/**
 * input = {
 *   vin, returnReading: { km, date }, allowanceKm, rate, currency,
 *   chains: [{ name, data }], readingFiles: [{ name, text }],
 *   enrolled: { [publicKeyHex]: { vin, anchoredSeq, anchoredHash } }
 * }
 */
export function evaluate(input) {
  const { vin, returnReading, allowanceKm, rate, currency = 'EUR' } = input;
  const reasons = [];
  const timeline = [];

  // Tier A
  const chains = (input.chains || []).map((c) => checkChain(c, { vin, enrolled: input.enrolled }));
  chains.forEach((c) => reasons.push(...c.reasons));
  const verified = chains.filter((c) => c.status === 'VERIFIED');
  const voided = chains.filter((c) => ['TAMPERED', 'FORK', 'UNKNOWN KEY'].includes(c.status));
  const olderCopy = chains.filter((c) => c.status === 'ROLLBACK');

  // Tier B and C
  const readings = [];
  for (const f of input.readingFiles || []) {
    const { readings: rs, errors } = parseReadings(f.text, f.name);
    readings.push(...rs);
    errors.forEach((e) => reasons.push({ code: 'UNREADABLE', tier: 'C', source: f.name, detail: e }));
  }
  readings.sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km);
  readings.forEach((r) => timeline.push({ date: r.date, km: r.km, tier: r.tier, source: r.source, file: r.file }));

  const ret = returnReading && Number.isFinite(returnReading.km) ? returnReading : null;
  if (ret) timeline.push({ date: ret.date || null, km: ret.km, tier: 'R', source: 'Return reading on this ticket' });
  verified.forEach((c) => timeline.push({ date: ret?.date || null, km: c.km, tier: 'A', source: `Signed odometer (${c.source})` }));
  timeline.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.km - b.km);

  const rollback = [];
  if (ret) {
    const before = readings.filter((r) => !ret.date || r.date <= ret.date);
    for (const r of before) {
      if (r.km > ret.km) {
        rollback.push(withPattern({ code: 'ROLLBACK', tier: r.tier, source: r.source, file: r.file,
          detail: `${r.tier === 'B' ? 'Trusted' : 'Documented'} reading of ${fmt(r.km)} km on ${r.date} is higher than the return reading of ${fmt(ret.km)} km.` }, r.km, ret.km));
      }
    }
    for (const c of verified) {
      if (c.km < ret.km - KM_TOLERANCE) {
        reasons.push({ code: 'SIGNED BELOW RETURN', tier: 'A', source: c.source, seq: c.lastSeq,
          detail: `The signed odometer ends at ${fmt(c.km)} km, below the return reading of ${fmt(ret.km)} km: the signed history does not cover the last ${fmt(ret.km - c.km)} km.` });
      }
      if (c.km > ret.km + KM_TOLERANCE) {
        rollback.push({ code: 'ROLLBACK', tier: 'A', source: c.source, seq: c.lastSeq,
          detail: `The car's signed odometer reads ${fmt(c.km)} km, higher than the return reading of ${fmt(ret.km)} km.` });
      }
    }
  }
  // Readings that go down over time, and implausible rates.
  for (let i = 1; i < readings.length; i++) {
    const a = readings[i - 1];
    const b = readings[i];
    if (b.km < a.km) {
      rollback.push(withPattern({ code: 'ROLLBACK', tier: b.tier, source: b.source, file: b.file,
        detail: `Reading fell from ${fmt(a.km)} km (${a.date}) to ${fmt(b.km)} km (${b.date}).` }, a.km, b.km));
    } else {
      const days = Math.max(1, daysBetween(a.date, b.date));
      if ((b.km - a.km) / days > MAX_KM_PER_DAY) {
        reasons.push({ code: 'IMPLAUSIBLE RATE', tier: b.tier, source: b.source, file: b.file,
          detail: `${fmt(b.km - a.km)} km in ${days} day(s) between ${a.date} and ${b.date}.` });
      }
    }
  }
  reasons.push(...rollback);

  // True distance: a lower bound from everything we trust.
  const candidates = [];
  if (ret) candidates.push(ret.km);
  readings.filter((r) => !ret?.date || r.date <= ret.date).forEach((r) => candidates.push(r.km));
  verified.forEach((c) => candidates.push(c.km, c.witnessKm));
  const trueKm = candidates.length ? Math.floor(Math.max(...candidates)) : null;

  // Headline
  let verdict;
  if (!ret) {
    verdict = VERDICTS.INSUFFICIENT;
    reasons.unshift({ code: 'NO RETURN READING', tier: 'R', source: 'This ticket', detail: 'The ticket has no return reading.' });
  } else if (verified.some((c) => c.blocker)) {
    verdict = VERDICTS.BLOCKER;
  } else if (rollback.length || olderCopy.length) {
    verdict = VERDICTS.ROLLBACK;
  } else if (verified.length && !voided.length && !verified.some((c) => c.km < ret.km - KM_TOLERANCE)) {
    verdict = VERDICTS.SETTLED;
  } else if (verified.length && !voided.length) {
    // The signed history agrees as far as it goes but stops short of the return reading.
    verdict = VERDICTS.CONSISTENT;
  } else if (voided.length) {
    verdict = VERDICTS.VOID;
  } else if (readings.some((r) => !ret.date || r.date <= ret.date)) {
    verdict = VERDICTS.CONSISTENT;
  } else {
    verdict = VERDICTS.INSUFFICIENT;
  }

  let cash = ret && trueKm !== null && Number.isFinite(allowanceKm)
    ? cashFigure({ trueKm, reportedKm: Math.floor(ret.km), allowanceKm, rate, currency })
    : null;
  // Every rollback finding looks like a data-entry slip: hold, but bill nothing until checked.
  let nextStep = NEXT_STEP[verdict];
  if (verdict === VERDICTS.CONSISTENT && verified.length) {
    nextStep = 'Bill on the return reading: the signed history agrees but stops short of it, so the last stretch is not proven.';
  }
  const clerical = verdict === VERDICTS.ROLLBACK && !olderCopy.length && rollback.length && rollback.every((x) => x.pattern);
  if (clerical) {
    const kinds = [...new Set(rollback.map((x) => (x.pattern === 'UNIT MIX-UP' ? 'a km/miles mix-up' : 'a missing digit')))].join(' or ');
    const line = `Check the reading before billing: the drop matches ${kinds}. No amount until the reading is confirmed.`;
    cash = cash ? { ...cash, underKm: 0, hiddenKm: 0, amountUnits: 0, amount: null, line, clerical: true } : { underKm: 0, hiddenKm: 0, amountUnits: 0, amount: null, line, clerical: true };
    nextStep = 'Hold the car and check the reading against its source record: the drop matches a data-entry slip. Correct the reading, then re-verify.';
  }

  return {
    verdict,
    nextStep,
    reasons,
    timeline,
    chains: chains.map(({ reasons: _r, ...c }) => c),
    trueKmLowerBound: trueKm,
    returnKm: ret?.km ?? null,
    cash: [VERDICTS.ROLLBACK, VERDICTS.BLOCKER].includes(verdict) ? cash : null,
  };
}
