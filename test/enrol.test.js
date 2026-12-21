// Enrolling a real car: VIN, public key, anchor, and plain messages for malformed input.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  checkVin, parseKey, keyFromHeader, keyFingerprint, parseAnchor, anchorFromCpx,
  enrolVehicle, recordAnchor, removeVehicle, vehicleRows,
} from '../src/core/enrol.js';
import { evaluate } from '../src/core/verdict.js';

const demo = JSON.parse(readFileSync(new URL('../demo/cases.json', import.meta.url)));
const cpx = readFileSync(new URL('../demo/files/CP-DEMO-0001-history.cpx', import.meta.url));
const KEY = Buffer.from(cpx.subarray(8, 40)).toString('hex');
const AT = '2026-12-21T09:00:00.000Z';

test('VIN: 17 letters and digits, never I, O or Q', () => {
  assert.deepEqual(checkVin(' wba-3a5c5 5df58 6451 '), { vin: 'WBA3A5C55DF586451' }); // spaces and dashes are ignored
  assert.deepEqual(checkVin('WBA3A5C55DF58645'), { error: 'A VIN has 17 characters; this one has 16.' });
  assert.deepEqual(checkVin('WBA3A5C55DF586451'), { vin: 'WBA3A5C55DF586451' });
  assert.deepEqual(checkVin('wba3a5c55df586451'), { vin: 'WBA3A5C55DF586451' });
  assert.match(checkVin('WBA3A5C55DF58645O').error, /never contains I, O or Q \(found O\)/);
  assert.match(checkVin('WBA3A5C55DF5864$1').error, /only letters and digits/);
  assert.match(checkVin('').error, /Enter the vehicle's VIN/);
  for (const c of demo.cases) assert.ok(checkVin(c.vin).vin, `demo VIN ${c.vin} must be valid`);
});

test('key: 64 hex characters or base64 of 32 bytes', () => {
  assert.deepEqual(parseKey(KEY.toUpperCase()), { keyHex: KEY });
  assert.deepEqual(parseKey(Buffer.from(KEY, 'hex').toString('base64')), { keyHex: KEY });
  assert.deepEqual(parseKey(Buffer.from(KEY, 'hex').toString('base64url')), { keyHex: KEY });
  assert.match(parseKey(KEY.slice(0, 62)).error, /64 characters; this one has 62/);
  assert.match(parseKey(Buffer.alloc(16).toString('base64')).error, /decodes to 16 bytes/);
  assert.match(parseKey('not a key!').error, /not a public key/);
  assert.match(parseKey('').error, /Enter the public key/);
});

test('key from a signed history header, with a fingerprint to compare', () => {
  assert.deepEqual(keyFromHeader(cpx), { keyHex: KEY });
  assert.match(keyFromHeader(Buffer.from('date,odometer_km\n')).error, /not a Clockproof signed history/);
  const fp = keyFingerprint(KEY);
  assert.match(fp, /^([0-9a-f]{4} ){15}[0-9a-f]{4}$/);
  assert.equal(fp.replace(/ /g, ''), KEY); // the key itself, so it can be compared with the maker's
  assert.equal(keyFingerprint(KEY), fp); // the same key always shows the same fingerprint
  assert.notEqual(keyFingerprint('00'.repeat(32)), fp);
});

test('anchor typed in: record index and BLAKE2b-256 hash', () => {
  const h = 'ab'.repeat(32);
  assert.deepEqual(parseAnchor({ seq: '845', hash: h.toUpperCase() }), { anchoredSeq: 845, anchoredHash: h });
  assert.match(parseAnchor({ seq: '-1', hash: h }).error, /whole number/);
  assert.match(parseAnchor({ seq: '3.5', hash: h }).error, /whole number/);
  assert.match(parseAnchor({ seq: '10', hash: 'abc' }).error, /64 hex characters \(BLAKE2b-256\); this one has 3/);
});

test('anchor from a .cpx matches the anchor the demo registry holds', () => {
  const entry = demo.enrolled[KEY];
  const a = anchorFromCpx(cpx, { keyHex: KEY, seq: entry.anchoredSeq });
  assert.equal(a.anchoredHash, entry.anchoredHash);
  const last = anchorFromCpx(cpx);
  assert.equal(last.anchoredSeq, last.records - 1);
  assert.match(anchorFromCpx(cpx, { seq: 99999 }).error, /has records 0 to/);
  assert.match(anchorFromCpx(cpx, { keyHex: '00'.repeat(32) }).error, /different key/);
  const edited = Buffer.from(cpx);
  edited[40 + 400 * 192 + 20] ^= 1;
  assert.match(anchorFromCpx(edited).error, /does not verify \(record 400: signature invalid\)/);
});

test('enrol, anchor, list and remove a vehicle', () => {
  const vin = 'WBA3A5C55DF586451';
  const e = enrolVehicle({}, { vin, keyHex: KEY, at: AT });
  assert.deepEqual(e.registry[KEY], { vin, enrolledAt: AT, source: 'admin' });
  assert.match(enrolVehicle(e.registry, { vin: 'WBA3A5C55DF586452', keyHex: KEY, at: AT }).error, /already enrolled for WBA3A5C55DF586451/);
  assert.match(enrolVehicle({}, { vin: 'SHORT', keyHex: KEY, at: AT }).error, /17 characters/);
  const a = recordAnchor(e.registry, KEY, { seq: '845', hash: demo.enrolled[KEY].anchoredHash }, AT);
  assert.equal(a.registry[KEY].anchoredSeq, 845);
  assert.match(recordAnchor({}, KEY, { seq: 1, hash: 'ab'.repeat(32) }, AT).error, /Enrol the vehicle's key/);
  const rows = vehicleRows(a.registry);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].fingerprint, keyFingerprint(KEY));
  assert.equal(rows[0].anchoredSeq, 845);
  const r = removeVehicle(a.registry, KEY);
  assert.deepEqual(r.registry, {});
  assert.equal(r.vin, vin);
  assert.match(removeVehicle({}, KEY).error, /not enrolled/);
});

test('an admin-enrolled key settles the demo return just as the demo loader does', () => {
  const c = demo.cases.find((x) => x.key === 'settled');
  const { registry } = recordAnchor(enrolVehicle({}, { vin: c.vin, keyHex: KEY, at: AT }).registry, KEY, anchorFromCpx(cpx, { seq: 845 }), AT);
  const input = (enrolled) => ({
    vin: c.vin, returnReading: { km: c.returnKm, date: c.returnDate }, allowanceKm: c.allowanceKm, rate: c.rate,
    chains: [{ name: 'CP-DEMO-0001-history.cpx', data: cpx }], readingFiles: [], enrolled,
  });
  assert.equal(evaluate(input({})).verdict, 'CHAIN VOID'); // not enrolled: UNKNOWN KEY
  assert.equal(evaluate(input(registry)).verdict, 'SETTLED');
});
