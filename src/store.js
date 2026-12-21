// App storage (Forge KVS): the desk's registry of enrolled vehicle keys, site settings,
// and the last verification result per work item.
import { kvs, WhereConditions } from '@forge/kvs';

const ENROLLED = 'registry:enrolled';
const SETTINGS = 'settings';

export const DEFAULT_SETTINGS = { currency: 'EUR' };

export async function getSettings() {
  return { ...DEFAULT_SETTINGS, ...((await kvs.get(SETTINGS)) || {}) };
}

export async function saveSettings(s) {
  const currency = String(s.currency || 'EUR').toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error('Currency must be a three-letter code such as EUR.');
  await kvs.set(SETTINGS, { currency });
  return getSettings();
}

// enrolled: { [publicKeyHex]: { vin, anchoredSeq, anchoredHash } }
export async function getEnrolled() {
  return (await kvs.get(ENROLLED)) || {};
}

export async function setEnrolled(registry) {
  await kvs.set(ENROLLED, registry);
  return registry;
}

export async function enroll(entries) {
  const current = await getEnrolled();
  const next = { ...current, ...entries };
  await kvs.set(ENROLLED, next);
  return next;
}

export async function getResult(issueId) {
  return kvs.get(`result:${issueId}`);
}

export async function saveResult(issueId, result) {
  await kvs.set(`result:${issueId}`, result);
}

// Every stored verification result (one per work item), for the returns overview.
export async function listResults() {
  const out = [];
  let cursor;
  do {
    let q = kvs.query().where('key', WhereConditions.beginsWith('result:')).limit(100);
    if (cursor) q = q.cursor(cursor);
    const page = await q.getMany();
    for (const r of page.results) out.push({ issueId: r.key.slice('result:'.length), ...r.value });
    cursor = page.nextCursor;
  } while (cursor && out.length < 1000);
  return out;
}
