export async function api(path, options = {}, retry = true) {
  const method = options.method || (options.body ? 'POST' : 'GET');
  const reading = method === 'GET';
  let res;
  try {
    // Pub signal drops requests without saying so. Give up instead of waiting forever.
    res = await fetch('/api/' + path, {
      method,
      headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(reading ? 8000 : 45000)
    });
  } catch (e) {
    // Only reads are tried again: a pint that seemed lost may still have been saved.
    if (reading && retry) return api(path, options, false);
    if (e.name === 'TimeoutError' && !reading) {
      throw Object.assign(new Error('No reply yet. Check your latest pints before you try again.'), { code: 'timeout' });
    }
    throw Object.assign(new Error("Can't get through. Check your signal and try again."), { code: 'offline' });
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

const plain = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
// A pub typed by hand has no map position, so it counts as the pub of that name someone else picked.
const samePub = (a, b) => a.placeId === b.placeId
  || (plain(a.place.name) === plain(b.place.name) && (a.place.lat == null || b.place.lat == null));

// Groups pints, newest first, into nights out. A night runs until 5 am, and each pub gets its own.
export function nights(pints, now = Date.now()) {
  const evening = (at) => new Date(at - 5 * 3600000).setHours(0, 0, 0, 0);
  const found = [];
  for (const p of pints) {
    const day = evening(p.at);
    let night = found.find((n) => n.day === day && n.pints.some((other) => samePub(p, other)));
    if (!night) {
      const days = Math.round((evening(now) - day) / 86400000);
      const d = new Date(day);
      const when = days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? d.toLocaleDateString([], { weekday: 'long' })
        : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric' });
      night = { key: `${day} ${p.placeId}`, day, place: p.place.name, when, pints: [] };
      found.push(night);
    }
    night.pints.unshift(p); // the first pint of the night stands on the left
  }
  return found;
}
