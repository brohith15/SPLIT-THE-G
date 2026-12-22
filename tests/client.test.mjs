import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { ago, api, joinNames, tally } from '../lib/client.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

function failing(times) {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push(options.method);
    assert.ok(options.signal, 'every request has a time limit');
    if (calls.length <= times) throw new DOMException('too slow', 'TimeoutError');
    return Response.json({ ok: true });
  };
  return calls;
}

test('a lost read is tried once more', async () => {
  const calls = failing(1);
  assert.deepEqual(await api('state'), { ok: true });
  assert.equal(calls.length, 2);
});

test('a read that keeps failing says so', async () => {
  const calls = failing(9);
  await assert.rejects(api('state'), { code: 'offline' });
  assert.equal(calls.length, 2);
});

test('posting a pint is never repeated by itself', async () => {
  const calls = failing(9);
  await assert.rejects(api('pints', { body: {} }), { code: 'timeout' });
  assert.deepEqual(calls, ['POST']);
});

test('averages ignore pints with no split, and pubs are counted once', () => {
  assert.deepEqual(tally([{ score: 90, placeId: 'a' }, { score: null, placeId: 'a' }, { score: 71, placeId: 'b' }]), { pints: 3, split: 81, pubs: 2 });
  assert.deepEqual(tally([]), { pints: 0, split: null, pubs: 0 });
});

test('names and times read naturally', () => {
  assert.equal(joinNames(['Ann']), 'Ann');
  assert.equal(joinNames(['Ann', 'Ben', 'my dad']), 'Ann, Ben and my dad');
  const now = new Date(2026, 11, 22, 21, 0).getTime();
  assert.equal(ago(now - 30000, now), 'Just now');
  assert.equal(ago(now - 10 * 60000, now), '10 min ago');
  assert.equal(ago(new Date(2026, 11, 21, 23, 30).getTime(), now), 'Yesterday');
});
