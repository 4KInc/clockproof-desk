// Enrolling a real car: its VIN, the Ed25519 public key its signed history is checked against,
// and a registry anchor (a record index and that record's BLAKE2b-256 hash). Pure checks with
// plain messages; the admin page stores what passes. No I/O.
import { embeddedKeyOf, verifyChain, ChainError } from './chain.js';

// 17 characters, letters and digits, never I, O or Q (ISO 3779).
export function checkVin(text) {
  const vin = String(text ?? '').trim().toUpperCase().replace(/[\s-]/g, '');
  if (!vin) return { error: 'Enter the vehicle\'s VIN.' };
  if (vin.length !== 17) return { error: `A VIN has 17 characters; this one has ${vin.length}.` };
  const bad = [...new Set(vin.replace(/[A-HJ-NPR-Z0-9]/g, ''))];
  if (bad.length) {
    const ioq = bad.filter((c) => 'IOQ'.includes(c));
    return { error: ioq.length ? `A VIN never contains I, O or Q (found ${ioq.join(', ')}). Check for a 1 or a 0.` : `A VIN has only letters and digits (found ${bad.join(' ')}).` };
  }
  return { vin };
}

const HEX64 = /^[0-9a-f]{64}$/;

// An Ed25519 public key as 64 hex characters or base64 (32 bytes). Returns { keyHex } or { error }.
export function parseKey(text) {
  const s = String(text ?? '').trim().replace(/\s+/g, '');
  if (!s) return { error: 'Enter the public key (64 hex characters, or base64).' };
  if (HEX64.test(s.toLowerCase())) return { keyHex: s.toLowerCase() };
  if (/^[0-9a-fA-F]+$/.test(s)) return { error: `A hex key has 64 characters; this one has ${s.length}.` };
  if (/^[A-Za-z0-9+/_-]+={0,2}$/.test(s)) {
    const bytes = Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    if (bytes.length === 32) return { keyHex: bytes.toString('hex') };
    return { error: `That base64 decodes to ${bytes.length} bytes; an Ed25519 public key is 32.` };
  }
  return { error: 'That is not a public key: use 64 hex characters or base64.' };
}

// The key in a signed history's header. bytes: the .cpx file.
export function keyFromHeader(bytes) {
  const keyHex = embeddedKeyOf(bytes);
  return keyHex ? { keyHex } : { error: 'That file is not a Clockproof signed history (no CLKPRF01 header).' };
}

// The key as an admin compares it with the one the car's maker or telematics provider gives:
// all 64 hex digits in groups of four. The findings name a key by its first four groups.
export function keyFingerprint(keyHex) {
  return String(keyHex).toLowerCase().match(/.{4}/g).join(' ');
}

// An anchor typed in: the record index and the BLAKE2b-256 hash of that record's body.
export function parseAnchor({ seq, hash }) {
  const t = String(seq ?? '').trim();
  if (!/^\d+$/.test(t)) return { error: 'The record index is a whole number, 0 or more.' };
  const n = Number(t);
  if (!Number.isSafeInteger(n)) return { error: 'That record index is too large.' };
  const h = String(hash ?? '').trim().toLowerCase().replace(/\s+/g, '');
  if (!HEX64.test(h)) return { error: `The record hash is 64 hex characters (BLAKE2b-256)${h ? `; this one has ${h.length}` : ''}.` };
  return { anchoredSeq: n, anchoredHash: h };
}

// An anchor taken from a .cpx the admin trusts: verify the file with its own key, then take the
// given record (or the last). Only as trustworthy as the file it came from.
export function anchorFromCpx(bytes, { keyHex, seq } = {}) {
  const head = keyFromHeader(bytes);
  if (head.error) return head;
  if (keyHex && head.keyHex !== keyHex) return { error: 'That file is signed with a different key from the one enrolled for this vehicle.' };
  let records;
  try {
    ({ records } = verifyChain(bytes, Buffer.from(head.keyHex, 'hex')));
  } catch (e) {
    if (e instanceof ChainError) return { error: `That file does not verify (${e.message}), so it cannot give an anchor.` };
    throw e;
  }
  const n = seq === undefined || seq === null || seq === '' ? records.length - 1 : Number(seq);
  if (!Number.isInteger(n) || n < 0 || n >= records.length) return { error: `That file has records 0 to ${records.length - 1}.` };
  return { keyHex: head.keyHex, anchoredSeq: n, anchoredHash: records[n].hash, records: records.length };
}

// Add or replace a vehicle's key in the registry ({ [keyHex]: { vin, anchoredSeq, anchoredHash, ... } }).
// A key belongs to one vehicle; enrolling the same key again for the same vehicle keeps its anchor.
export function enrolVehicle(registry, { vin, keyHex, at }) {
  const v = checkVin(vin);
  if (v.error) return v;
  const k = parseKey(keyHex);
  if (k.error) return k;
  const existing = registry[k.keyHex];
  if (existing && existing.vin && existing.vin !== v.vin) {
    return { error: `That key is already enrolled for ${existing.vin}. Remove it there first.` };
  }
  const entry = { ...(existing || {}), vin: v.vin, enrolledAt: existing?.enrolledAt || at, source: existing?.source || 'admin' };
  return { registry: { ...registry, [k.keyHex]: entry }, keyHex: k.keyHex, vin: v.vin };
}

// Record an anchor against an enrolled key.
export function recordAnchor(registry, keyHex, anchor, at) {
  const entry = registry[keyHex];
  if (!entry) return { error: 'Enrol the vehicle\'s key before recording an anchor.' };
  const a = parseAnchor({ seq: anchor.anchoredSeq ?? anchor.seq, hash: anchor.anchoredHash ?? anchor.hash });
  if (a.error) return a;
  return { registry: { ...registry, [keyHex]: { ...entry, ...a, anchoredAt: at } }, vin: entry.vin };
}

export function removeVehicle(registry, keyHex) {
  if (!registry[keyHex]) return { error: 'That key is not enrolled.' };
  const { [keyHex]: gone, ...rest } = registry;
  return { registry: rest, vin: gone.vin };
}

// The registry as the Vehicles tab lists it.
export function vehicleRows(registry) {
  return Object.entries(registry || {})
    .map(([keyHex, e]) => ({
      keyHex, vin: e.vin || null, fingerprint: keyFingerprint(keyHex),
      anchoredSeq: Number.isInteger(e.anchoredSeq) ? e.anchoredSeq : null,
      anchoredHash: e.anchoredHash || null, enrolledAt: e.enrolledAt || null,
      source: e.source || 'demo',
    }))
    .sort((a, b) => String(a.vin).localeCompare(String(b.vin)) || a.keyHex.localeCompare(b.keyHex));
}
