// The JavaScript verifier must agree with Clockproof's cp-verify.py on every golden vector.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifyChain, ChainError } from '../src/core/chain.js';
import { describe as describeRecord } from '../src/core/record.js';

const dir = new URL('./vectors/', import.meta.url);
const { trusted_key, cases } = JSON.parse(readFileSync(new URL('expected.json', dir)));
const key = Buffer.from(trusted_key, 'hex');

for (const [name, want] of Object.entries(cases)) {
  test(`vector ${name}`, () => {
    const data = readFileSync(new URL(`${name}.bin`, dir));
    if (want.ok) {
      const { records, warnings } = verifyChain(data, key);
      assert.equal(records.length, want.records);
      assert.deepEqual(warnings, want.warnings);
      const last = records.at(-1);
      assert.equal(last.dist_mm / 1e6, want.km);
      assert.equal(last.dist_b_mm / 1e6, want.km_b);
      const events = records
        .filter((r) => !['CHECKPOINT'].includes(r.name))
        .map((r) => [r.seq, r.name, describeRecord(r)]);
      assert.deepEqual(events, want.events);
    } else {
      assert.throws(() => verifyChain(data, key), (e) => {
        assert.ok(e instanceof ChainError);
        assert.equal(e.index, want.bad_index);
        assert.equal(e.message, want.error);
        return true;
      });
    }
  });
}
