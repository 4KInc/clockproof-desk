import test from 'node:test';
import assert from 'node:assert/strict';
import { isArchived } from '../src/archived.js';

const change = (created, to) => ({ created, items: [{ field: 'softArchived', fieldId: 'softArchived', from: to === 'true' ? 'false' : 'true', to }] });

test('a work item with no archive history is not archived', () => {
  assert.equal(isArchived({ changelog: { histories: [{ created: '2026-12-18T07:00:00.000+0000', items: [{ fieldId: 'labels', to: 'x' }] }] } }), false);
  assert.equal(isArchived({}), false);
});

test('an archived work item is archived', () => {
  assert.equal(isArchived({ changelog: { histories: [change('2026-12-18T07:31:16.149+0000', 'true')] } }), true);
});

test('the latest archive change wins: archived then restored is not archived', () => {
  const histories = [change('2026-12-18T07:40:00.000+0000', 'false'), change('2026-12-18T07:31:16.149+0000', 'true')];
  assert.equal(isArchived({ changelog: { histories } }), false);
  assert.equal(isArchived({ changelog: { histories: [...histories, change('2026-12-18T08:00:00.000+0000', 'true')] } }), true);
});
