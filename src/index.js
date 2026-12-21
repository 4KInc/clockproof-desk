// Forge function handlers: the event trigger, UI resolvers and Rovo actions.
import ResolverModule from '@forge/resolver';

// @forge/resolver is CommonJS; with "type": "module" the bundler hands us the module object.
const Resolver = ResolverModule.default ?? ResolverModule;
import { verifyIssue, factsFor, applyHold } from './verify.js';
import { readIssue, writeFields, canBrowse, canEdit, isSiteAdmin, listProjects, myName, addInternalComment } from './jira.js';
import { getResult, getSettings, saveSettings, getEnrolled, saveResult, setEnrolled, listResults } from './store.js';
import { keyFromHeader, keyFingerprint, anchorFromCpx, enrolVehicle, recordAnchor, removeVehicle, vehicleRows } from './core/enrol.js';
import { openStatus } from './jira.js';
import { holdStateOf, checkResolution, resolveHold, resolutionComment, validatorResult, RESOLVE_REASONS } from './core/hold.js';
import { loadDemoCase, DEMO_CASE_COUNT } from './demo.js';
import { parseBody, describe, REC, HDR, BODY } from './core/record.js';
import { embeddedKeyOf } from './core/chain.js';
import { downloadAttachment } from './jira.js';
import { returnsOverview } from './overview.js';
import { graphContext } from './graph.js';

// ---------------------------------------------------------------- trigger
// Fires on work item created / updated and attachment created. ignoreSelf in the manifest
// stops the app's own writes from re-triggering it. One file fires two events (attachment
// created, then work item updated); the fingerprint in verifyIssue makes the second a no-op.
export async function onEvidenceEvent(event) {
  const ref = event.issue?.id || event.attachment?.issueId;
  if (!ref) return;
  try {
    await verifyIssue(ref, { reason: event.eventType });
  } catch (e) {
    console.error('verify failed', ref, event.eventType, e.message);
  }
}

// ---------------------------------------------------------------- issue panel
const panel = new Resolver();

async function issueFromContext(context) {
  const issueId = context.extension?.issue?.id;
  if (!issueId || !(await canBrowse(issueId))) throw new Error('You cannot view this work item.');
  return issueId;
}

panel.define('getState', async ({ context }) => {
  const issueId = await issueFromContext(context);
  const [issue, result, settings, editable] = await Promise.all([readIssue(issueId), getResult(issueId), getSettings(), canEdit(issueId)]);
  return { issue, result, currency: settings.currency, canEdit: editable, hold: holdStateOf(result), resolveReasons: RESOLVE_REASONS };
});

// Resolve hold: a person who may edit the work item records why the car can be released. The
// verdict never changes. The reason and time go into the app's record and the work item's
// property; the person's name goes only into the internal comment, where Jira already holds it.
panel.define('resolveHold', async ({ payload, context }) => {
  const issueId = await issueFromContext(context);
  if (!(await canEdit(issueId))) throw new Error('Only people who can edit this work item can resolve the hold.');
  const stored = await getResult(issueId);
  const state = holdStateOf(stored);
  const ok = checkResolution(state, payload || {});
  if (ok.error) throw new Error(ok.error);
  const name = await myName();
  const commentId = await addInternalComment(issueId, resolutionComment(name, ok, stored));
  const resolved = resolveHold(state, { ...ok, at: new Date().toISOString(), commentId });
  const issue = await readIssue(issueId);
  await applyHold(issue, resolved, null);
  await saveResult(issueId, { ...stored, hold: resolved });
  console.log('HOLD RESOLVED', issue.key, ok.reason);
  return { hold: resolved };
});

panel.define('saveDetails', async ({ payload, context }) => {
  const issueId = await issueFromContext(context);
  // The fields are written as the app, so check first that this user may edit the work item.
  if (!(await canEdit(issueId))) throw new Error('You do not have permission to edit this work item.');
  const n = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
  const values = {
    vin: payload.vin ? String(payload.vin).trim().toUpperCase() : null,
    returnKm: n(payload.returnKm),
    returnDate: payload.returnDate || null,
    allowanceKm: n(payload.allowanceKm),
    rate: n(payload.rate),
  };
  for (const k of ['returnKm', 'allowanceKm', 'rate']) {
    if (values[k] !== null && (!Number.isFinite(values[k]) || values[k] < 0)) throw new Error(`${k} must be a positive number.`);
  }
  await writeFields(issueId, values);
  return verifyIssue(issueId, { force: true, reason: 'details saved' });
});

panel.define('getGraphContext', async ({ context }) => {
  const issueId = await issueFromContext(context);
  try {
    return await graphContext(issueId, context.cloudId);
  } catch (e) {
    console.warn('graph context failed', e.message);
    return { error: 'Teamwork Graph did not answer. The verdict above does not depend on it.' };
  }
});

