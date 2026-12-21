// Verify one return ticket end to end: read the ticket, fetch its evidence attachments,
// run the deterministic verifier, store the result, set the verdict field and hold label.
// No model is involved here; the Rovo agent only explains what this produces.
import { createHash } from 'node:crypto';
import { readIssue, downloadAttachment, writeFields, setHoldProperty, addLabel } from './jira.js';
import { getEnrolled, getSettings, getResult, saveResult } from './store.js';
import { evaluate } from './core/verdict.js';
import { isChainExport } from './core/chain.js';
import { looksLikeReadings } from './core/readings.js';
import { meaningOf } from './core/meaning.js';
import { nextHoldState, holdStateOf, labelFix, holdFacts } from './core/hold.js';

const MAX_BYTES = 5 * 1024 * 1024;
const EVIDENCE = /\.(cpx|bin|csv)$/i;

export function isReturnTicket(issue) {
  // A return names the car or its return reading; a file attached to any other work item is ignored.
  return issue.returnKm !== null || Boolean(issue.vin);
}

// A fingerprint of everything the verdict depends on. Same fingerprint, same verdict.
function fingerprint(issue, enrolled, settings) {
  const h = createHash('sha256');
  h.update(JSON.stringify({
    a: issue.attachments.filter((a) => EVIDENCE.test(a.name)).map((a) => a.id).sort(),
    v: [issue.vin, issue.returnKm, issue.returnDate, issue.allowanceKm, issue.rate],
    r: enrolled, c: settings.currency,
  }));
  return h.digest('hex').slice(0, 16);
}

export async function verifyIssue(issueIdOrKey, { force = false, reason = 'event' } = {}) {
  const issue = await readIssue(issueIdOrKey);
  if (!isReturnTicket(issue)) return { skipped: true, key: issue.key };

  const [enrolled, settings] = await Promise.all([getEnrolled(), getSettings()]);
  const fp = fingerprint(issue, enrolled, settings);
  const previous = await getResult(issue.id);
  if (!force && previous?.fingerprint === fp) {
    // Same evidence, same verdict. The hold still has to match: a removed label goes back on
    // while the car is held (removing a label is an edit, and leaves the fingerprint alone).
    const state = holdStateOf(previous);
    const migrated = !(previous.hold && typeof previous.hold === 'object') && state;
    await applyHold(issue, state, migrated ? null : state);
    if (migrated) await saveResult(issue.id, { ...previous, hold: state });
    console.log('SKIP unchanged', issue.key, fp, reason);
    return migrated ? { ...previous, hold: state } : previous;
  }

  const chains = [];
  const readingFiles = [];
  const ignored = [];
  for (const a of issue.attachments.filter((x) => EVIDENCE.test(x.name))) {
    if (a.size > MAX_BYTES) { ignored.push(`${a.name} (larger than 5 MB)`); continue; }
    const bytes = await downloadAttachment(a.id);
    if (isChainExport(bytes)) chains.push({ name: a.name, data: bytes });
    else {
      const text = new TextDecoder().decode(bytes);
      if (looksLikeReadings(text)) readingFiles.push({ name: a.name, text });
      else if (/\.(cpx|bin)$/i.test(a.name)) chains.push({ name: a.name, data: bytes }); // reported as TAMPERED
      else ignored.push(`${a.name} (not a readings file)`);
    }
  }

  const result = evaluate({
    vin: issue.vin,
    returnReading: issue.returnKm !== null ? { km: issue.returnKm, date: issue.returnDate } : null,
    allowanceKm: issue.allowanceKm ?? NaN,
    rate: issue.rate ?? '',
    currency: settings.currency,
    chains,
    readingFiles,
    enrolled,
  });
  const prevHold = holdStateOf(previous);
  const hold = nextHoldState(prevHold, result, { fingerprint: fp, now: new Date().toISOString() });
  const stored = {
    ...result,
    hold,
    key: issue.key,
    vin: issue.vin,
    allowanceKm: issue.allowanceKm,
    rate: issue.rate,
    currency: settings.currency,
    ignored,
    fingerprint: fp,
    checkedAt: new Date().toISOString(),
  };
  // Write the verdict and the hold to the work item first: the result (and its fingerprint) is
  // stored only once they succeed, so a failed write is retried on the next event.
  if (issue.verdict !== result.verdict) await writeFields(issue.id, { verdict: result.verdict });
  await applyHold(issue, hold, previous?.hold && typeof previous.hold === 'object' ? previous.hold : null);
  await saveResult(issue.id, stored);
  console.log('VERIFIED', issue.key, result.verdict, reason, fp);
  return stored;
}

// Bring the work item in line with the hold: the entity property (when the state changed) and
// the visible label. The release validator reads the app's own record, not either of these.
export async function applyHold(issue, state, before) {
  if (state && JSON.stringify(state) !== JSON.stringify(before)) await setHoldProperty(issue.id, state);
  const fix = labelFix(state, issue.labels);
  if (fix) await addLabel(issue.id, fix === 'add');
}

// A compact, citeable summary for the Rovo agent and MCP clients.
export function factsFor(stored) {
  return {
    workItem: stored.key,
    vehicle: stored.vin,
    verdict: stored.verdict,
    meaning: meaningOf(stored.verdict, stored.cash?.clerical),
    hold: holdFacts(holdStateOf(stored)),
    nextStep: stored.nextStep,
    cash: stored.cash?.line || null,
    returnReadingKm: stored.returnKm,
    trueDistanceAtLeastKm: stored.trueKmLowerBound,
    reasons: stored.reasons.map((r) => ({
      code: r.code, tier: r.tier, source: r.file || r.source, record: r.seq ?? null, detail: r.detail,
    })),
    readings: stored.timeline,
    signedHistories: (stored.chains || []).map((c) => ({
      file: c.source, status: c.status, records: c.records ?? null, signedOdometerKm: c.km ?? null,
      witnessKm: c.witnessKm ?? null, firstBadRecord: c.badIndex ?? null, events: c.events || [],
    })),
    ignoredAttachments: stored.ignored,
    checkedAt: stored.checkedAt,
    note: 'Deterministic result from Clockproof Desk. Explain only what is listed here.',
  };
}
