// Demo loader: creates the six sample returns in a project the admin picks, attaches their
// evidence, fills the app's fields and enrols the demo vehicle keys. All of it is sample data.
import data from './demo/data.json';
import { pickIssueType, createIssue, addAttachment, writeFields } from './jira.js';
import { enroll } from './store.js';
import { verifyIssue } from './verify.js';

const DESCRIPTION =
  'SAMPLE DATA created by Clockproof Desk\'s demo loader. The signed history is generated in the Clockproof ' +
  'record format with a demo key; readings files use a made-up format and come from no real provider.';

export const DEMO_CASE_COUNT = data.cases.length;

// One case per call: each takes about five seconds and a Forge function has 25.
export async function loadDemoCase(projectId, index, reporterAccountId) {
  const c = data.cases[index];
  if (!c) throw new Error(`No demo case ${index}.`);
  const type = await pickIssueType(projectId);
  if (!type) throw new Error('This project has no work type the demo can use.');
  if (index === 0) {
    const at = new Date().toISOString();
    await enroll(Object.fromEntries(Object.entries(data.enrolled).map(([k, v]) => [k, { ...v, source: 'demo', enrolledAt: at }])));
  }
  const issue = await createIssue(projectId, type.id, c.summary, DESCRIPTION, reporterAccountId);
  for (const name of c.files) {
    const bytes = Uint8Array.from(Buffer.from(data.files[name], 'base64'));
    await addAttachment(issue.id, name, bytes, name.endsWith('.csv') ? 'text/csv' : 'application/octet-stream');
  }
  await writeFields(issue.id, {
    vin: c.vin,
    returnKm: c.returnKm,
    returnDate: c.returnDate,
    allowanceKm: c.allowanceKm,
    rate: Number(c.rate),
  });
  // The app's own writes do not fire its trigger (ignoreSelf), so verify directly.
  const result = await verifyIssue(issue.id, { force: true, reason: 'demo loader' });
  return { key: issue.key, expected: c.expect.verdict, verdict: result.verdict };
}
