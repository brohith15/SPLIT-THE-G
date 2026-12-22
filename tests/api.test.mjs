import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';

const PORT = 4187;
const BASE = 'http://localhost:' + PORT;
const JPEG = '/9j/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAEAAQDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAf/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJMAF//Z';
const dir = mkdtempSync(join(tmpdir(), 'stg-'));
const env = { ...process.env, LOCAL_DB_DIR: dir };
delete env.DATABASE_URL;
delete env.POSTGRES_URL;
let server;

before(async () => {
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { env, stdio: 'inherit' });
  for (let i = 0; i < 100; i++) {
    if (await fetch(BASE + '/api/state').then((r) => r.status === 401, () => false)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('The server did not start. Run npm run build first.');
});

after(async () => {
  const closed = new Promise((r) => server.once('exit', r));
  server.kill();
  await closed;
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

function client(ip) {
  let cookie = '';
  return async (path, body, { method = body ? 'POST' : 'GET', headers = {} } = {}) => {
    const res = await fetch(BASE + '/api/' + path, {
      method, body: body && JSON.stringify(body), headers: { 'x-real-ip': ip, cookie, ...headers }
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const type = res.headers.get('content-type') || '';
    return { status: res.status, set, type, data: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
  };
}

const pub = { osm: 'W351409390', name: 'The Long Hall', area: "South Great George's Street, Dublin", lat: 53.3418, lng: -6.2653 };

async function twoFriends(ip) {
  const ann = client(ip);
  assert.equal((await ann('groups', { group: 'Thursday pints', name: 'Ann', pin: '4821' })).status, 201);
  const { code } = (await ann('state')).data.group;
  const ben = client(ip);
  assert.equal((await ben('join', { code: code.toLowerCase(), name: 'Ben', pin: '7731' })).status, 200);
  return { ann, ben, code };
}

// Each test makes its own group, so they can all run at once.
describe('the api', { concurrency: true }, () => {
  test('a pub typed by hand can be put on the map, once', async () => {
    const { ann, ben } = await twoFriends('ip-pin');
    await ann('pints', { place: { name: 'long hall' } });
    const [typed] = (await ann('state')).data.places;
    assert.equal(typed.lat, null);
    assert.equal((await ann(`places/${typed.id}/pin`, { name: 'No position' })).status, 400);
    const { ann: outsider } = await twoFriends('ip-pin-2');
    assert.equal((await outsider(`places/${typed.id}/pin`, pub)).status, 404);
    assert.equal((await ben(`places/${typed.id}/pin`, pub)).status, 200);
    const { places } = (await ann('state')).data;
    assert.equal(places.length, 1);
    assert.equal(places[0].name, pub.name);
    assert.equal(places[0].lat, pub.lat);
    assert.equal((await ann(`places/${typed.id}/pin`, pub)).status, 409);
    await ben('pints', { place: { name: 'the LONG hall' } });
    assert.equal((await ann('state')).data.places.length, 1, 'typing its name again finds it');
  });

  test('pinning a pub the group already has moves the pints there', async () => {
    const { ann, ben } = await twoFriends('ip-merge');
    await ann('pints', { place: { name: 'Longhall' } });
    await ben('pints', { place: pub });
    const before = (await ann('state')).data;
    const typed = before.places.find((p) => p.lat === null);
    const real = before.places.find((p) => p.lat !== null);
    assert.equal((await ann(`places/${typed.id}/pin`, pub)).data.id, real.id);
    const { places, pints } = (await ann('state')).data;
    assert.deepEqual(places.map((p) => p.id), [real.id]);
    assert.deepEqual(pints.map((p) => p.placeId), [real.id, real.id]);
  });

  test('log a split with a photo, a pub and a friend', async () => {
    const { ann, ben } = await twoFriends('ip-1');
    const benId = (await ben('state')).data.me.id;
    const made = await ann('pints', { place: pub, withIds: [benId, 'nobody'], withOther: ' My  dad ', line: 53, score: 100, photo: JPEG });
    assert.equal(made.status, 201);
    const { pints, places } = (await ben('state')).data;
    assert.equal(pints.length, 1);
    assert.equal(pints[0].score, 91, 'the server works out the score, whatever the browser says');
    assert.deepEqual(pints[0].withIds, [benId]);
    assert.equal(pints[0].withOther, 'My dad');
    assert.equal(pints[0].photo, true);
    assert.ok(Math.abs(Date.now() - pints[0].at) < 60000);
    assert.equal(places[0].lat, pub.lat);

    const photo = await ben(`pints/${made.data.id}/photo`);
    assert.equal(photo.type, 'image/webp');
    assert.equal(photo.data.subarray(8, 12).toString(), 'WEBP');
  });

  test('a pint can be counted without a photo, and the same pub is stored once', async () => {
    const { ann, ben } = await twoFriends('ip-2');
    await ann('pints', { place: pub, line: 50 });
    await ben('pints', { place: { ...pub, name: 'Renamed' } });
    await ben('pints', { place: { name: 'My kitchen' } });
    const { pints, places } = (await ann('state')).data;
    assert.equal(pints.length, 3);
    assert.ok(pints.every((p) => p.score === null && !p.photo));
    assert.deepEqual(places.map((p) => p.name).sort(), ['My kitchen', 'The Long Hall']);
  });

  test('votes: one each, changeable, never on your own', async () => {
    const { ann, ben } = await twoFriends('ip-3');
    const { id } = (await ann('pints', { place: pub, line: 50, photo: JPEG })).data;
    assert.equal((await ann(`pints/${id}/vote`, { kind: 'fair' })).status, 403);
    await ben(`pints/${id}/vote`, { kind: 'fair' });
    await ben(`pints/${id}/vote`, { kind: 'robbed' });
    assert.deepEqual((await ann('state')).data.votes.map((v) => v.kind), ['robbed']);
    await ben(`pints/${id}/vote`, { kind: null });
    assert.equal((await ann('state')).data.votes.length, 0);
    assert.equal((await ben(`pints/${id}/vote`, { kind: 'x' })).status, 400);
  });

  test('only you can remove your pint', async () => {
    const { ann, ben } = await twoFriends('ip-4');
    const { id } = (await ann('pints', { place: pub, line: 50, photo: JPEG })).data;
    assert.equal((await ben('pints/' + id, null, { method: 'DELETE' })).status, 403);
    assert.equal((await ann('pints/' + id, null, { method: 'DELETE' })).status, 200);
    assert.equal((await ann('state')).data.pints.length, 0);
    assert.equal((await ann(`pints/${id}/photo`)).status, 404);
  });

  test('other groups and strangers see nothing', async () => {
    const { ann } = await twoFriends('ip-5');
    const { id } = (await ann('pints', { place: pub, line: 50, photo: JPEG })).data;
    const eve = client('ip-6');
    assert.equal((await eve('state')).status, 401);
    assert.equal((await eve(`pints/${id}/photo`)).status, 401);
    await eve('groups', { group: 'Others', name: 'Eve', pin: '1234' });
    assert.equal((await eve(`pints/${id}/photo`)).status, 404);
    assert.equal((await eve('pints/' + id, null, { method: 'DELETE' })).status, 404);
    assert.equal((await eve('state')).data.pints.length, 0);
  });

  test('signing back in needs the PIN, and guessing is cut off', async () => {
    const { code } = await twoFriends('ip-7');
    const phone = client('ip-8');
    assert.equal((await phone('join', { code, name: 'ann', pin: '4821' })).status, 200);
    assert.equal((await phone('state')).data.me.name, 'Ann');
    assert.equal((await phone('signout', null, { method: 'POST' })).status, 200);
    assert.equal((await phone('state')).status, 401);
    const statuses = [];
    for (let i = 0; i < 9; i++) statuses.push((await phone('join', { code, name: 'Ann', pin: '0000' })).status);
    assert.deepEqual(statuses, [...Array(8).fill(403), 429]);
    assert.equal((await phone('join', { code, name: 'Ann', pin: '4821' })).status, 429);
  });

  test('only the owner can reset a PIN, which signs that person out', async () => {
    const { ann, ben, code } = await twoFriends('ip-9');
    const annId = (await ann('state')).data.me.id;
    const benId = (await ben('state')).data.me.id;
    assert.equal((await ben(`members/${annId}/reset-pin`, null, { method: 'POST' })).status, 403);
    assert.equal((await ann(`members/${benId}/reset-pin`, null, { method: 'POST' })).status, 200);
    assert.equal((await ben('state')).status, 401);
    assert.equal((await ben('join', { code, name: 'Ben', pin: '5555' })).status, 200);
    assert.equal((await ben('state')).data.me.id, benId);
  });

  test('bad input is turned away', async () => {
    const { ann } = await twoFriends('ip-10');
    const bad = async (body) => (await ann('pints', body)).status;
    assert.equal(await bad({ place: { name: ' ' } }), 400);
    assert.equal(await bad({ place: pub, photo: JPEG }), 400);
    assert.equal(await bad({ place: pub, photo: JPEG, line: 500 }), 400);
    assert.equal(await bad({ place: pub, photo: '<svg onload=alert(1)>', line: 50 }), 400);
    assert.equal(await bad({ place: pub, photo: '/9j/AAAA', line: 50 }), 400, 'looks like a JPEG but is not');
    assert.equal(await bad({ place: pub, photo: '/9j/' + 'A'.repeat(2_600_000), line: 50 }), 413);
    assert.equal((await ann('pints', { place: pub }, { headers: { origin: 'https://evil.example' } })).status, 403);
    assert.equal((await client('ip-11')('groups', { group: 'x', name: 'y', pin: '12' })).status, 400);
    assert.equal((await client('ip-11')('groups/NOPE2345')).status, 404);
    assert.equal((await ann('state')).data.pints.length, 0);
  });

  test('the session cookie is hidden from scripts', async () => {
    const { set } = await client('ip-12')('groups', { group: 'x', name: 'y', pin: '1234' });
    assert.match(set, /HttpOnly/);
    assert.match(set, /SameSite=Lax/);
    const secure = await client('ip-13')('groups', { group: 'x', name: 'y', pin: '1234' }, { headers: { 'x-forwarded-proto': 'https' } });
    assert.match(secure.set, /Secure/);
  });
});