panel.define('reverify', async ({ context }) => {
  const issueId = await issueFromContext(context);
  return verifyIssue(issueId, { force: true, reason: 're-verify button' });
});

export const panelResolver = panel.getDefinitions();

// ---------------------------------------------------------------- release validator
// Runs on the release transition. It reads the app's own record (Forge KVS), which no user can
// edit, so neither removing the label nor editing the work item's property releases the car.
export async function holdValidator(event) {
  const issueId = event?.issue?.id;
  if (!issueId) return { result: true };
  try {
    return validatorResult(holdStateOf(await getResult(String(issueId))));
  } catch (e) {
    console.error('hold validator', issueId, e.message);
    return { result: false, errorMessage: 'Clockproof Desk could not read the hold for this vehicle. Try again in a moment.' };
  }
}

// ---------------------------------------------------------------- admin page
const admin = new Resolver();

async function requireAdmin(context) {
  if (!(await isSiteAdmin())) throw new Error('Only Jira administrators can use this page.');
}

admin.define('getAdminState', async ({ context }) => {
  await requireAdmin(context);
  const [settings, enrolled, projects] = await Promise.all([getSettings(), getEnrolled(), listProjects()]);
  return {
    settings,
    projects,
    demoCount: DEMO_CASE_COUNT,
    enrolled: Object.entries(enrolled).map(([key, e]) => ({ key, ...e })),
  };
});

// ---- Vehicles: enrol a real car's key and record its registry anchor (admins only).

const MAX_CPX = 5 * 1024 * 1024;
function cpxBytes(file) {
  const data = String(file?.data || '').replace(/^data:[^,]*,/, '');
  const bytes = new Uint8Array(Buffer.from(data, 'base64'));
  if (!bytes.length) throw new Error('That file is empty.');
  if (bytes.length > MAX_CPX) throw new Error('That file is larger than 5 MB.');
  return bytes;
}

// Every change to a vehicle's key or anchor re-runs the check on that vehicle's open returns.
async function recheckVehicle(vin) {
  const results = (await listResults()).filter((r) => r.vin === vin && !r.skipped);
  const out = [];
  for (const r of results.slice(0, 20)) {
    try {
      if (!(await openStatus(r.issueId))) continue; // done or deleted: leave its record as it was
      const v = await verifyIssue(r.issueId, { force: true, reason: 'vehicle registry changed' });
      out.push({ key: v.key, verdict: v.verdict });
    } catch (e) { console.warn('recheck', r.issueId, e.message); }
  }
  return out;
}

async function vehiclesState() {
  return { vehicles: vehicleRows(await getEnrolled()) };
}

admin.define('getVehicles', async ({ context }) => {
  await requireAdmin(context);
  return vehiclesState();
});

// Read a .cpx the admin attached: the key in its header, its fingerprint, and its last record.
admin.define('readCpx', async ({ payload, context }) => {
  await requireAdmin(context);
  const bytes = cpxBytes(payload.file);
  const head = keyFromHeader(bytes);
  if (head.error) throw new Error(head.error);
  const anchor = anchorFromCpx(bytes);
  return {
    name: String(payload.file?.name || 'file.cpx'),
    keyHex: head.keyHex,
    fingerprint: keyFingerprint(head.keyHex),
    verifies: !anchor.error,
    problem: anchor.error || null,
    records: anchor.records ?? null,
    lastSeq: anchor.anchoredSeq ?? null,
    lastHash: anchor.anchoredHash ?? null,
  };
});

admin.define('enrolVehicle', async ({ payload, context }) => {
  await requireAdmin(context);
  const r = enrolVehicle(await getEnrolled(), { vin: payload.vin, keyHex: payload.keyHex, at: new Date().toISOString() });
  if (r.error) throw new Error(r.error);
  await setEnrolled(r.registry);
  return { ...(await vehiclesState()), rechecked: await recheckVehicle(r.vin) };
});

admin.define('recordAnchor', async ({ payload, context }) => {
  await requireAdmin(context);
  const registry = await getEnrolled();
  let anchor = { seq: payload.seq, hash: payload.hash };
  if (payload.file) {
    const a = anchorFromCpx(cpxBytes(payload.file), { keyHex: payload.keyHex, seq: payload.seq });
    if (a.error) throw new Error(a.error);
    anchor = { seq: a.anchoredSeq, hash: a.anchoredHash };
  }
  const r = recordAnchor(registry, String(payload.keyHex || ''), anchor, new Date().toISOString());
  if (r.error) throw new Error(r.error);
  await setEnrolled(r.registry);
  return { ...(await vehiclesState()), rechecked: await recheckVehicle(r.vin) };
});

admin.define('removeVehicle', async ({ payload, context }) => {
  await requireAdmin(context);
  const r = removeVehicle(await getEnrolled(), String(payload.keyHex || ''));
  if (r.error) throw new Error(r.error);
  await setEnrolled(r.registry);
  return { ...(await vehiclesState()), rechecked: r.vin ? await recheckVehicle(r.vin) : [] };
});

