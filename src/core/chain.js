// Chain verifier: an independent JavaScript port of cp-verify.py (Clockproof format v1).
// It must agree with the Python verifier on every golden vector in test/vectors.
import { createPublicKey, verify as edVerify } from 'node:crypto';
import { blake2b } from '@noble/hashes/blake2.js';
import { BODY, REC, HDR, EXPORT_MAGIC, REC_MAGIC, TYPES, FLAGS_KNOWN, parseBody } from './record.js';

export class ChainError extends Error {
  constructor(index, msg) {
    super(`record ${index}: ${msg}`);
    this.index = index;
    this.detail = msg;
  }
}

// DER prefix for a raw 32-byte Ed25519 public key (SubjectPublicKeyInfo).
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export function ed25519Key(raw32) {
  return createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(raw32)]), format: 'der', type: 'spki' });
}

export function recordHash(body) {
  return blake2b(body, { dkLen: 32 });
}

const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const isZero = (a) => a.every((x) => x === 0);
const hex = (a) => Buffer.from(a).toString('hex');

// Return { records, warnings, embeddedKey }. Throw ChainError at the first bad record.
// `trustedKey` is the 32-byte key the caller trusts; the embedded key is only compared.
export function verifyChain(data, trustedKey) {
  data = data instanceof Uint8Array ? data : new Uint8Array(data);
  const warnings = [];
  if (data.length < HDR || Buffer.from(data.subarray(0, 8)).toString('latin1') !== EXPORT_MAGIC) {
    throw new ChainError(-1, 'not a Clockproof export (bad magic)');
  }
  const embeddedKey = data.slice(8, HDR);
  if (!eq(embeddedKey, trustedKey)) {
    warnings.push('embedded public key differs from the trusted key; using the trusted key');
  }
  const payload = data.subarray(HDR);
  if (payload.length % REC) {
    throw new ChainError(Math.floor(payload.length / REC), `trailing ${payload.length % REC} bytes (partial record)`);
  }
  if (!payload.length) throw new ChainError(0, 'chain is empty');

  const key = ed25519Key(trustedKey);
  const records = [];
  let prev = null;
  let prevHash = new Uint8Array(32);
  const n = payload.length / REC;
  for (let i = 0; i < n; i++) {
    const raw = payload.subarray(i * REC, (i + 1) * REC);
    const body = raw.subarray(0, BODY);
    const sig = raw.subarray(BODY);
    const r = parseBody(body, sig);
    if (r.magic !== REC_MAGIC || r.version !== 1) throw new ChainError(i, 'bad magic or version');
    if (!isZero(r.reserved)) throw new ChainError(i, 'reserved bytes not zero');
    if (!(r.type in TYPES)) throw new ChainError(i, `unknown record type ${r.type}`);
    if (r.flags & ~FLAGS_KNOWN) throw new ChainError(i, `unknown flag bits 0x${r.flags.toString(16).padStart(4, '0')}`);
    if (r.seq !== i) throw new ChainError(i, `seq is ${r.seq}, expected ${i}`);
    if (!eq(r.prev_hash, prevHash)) throw new ChainError(i, 'prev_hash does not match the previous record (chain broken)');
    if (!edVerify(null, body, key, sig)) throw new ChainError(i, 'signature invalid');
    if (i === 0) {
      if (r.type !== 1 || r.boot_id !== 1) throw new ChainError(i, 'first record must be GENESIS with boot_id 1');
    } else {
      if (r.type === 1) throw new ChainError(i, 'second GENESIS');
      if (r.dist_mm < prev.dist_mm) throw new ChainError(i, `odometer went backwards: ${prev.dist_mm} mm -> ${r.dist_mm} mm`);
      if (r.dist_b_mm < prev.dist_b_mm) throw new ChainError(i, 'witness distance went backwards');
      if (r.boot_id !== prev.boot_id) {
        if (r.boot_id !== prev.boot_id + 1) throw new ChainError(i, `boot_id jumped ${prev.boot_id} -> ${r.boot_id}`);
        const want = prev.name === 'SHUTDOWN' ? 'BOOT' : 'POWERLOSS';
        if (r.name !== want) throw new ChainError(i, `new boot starts with ${r.name}, expected ${want}`);
        if (r.aux2 !== prev.seq) throw new ChainError(i, `${r.name} points at seq ${r.aux2}, previous record is ${prev.seq}`);
      } else {
        if (r.name === 'BOOT' || r.name === 'POWERLOSS') throw new ChainError(i, `${r.name} without a new boot_id`);
        for (const f of ['mono_ns', 'ticks_a', 'ticks_b']) {
          if (r[f] < prev[f]) throw new ChainError(i, `${f} went backwards within boot ${r.boot_id}`);
        }
      }
    }
    prevHash = recordHash(body);
    r.hash = hex(prevHash);
    records.push(r);
    prev = r;
  }
  return { records, warnings, embeddedKey: hex(embeddedKey) };
}

// Read the embedded key without verifying anything (used to look up enrolment).
export function embeddedKeyOf(data) {
  data = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (data.length < HDR || Buffer.from(data.subarray(0, 8)).toString('latin1') !== EXPORT_MAGIC) return null;
  return hex(data.subarray(8, HDR));
}

export function isChainExport(data) {
  return embeddedKeyOf(data) !== null;
}
