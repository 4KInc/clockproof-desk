// App storage (Forge KVS): the desk's registry of enrolled vehicle keys, site settings,
// and the last verification result per work item.
import { kvs } from '@forge/kvs';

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
