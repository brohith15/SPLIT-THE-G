export async function api(path, options = {}) {
  let res;
  try {
    res = await fetch('/api/' + path, {
      method: options.method || (options.body ? 'POST' : 'GET'),
      headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
  } catch {
    throw Object.assign(new Error("You're offline. Check your signal and try again."), { code: 'offline' });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || 'Something broke. Try again in a minute.'), { code: data.error });
  return data;
}

export function joinNames(names) {
  return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names.at(-1);
}

export function ago(at, now = Date.now()) {
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 2) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const day = (t) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((day(now) - day(at)) / 86400000);
  const d = new Date(at);
  if (days === 0) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (days === 1) return 'Yesterday';
  if (days < 7) return d.toLocaleDateString([], { weekday: 'long' });
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric' });
}

export const thisMonth = () => new Date().toLocaleDateString([], { month: 'long' });

export function sinceMonthStart(pints) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return pints.filter((p) => p.at >= start);
}

export function tally(pints) {
  const scored = pints.filter((p) => p.score !== null);
  return {
    pints: pints.length,
    split: scored.length ? Math.round(scored.reduce((sum, p) => sum + p.score, 0) / scored.length) : null,
    pubs: new Set(pints.map((p) => p.placeId)).size
  };
}

// Pub names come from OpenStreetMap, through Photon. Both are free and need no key.
async function photon(path) {
  const res = await fetch(`https://photon.komoot.io/${path}&osm_tag=amenity:pub&osm_tag=amenity:bar`);
  if (!res.ok) throw new Error('search failed');
  const seen = new Set();
  return (await res.json()).features
    .map(({ properties: p, geometry }) => ({
      osm: p.osm_type + p.osm_id,
      name: p.name,
      area: [p.street, p.city || p.town || p.village || p.county].filter(Boolean).join(', '),
      lng: geometry.coordinates[0],
      lat: geometry.coordinates[1]
    }))
    .filter((p) => p.name && !seen.has(p.osm) && seen.add(p.osm));
}

export const pubsNear = ({ lat, lng }) => photon(`reverse?lat=${lat}&lon=${lng}&radius=1&limit=8`);
export const findPubs = (text, near) =>
  photon(`api/?q=${encodeURIComponent(text)}&limit=6${near ? `&lat=${near.lat}&lon=${near.lng}` : ''}`);
