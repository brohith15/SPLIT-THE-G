import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { findPubs, pubsNear } from '../lib/pubs.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const HOBOKEN = { lat: 40.744, lng: -74.032 };
const CHARLESTON = { lat: 32.777, lng: -79.931 };
const pub = (id, name, lat, lng, state) => ({
  properties: { osm_type: 'N', osm_id: id, name, street: 'Main Street', city: 'Town', state }, geometry: { coordinates: [lng, lat] }
});
const NJ = [pub(1, "Finnegan's", 40.745, -74.033, 'New Jersey'), pub(2, 'Finnegan’s', 40.7451, -74.033, 'New Jersey'), pub(3, 'Shore Bar', 39.3, -74.5, 'NJ')];
const SC = [pub(4, "Tommy Condon's", 32.78, -79.93, 'South Carolina')];

function answer(pick) {
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(new URL(url));
    const features = pick(new URL(url));
    return features ? Response.json({ features }) : new Response('busy', { status: 503 });
  };
  return urls;
}
const byArea = (url) => (url.searchParams.get('bbox').startsWith('-75') ? NJ : SC);

test('a name search covers both states, restaurants included, without repeats', async () => {
  const urls = answer(byArea);
  const found = await findPubs('bar');
  assert.deepEqual(found.map((p) => p.name), ["Finnegan's", "Tommy Condon's", 'Shore Bar']);
  assert.equal(found[0].area, 'Main Street, Town, NJ');
  assert.equal(urls.length, 2);
  for (const url of urls) assert.ok(url.searchParams.getAll('osm_tag').includes('amenity:restaurant'));
});

test('sharing your location puts the closest first', async () => {
  answer(byArea);
  assert.equal((await findPubs('bar', CHARLESTON))[0].name, "Tommy Condon's");
  assert.equal((await findPubs('bar', HOBOKEN))[0].name, "Finnegan's");
});

test('one state failing still shows the other, and both failing is an error', async () => {
  answer((url) => (byArea(url) === NJ ? null : SC));
  assert.deepEqual((await findPubs('bar')).map((p) => p.name), ["Tommy Condon's"]);
  answer(() => null);
  await assert.rejects(findPubs('bar'));
});

test('on a trip, the search follows you', async () => {
  const urls = answer(() => [pub(9, 'The Long Hall', 53.34, -6.26, 'Leinster')]);
  assert.equal((await findPubs('long hall', { lat: 53.34, lng: -6.26 }))[0].name, 'The Long Hall');
  assert.equal(urls.length, 1);
  assert.equal(urls[0].searchParams.get('bbox'), null);
});

test('pubs near you are sorted by distance and leave restaurants out', async () => {
  const urls = answer(() => [NJ[2], NJ[0]]);
  assert.deepEqual((await pubsNear(HOBOKEN)).map((p) => p.name), ["Finnegan's", 'Shore Bar']);
  assert.ok(!urls[0].searchParams.getAll('osm_tag').includes('amenity:restaurant'));
});
