// Jira REST helpers. Everything here runs as the app (asApp); callers that act for a user
// must check that user's permission first with canBrowse().
import apiModule, { route } from '@forge/api';
import { isArchived } from './archived.js';

// @forge/api is CommonJS; unwrap its default export the same way under "type": "module".
const api = apiModule.default ?? apiModule;

// The app's own fields, declared in manifest.yml with jira:customField.
export const FIELD_KEYS = {
  vin: 'cp-vin',
  returnKm: 'cp-return-km',
  returnDate: 'cp-return-date',
  allowanceKm: 'cp-allowance-km',
  rate: 'cp-rate',
  verdict: 'cp-verdict',
};
export const HOLD_LABEL = 'clockproof-hold';

const jira = (path, init) => api.asApp().requestJira(path, init);

async function ok(res, what) {
  if (!res.ok) throw new Error(`${what}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res;
}

// Map module keys to Jira field ids (customfield_NNNNN). Forge custom fields appear in
// /field with a schema.custom value that ends in "/static/<module key>".
let fieldIds = null;
export async function fieldIdMap() {
  if (fieldIds) return fieldIds;
  const res = await ok(await jira(route`/rest/api/3/field`), 'list fields');
  const fields = await res.json();
  const map = {};
  for (const [name, key] of Object.entries(FIELD_KEYS)) {
    const f = fields.find((x) => typeof x.schema?.custom === 'string' && x.schema.custom.endsWith(`/static/${key}`));
    if (f) map[name] = f.id;
  }
  if (!map.verdict) throw new Error('Clockproof Desk fields are not installed on this site yet.');
  fieldIds = map;
  return map;
}

// Read what the verifier needs from one work item.
export async function readIssue(issueIdOrKey) {
  const ids = await fieldIdMap();
  const fields = ['summary', 'attachment', 'labels', 'project', ...Object.values(ids)].join(',');
  const res = await ok(await jira(route`/rest/api/3/issue/${issueIdOrKey}?fields=${fields}`), `read ${issueIdOrKey}`);
  const issue = await res.json();
  const f = issue.fields;
  const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
  return {
    id: issue.id,
    key: issue.key,
    summary: f.summary,
    projectId: f.project?.id,
    labels: f.labels || [],
    attachments: (f.attachment || []).map((a) => ({ id: a.id, name: a.filename, size: a.size, mimeType: a.mimeType })),
    vin: f[ids.vin] || null,
    returnKm: num(f[ids.returnKm]),
    returnDate: f[ids.returnDate] || null,
    allowanceKm: num(f[ids.allowanceKm]),
    rate: num(f[ids.rate]),
    verdict: f[ids.verdict] || null,
  };
}

export async function downloadAttachment(id) {
  const res = await ok(await jira(route`/rest/api/3/attachment/content/${id}`), `download attachment ${id}`);
  return new Uint8Array(await res.arrayBuffer());
}

// Apps write their own Forge fields through this endpoint, whether or not the field is on a screen.
// values: { verdict: 'SETTLED', returnKm: 48212, ... } using FIELD_KEYS names.
export async function writeFields(issueId, values) {
  const ids = await fieldIdMap();
  const updates = Object.entries(values)
    .filter(([name]) => ids[name])
    .map(([name, value]) => ({ customField: ids[name], issueIds: [Number(issueId)], value }));
  if (!updates.length) return;
  await ok(await jira(route`/rest/api/3/app/field/value`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ updates }),
  }), 'write fields');
}

export async function setHoldLabel(issue, hold) {
  const has = issue.labels.includes(HOLD_LABEL);
  if (has === hold) return;
  await ok(await jira(route`/rest/api/3/issue/${issue.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ update: { labels: [hold ? { add: HOLD_LABEL } : { remove: HOLD_LABEL }] } }),
  }), 'update label');
}

// Permission checks for the acting user. Forge apps cannot check other users' permissions
// as the app, so these ask Jira as the user (asUser), which applies the user's own access.
export async function canBrowse(issueIdOrKey) {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueIdOrKey}?fields=summary`);
    return res.ok;
  } catch (e) {
    console.log('asUser check failed', e.message);
    return false;
  }
}

// Whether the current user may edit this work item (checked as the user, before the app writes).
export async function canEdit(issueId) {
  try {
    const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?issueId=${issueId}&permissions=EDIT_ISSUES`);
    if (!res.ok) return false;
    return Boolean((await res.json()).permissions?.EDIT_ISSUES?.havePermission);
  } catch (e) {
    console.log('asUser edit check failed', e.message);
    return false;
  }
}

export async function isSiteAdmin() {
  const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
  if (!res.ok) return false;
  return Boolean((await res.json()).permissions?.ADMINISTER?.havePermission);
}

// --- used by the demo loader ---

export async function listProjects() {
  const res = await ok(await jira(route`/rest/api/3/project/search?maxResults=100&orderBy=name`), 'list projects');
  return (await res.json()).values.map((p) => ({ id: p.id, key: p.key, name: p.name, type: p.projectTypeKey }));
}

export async function pickIssueType(projectId) {
  const res = await ok(await jira(route`/rest/api/3/issuetype/project?projectId=${projectId}`), 'list work types');
  const types = (await res.json()).filter((t) => !t.subtask);
  const prefer = ['Task', 'Service request', '[System] Service request', 'Request'];
  return prefer.map((n) => types.find((t) => t.name === n)).find(Boolean) || types[0];
}

// reporterAccountId: the person loading the demo, so the tickets read as theirs (and Teamwork
// Graph links them to that person). If the project's create screen has no reporter field,
// the ticket is created without it.
export async function createIssue(projectId, issueTypeId, summary, descriptionText, reporterAccountId) {
  const fields = {
    project: { id: projectId },
    issuetype: { id: issueTypeId },
    summary,
    description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: descriptionText }] }] },
  };
  const post = (f) => jira(route`/rest/api/3/issue`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: f }) });
  let res = reporterAccountId ? await post({ ...fields, reporter: { id: reporterAccountId } }) : await post(fields);
  if (!res.ok && reporterAccountId) {
    console.log('create with reporter failed, retrying without', res.status);
    res = await post(fields);
  }
  await ok(res, 'create work item');
  return res.json();
}

export async function addAttachment(issueIdOrKey, fileName, bytes, mimeType = 'application/octet-stream') {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: mimeType }), fileName);
  await ok(await jira(route`/rest/api/3/issue/${issueIdOrKey}/attachments`, {
    method: 'POST',
    headers: { 'X-Atlassian-Token': 'no-check' },
    body: form,
  }), `attach ${fileName}`);
}

// The checked work items this user can see, fetched by id as the user (a JQL search can miss
// items the index has not caught up with). Items the user cannot see, deleted items and
// archived items are left out; archiving shows only in the history, so it is fetched too.
export async function visibleReturns(issueIds) {
  const out = {};
  for (let k = 0; k < issueIds.length; k += 100) {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/bulkfetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ issueIdsOrKeys: issueIds.slice(k, k + 100), fields: ['summary', 'status'], expand: ['changelog'] }),
    });
    await ok(res, 'fetch returns');
    const page = await res.json();
    for (const i of page.issues || []) if (!isArchived(i)) out[i.id] = { key: i.key, summary: i.fields.summary, status: i.fields.status?.name || '' };
  }
  return out;
}