admin.define('saveSettings', async ({ payload, context }) => {
  await requireAdmin(context);
  return saveSettings(payload);
});

admin.define('loadDemoCase', async ({ payload, context }) => {
  await requireAdmin(context);
  return loadDemoCase(String(payload.projectId), Number(payload.index), context.accountId);
});

// The returns overview is for anyone on the desk: it lists only work items the viewer can see.
admin.define('getOverview', async () => {
  const [overview, isAdmin] = await Promise.all([returnsOverview(), isSiteAdmin()]);
  return { ...overview, isAdmin };
});

export const adminResolver = admin.getDefinitions();

// ---------------------------------------------------------------- Rovo actions (read-only)
// The work item key always comes from the input or the chat context; the caller's identity
// always comes from the action context, never from model-written inputs.

async function issueForAction(payload) {
  const key = String(payload.issueKey || payload.context?.jira?.issueKey || '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]+-\d+$/.test(key)) return { error: 'Give a work item key such as CLSD-12.' };
  // Check access as the user first, and give one answer for "missing" and "not allowed", so the
  // actions never reveal whether a work item the caller cannot see exists.
  const denied = { error: `Work item ${key} was not found, or you cannot view it. If you can, open the Mileage evidence panel on any ticket once and allow access.` };
  if (!(await canBrowse(key))) return denied;
  try {
    return { issue: await readIssue(key) };
  } catch {
    return denied;
  }
}

export async function verifyEvidenceAction(payload) {
  const { issue, error } = await issueForAction(payload);
  if (error) return error;
  // Read-only: report the stored result; never run a check (which would write) on the caller's behalf.
  const stored = await getResult(issue.id);
  if (!stored || stored.skipped) return `${issue.key} has not been checked by Clockproof Desk: it has no return details, or no one has opened its Mileage evidence panel yet.`;
  return JSON.stringify(factsFor(stored));
}

export async function explainRecordAction(payload) {
  const { issue, error } = await issueForAction(payload);
  if (error) return error;
  const seq = Number(payload.record);
  if (!Number.isInteger(seq) || seq < 0) return 'Give a record number (0 or more).';
  const files = issue.attachments.filter((a) => /\.(cpx|bin)$/i.test(a.name) && (!payload.file || a.name === payload.file));
  if (!files.length) return `${issue.key} has no signed history attached${payload.file ? ` named ${payload.file}` : ''}.`;
  const stored = await getResult(issue.id);
  // With several files and none named, prefer the one whose findings cite this record.
  const file = files.find((f) => (stored?.reasons || []).some((x) => x.seq === seq && x.source === f.name)) || files[0];
  if (file.size > 5 * 1024 * 1024) return `${file.name} is larger than 5 MB, so it is not read.`;
  const bytes = await downloadAttachment(file.id);
  if (!embeddedKeyOf(bytes)) return `${file.name} is not a Clockproof signed history.`;
  const off = HDR + seq * REC;
  if (bytes.length < off + REC) return `${file.name} has no record ${seq}.`;
  let r;
  let detail;
  try {
    r = parseBody(bytes.subarray(off, off + BODY), bytes.subarray(off + BODY, off + REC));
    detail = describe(r);
  } catch {
    return `Record ${seq} of ${file.name} cannot be read.`;
  }
  const num = (v) => (typeof v === 'bigint' ? Number(v) : v);
  const findings = (stored?.reasons || []).filter((x) => x.seq === seq && x.source === file.name);
  return JSON.stringify({
    file: file.name,
    record: seq,
    type: r.name,
    detail,
    odometerKm: num(r.dist_mm) / 1e6,
    witnessKm: num(r.dist_b_mm) / 1e6,
    bootId: num(r.boot_id),
    flags: num(r.flags),
    findingsAtThisRecord: findings,
    note: 'Raw record fields as stored in the file. Whether the record is trustworthy depends on the verdict findings, not on these fields alone.',
  });
}

export async function listReturnsAction(payload) {
  const o = await returnsOverview();
  const onlyHeld = String(payload?.onlyOnHold ?? 'true') !== 'false';
  const rows = (onlyHeld ? o.rows.filter((r) => r.hold) : o.rows).slice(0, 50);
  return JSON.stringify({
    returnsChecked: o.checked,
    onHold: o.onHold,
    underBilledTotal: o.underBilled.map((t) => t.amount),
    returns: rows.map((r) => ({
      workItem: r.key, vehicle: r.vin, verdict: r.verdict, onHold: r.hold,
      underBilled: r.amount, underBilledKm: r.underBilledKm || null, cash: r.cashLine, status: r.status, checkedAt: r.checkedAt,
    })),
    note: 'Deterministic results from Clockproof Desk for work items the caller can see. Call verify-evidence on a work item for its findings.',
  });
}
