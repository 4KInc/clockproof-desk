// Clockproof record format, version 1 (docs/FORMAT.md in the Clockproof repo).
// A record is a 128-byte body followed by a 64-byte Ed25519 signature over the body.
// All integers are little-endian.

export const REC_MAGIC = 0x46525043; // "CPRF"
export const BODY = 128;
export const SIG = 64;
export const REC = BODY + SIG;
export const EXPORT_MAGIC = 'CLKPRF01';
export const HDR = 8 + 32; // magic + embedded public key

export const TYPES = {
  1: 'GENESIS', 2: 'CHECKPOINT', 3: 'GAP', 4: 'RESUME', 5: 'POWERLOSS',
  6: 'SHUTDOWN', 7: 'TAMPER_ATTEMPT', 8: 'BLOCKER_SUSPECT', 9: 'SENSOR_MISMATCH',
  10: 'CONFIG', 11: 'BOOT', 12: 'BLOCKER_CLEAR',
};
export const FLAGS_KNOWN = 0x0003;

// u64 fields are read as BigInt and converted only when they fit in a JS number.
function u64(view, off) {
  const v = view.getBigUint64(off, true);
  return v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v;
}

export function parseBody(body, sig) {
  const v = new DataView(body.buffer, body.byteOffset, BODY);
  const type = v.getUint16(6, true);
  return {
    magic: v.getUint32(0, true),
    version: v.getUint16(4, true),
    type,
    name: TYPES[type] || `?${type}`,
    seq: u64(v, 8),
    boot_id: u64(v, 16),
    mono_ns: u64(v, 24),
    ticks_a: u64(v, 32),
    ticks_b: u64(v, 40),
    dist_mm: u64(v, 48),
    dist_b_mm: u64(v, 56),
    motion_q15: v.getInt16(64, true),
    flags: v.getUint16(66, true),
    aux: v.getUint32(68, true),
    aux2: u64(v, 72),
    prev_hash: body.subarray(80, 112),
    reserved: body.subarray(112, 128),
    sig,
  };
}

const GAP_REASON = { 1: 'sampler heartbeat stale', 2: 'notary restart' };
const WRITE_PATH = { 1: 'open for write', 2: 'write', 3: 'chmod', 4: 'unlink', 5: 'rename', 6: 'devctl' };
const BLOCKER_SRC = { 1: 'A stopped, B moving', 2: 'A and B stopped, IMU moving' };

// Plain-English detail for a record, matching cp-verify.py's describe().
export function describe(r) {
  const a = r.aux;
  const a2 = Number(r.aux2);
  switch (r.name) {
    case 'GENESIS': return `calibration ${a2} µm/tick`;
    case 'CONFIG': return `calibration changed to ${a2} µm/tick`;
    case 'GAP': return `${GAP_REASON[a] ?? a}` + (a2 ? `, ${(a2 / 1e6).toFixed(1)} ms` : '');
    case 'RESUME': return `after ${GAP_REASON[a] ?? a}`;
    case 'POWERLOSS': return `previous boot ended without SHUTDOWN (last seq ${a2})`;
    case 'BOOT': return `clean start after SHUTDOWN at seq ${a2}`;
    case 'TAMPER_ATTEMPT': {
      const uid = Number(BigInt(r.aux2) & 0xffffffffn);
      const path = Number(BigInt(r.aux2) >> 32n);
      return `pid ${a} uid ${uid} tried ${WRITE_PATH[path] ?? path}: refused (EPERM)`;
    }
    case 'BLOCKER_SUSPECT': return `${BLOCKER_SRC[a] ?? a}; ≥ ${(a2 / 1000).toFixed(1)} m driven, not counted`;
    case 'BLOCKER_CLEAR': return `episode over; ${(a2 / 1000).toFixed(1)} m driven, not counted`;
    case 'SENSOR_MISMATCH': return `A and B disagree by ${(a / 10).toFixed(1)} %`;
    default: return '';
  }
}
