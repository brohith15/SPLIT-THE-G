// Pub names come from OpenStreetMap, through Photon. Both are free and need no key.
const BARS = ['pub', 'bar'];

// Where the group drinks: [west, south, east, north]. Each box takes in the big cities next door.
export const AREAS = [
  [-75.6, 38.9, -73.85, 41.4], // New Jersey, with New York City and Philadelphia
  [-83.4, 32.0, -78.5, 35.3] // South Carolina, with Charlotte and Savannah
];

const STATES = {
  'New Jersey': 'NJ', 'South Carolina': 'SC', 'New York': 'NY', Pennsylvania: 'PA', 'North Carolina': 'NC', Georgia: 'GA', Delaware: 'DE'
};

async function photon(path, kinds) {
  const tags = kinds.map((kind) => '&osm_tag=amenity:' + kind).join('');
  const res = await fetch('https://photon.komoot.io/' + path + tags, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error('search failed');
  return (await res.json()).features.map(({ properties: p, geometry }) => ({
    osm: p.osm_type + p.osm_id,
    name: p.name,
    area: [p.street, p.city || p.town || p.village || p.county, STATES[p.state] || p.state].filter(Boolean).join(', '),
    lng: geometry.coordinates[0],
    lat: geometry.coordinates[1]
  })).filter((p) => p.name);
}

function metres(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * 6371000;
}

// Some pubs are on the map twice, as a point and as a building.
const plain = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const once = (pubs) => pubs.filter((p, i) =>
  !pubs.slice(0, i).some((q) => q.osm === p.osm || (plain(q.name) === plain(p.name) && metres(p, q) < 150)));

const closest = (pubs, here) => [...pubs].sort((a, b) => metres(here, a) - metres(here, b));

// Bars and pubs only, within five miles: restaurants would crowd them out.
export const pubsNear = async (here) =>
  once(closest(await photon(`reverse?lat=${here.lat}&lon=${here.lng}&radius=8&limit=12`, BARS), here)).slice(0, 8);

// A name search takes in restaurants too, because many bar-and-grills are listed as one.
export async function findPubs(text, here) {
  const kinds = [...BARS, 'restaurant'];
  const query = `api/?q=${encodeURIComponent(text)}&limit=6`;
  const home = !here || AREAS.some(([w, s, e, n]) => here.lng >= w && here.lng <= e && here.lat >= s && here.lat <= n);
  // On a trip somewhere else, look around where they are instead.
  if (!home) return once(await photon(`${query}&lat=${here.lat}&lon=${here.lng}`, kinds));

  const tries = await Promise.allSettled(AREAS.map((box) => photon(`${query}&bbox=${box}`, kinds)));
  if (tries.every((t) => t.status === 'rejected')) throw tries[0].reason;
  const lists = tries.map((t) => t.value || []);
  // With no location to go by, take turns so neither state is buried.
  const mixed = Array.from({ length: 6 }, (_, i) => lists.map((list) => list[i])).flat().filter(Boolean);
  return once(here ? closest(mixed, here) : mixed).slice(0, 8);
}
