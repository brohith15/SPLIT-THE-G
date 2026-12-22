import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { ago, api, joinNames, nights, tally } from '../lib/client.js';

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

test('a night out runs past midnight, with a shelf for each pub', () => {
  const at = (...when) => new Date(2026, 11, ...when).getTime();
  const pint = (id, placeId, when) => ({ id, placeId, place: { name: placeId }, at: when });
  const shelves = nights([
    pint(5, 'Tavern', at(20, 1, 30)), pint(4, 'Mulligans', at(20, 0, 30)), pint(3, 'Mulligans', at(19, 22)),
    pint(2, 'Mulligans', at(18, 21)), pint(1, 'Mulligans', at(5, 21))
  ], at(20, 12));
  assert.deepEqual(shelves.map((s) => [s.place, s.pints.map((p) => p.id)]), [['Tavern', [5]], ['Mulligans', [3, 4]], ['Mulligans', [2]], ['Mulligans', [1]]]);
  assert.equal(shelves[1].when, 'yesterday');
  assert.match(shelves[3].when, /5/);
  assert.deepEqual(nights([]), []);
});

test('a pub typed by hand shares a shelf with the same pub from the search', () => {
  const now = new Date(2026, 11, 19, 22).getTime();
  const pint = (id, placeId, name, lat) => ({ id, placeId, place: { name, lat }, at: now });
  assert.deepEqual(nights([pint(2, 'a', "Mulligan's", 40.7), pint(1, 'b', 'mulligans', null)], now).map((s) => s.pints.length), [2]);
  assert.equal(nights([pint(2, 'a', 'Mulligans', 40.7), pint(1, 'b', 'Mulligans', 34.1)], now).length, 2, 'two towns, two pubs');
});
