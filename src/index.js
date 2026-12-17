// Forge function handlers: the event trigger, UI resolvers and Rovo actions.
import ResolverModule from '@forge/resolver';

// @forge/resolver is CommonJS; with "type": "module" the bundler hands us the module object.
const Resolver = ResolverModule.default ?? ResolverModule;
import { verifyIssue, factsFor } from './verify.js';
import { readIssue, writeFields, canBrowse, isSiteAdmin, listProjects } from './jira.js';
import { getResult, getSettings, saveSettings, getEnrolled } from './store.js';
import { loadDemoCase, DEMO_CASE_COUNT } from './demo.js';
import { parseBody, describe, REC, HDR, BODY } from './core/record.js';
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
  const [issue, result, settings] = await Promise.all([readIssue(issueId), getResult(issueId), getSettings()]);
  return { issue, result, currency: settings.currency };
});

panel.define('saveDetails', async ({ payload, context }) => {
  const issueId = await issueFromContext(context);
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
  let issue;
  try {
    issue = await readIssue(key);
  } catch {
    return { error: `Work item ${key} was not found.` };
  }
  if (!(await canBrowse(issue.id))) return { error: `You cannot view ${key}, or the app needs your permission first: open the Mileage evidence panel on any ticket once and allow access.` };
  return { issue };
}

export async function verifyEvidenceAction(payload) {
  const { issue, error } = await issueForAction(payload);
  if (error) return error;
  const stored = (await getResult(issue.id)) || (await verifyIssue(issue.id, { reason: 'rovo action' }));
  if (stored.skipped) return `${issue.key} has no return details or mileage evidence attached.`;
  return JSON.stringify(factsFor(stored));
}

export async function explainRecordAction(payload) {
  const { issue, error } = await issueForAction(payload);
  if (error) return error;
  const seq = Number(payload.record);
  if (!Number.isInteger(seq) || seq < 0) return 'Give a record number (0 or more).';
  const files = issue.attachments.filter((a) => /\.(cpx|bin)$/i.test(a.name) && (!payload.file || a.name === payload.file));
  if (!files.length) return `${issue.key} has no signed history attached${payload.file ? ` named ${payload.file}` : ''}.`;
  const bytes = await downloadAttachment(files[0].id);
  const off = HDR + seq * REC;
  if (bytes.length < off + REC) return `${files[0].name} has no record ${seq}.`;
  const body = bytes.subarray(off, off + BODY);
  const r = parseBody(body, bytes.subarray(off + BODY, off + REC));
  const stored = await getResult(issue.id);
  const findings = (stored?.reasons || []).filter((x) => x.seq === seq && (x.source === files[0].name));
  return JSON.stringify({
    file: files[0].name,
    record: seq,
    type: r.name,
    detail: describe(r),
    odometerKm: r.dist_mm / 1e6,
    witnessKm: r.dist_b_mm / 1e6,
    bootId: r.boot_id,
    flags: r.flags,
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
