// Unit tests that need no database: run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpError, toCsv } from '../http.ts';
import { ACTION_KEYS, MODULE_KEYS, MODULES } from '../permissions.ts';
import { cleanFields, getResource, newCode } from '../resources.ts';

test('there are 17 modules and every action belongs to its module', () => {
  assert.equal(MODULES.length, 17);
  assert.equal(new Set(MODULE_KEYS).size, MODULE_KEYS.length);
  assert.equal(new Set(ACTION_KEYS).size, ACTION_KEYS.length);
  for (const m of MODULES) for (const a of m.actions) assert.ok(a.key.startsWith(m.key + '.'), a.key);
});

test('codes have the prefix and 10 characters', () => {
  assert.match(newCode('EPA'), /^EPA-[A-Z0-9]{10}$/);
});

test('district fields are validated and normalised', () => {
  const r = getResource('districts');
  const ok = cleanFields(r, { name: ' Balaka ', code: 'blk', vote: '901', region_id: '6ceb6fbe-6379-4183-b226-2ad4d0a8eaac' });
  assert.deepEqual(ok, { name: 'Balaka', code: 'BLK', vote: '901', region_id: '6ceb6fbe-6379-4183-b226-2ad4d0a8eaac' });
  assert.throws(() => cleanFields(r, { name: '', code: '12' }), (e: unknown) => {
    assert.ok(e instanceof HttpError);
    assert.equal(e.status, 422);
    assert.ok(e.fields?.name && e.fields?.code && e.fields?.region_id);
    return true;
  });
});

test('season end date cannot be before the start date', () => {
  const r = getResource('seasons');
  assert.throws(() => cleanFields(r, { name: '2027/28', year: 2027, start_date: '2027-10-01', end_date: '2027-09-01', status: 'planned' }), HttpError);
});

test('a package needs at least one valid input', () => {
  const r = getResource('packages');
  const base = { name: 'P', season_id: '6ceb6fbe-6379-4183-b226-2ad4d0a8eaac', package_type: 'combo', status: 'active' };
  assert.throws(() => cleanFields(r, { ...base, items: [] }), HttpError);
  assert.throws(() => cleanFields(r, { ...base, items: [{ input_name: 'UREA', item_kind: 'fertilizer', quantity: 0 }] }), HttpError);
  assert.ok(cleanFields(r, { ...base, items: [{ input_name: 'UREA', item_kind: 'fertilizer', quantity: 50 }] }));
});

test('CSV export escapes quotes and blocks spreadsheet formulas', () => {
  const csv = toCsv([{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], [{ a: 'Say "hi", ok', b: '=HYPERLINK("x")' }]);
  assert.equal(csv, 'A,B\r\n"Say ""hi"", ok","\'=HYPERLINK(""x"")"');
});
