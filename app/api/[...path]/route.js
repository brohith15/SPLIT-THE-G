import { randomUUID } from 'node:crypto';
import { q } from '../../../lib/db.js';
import { HttpError, text } from '../../../lib/http.js';
import { isWebp, toWebp } from '../../../lib/photo.js';
import { scoreFor } from '../../../lib/score.js';
import {
  checkPin, clearThrottle, cookie, endSession, hashPin, ipKey, newCode, pinMatches,
  requireMember, startSession, throttle
} from '../../../lib/auth.js';

export const dynamic = 'force-dynamic';

const HOUR = 3600;
const MAX_BODY = 2_500_000;
const TOO_MANY = 'Too many tries. Wait a while, then try again.';

const json = (data, init) => Response.json(data, init);

async function body(req) {
  const raw = await req.text();
  if (raw.length > MAX_BODY) throw new HttpError(413, 'too-big', 'That photo is too big.');
  try {
    const data = JSON.parse(raw);
    if (data && typeof data === 'object') return data;
  } catch {}
  throw new HttpError(400, 'bad-request', 'That request did not make sense.');
}

async function createGroup(req) {
  const data = await body(req);
  const groupName = text(data.group, 40, 'The group name');
  const name = text(data.name, 24, 'Your name');
  const pin = checkPin(data.pin);
  await throttle(`create:${ipKey(req)}`, 5, HOUR, TOO_MANY);
  const groupId = randomUUID();
  const memberId = randomUUID();
  await q('insert into groups (id, name, code, owner_id) values ($1, $2, $3, $4)', [groupId, groupName, newCode(), memberId]);
  await q('insert into members (id, group_id, name, pin) values ($1, $2, $3, $4)', [memberId, groupId, name, await hashPin(pin)]);
  return json({ ok: true }, { status: 201, headers: { 'Set-Cookie': await startSession(req, memberId) } });
}

async function findGroup(req, code) {
  await throttle(`code:${ipKey(req)}`, 60, HOUR, TOO_MANY);
  const [group] = await q('select id, name from groups where code = $1', [String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')]);
  if (!group) throw new HttpError(404, 'no-group', 'No group has that code. Check it with whoever invited you.');
  return group;
}

// Joining and signing back in are the same form: a name nobody has yet joins, a known name needs its PIN.
async function join(req) {
  const data = await body(req);
  const name = text(data.name, 24, 'Your name');
  const pin = checkPin(data.pin);
  const group = await findGroup(req, data.code);
  const [known] = await q('select id, pin from members where group_id = $1 and lower(name) = lower($2)', [group.id, name]);
  let id = known?.id;
  if (!known) {
    const [{ n }] = await q('select count(*)::int as n from members where group_id = $1', [group.id]);
    if (n >= 50) throw new HttpError(403, 'full', 'This group is full (50 people).');
    id = randomUUID();
    await q('insert into members (id, group_id, name, pin) values ($1, $2, $3, $4)', [id, group.id, name, await hashPin(pin)]);
  } else if (known.pin === '') {
    // The group's owner reset this PIN, so the next one entered becomes the new PIN.
    await q('update members set pin = $1 where id = $2', [await hashPin(pin), id]);
  } else {
    await throttle(`pin:${id}`, 8, HOUR, TOO_MANY);
    if (!(await pinMatches(pin, known.pin))) {
      throw new HttpError(403, 'wrong-pin', `${name} is already in this group. If that's you, check your PIN. If not, pick another name.`);
    }
    await clearThrottle(`pin:${id}`);
  }
  return json({ ok: true }, { headers: { 'Set-Cookie': await startSession(req, id) } });
}

async function state(req) {
  const me = await requireMember(req);
  const g = [me.group_id];
  const [[group], members, places, pints, votes] = await Promise.all([
    q('select name, code, owner_id as "ownerId" from groups where id = $1', g),
    q('select id, name from members where group_id = $1 order by created_at', g),
    q('select id, name, area, lat, lng from places where group_id = $1', g),
    q(
      `select p.id, p.member_id as "memberId", p.place_id as "placeId", p.with_ids as "withIds",
         p.with_other as "withOther", p.line, p.score, (extract(epoch from p.drank_at) * 1000)::float8 as at,
         exists (select 1 from photos f where f.pint_id = p.id) as photo
       from pints p where p.group_id = $1 order by p.drank_at desc limit 5000`, g),
    q('select v.pint_id as "pintId", v.member_id as "memberId", v.kind from votes v join pints p on p.id = v.pint_id where p.group_id = $1', g)
  ]);
  return json({ me: { id: me.id, name: me.name }, group, members, places, pints, votes }, { headers: { 'Cache-Control': 'no-store' } });
}

function coordinate(value, limit) {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
}

async function placeFor(groupId, place) {
  if (place?.id) {
    const [found] = await q('select id from places where id = $1 and group_id = $2', [String(place.id), groupId]);
    if (found) return found.id;
  }
  const name = text(place?.name, 80, 'The place');
  const osm = typeof place.osm === 'string' && /^[NWR]\d{1,15}$/.test(place.osm) ? place.osm : null;
  const area = typeof place.area === 'string' ? place.area.trim().slice(0, 120) : '';
  const lat = coordinate(place.lat, 90);
  const lng = coordinate(place.lng, 180);
  const pinned = lat !== null && lng !== null;
  if (!osm && !pinned) {
    // Typed by hand: if the group has one pub of that name on the map already, it is that one.
    const known = await q('select id from places where group_id = $1 and lower(name) = lower($2) and lat is not null limit 2', [groupId, name]);
    if (known.length === 1) return known[0].id;
  }
  const [row] = await q(
    `insert into places (id, group_id, key, name, area, lat, lng) values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (group_id, key) do update set lat = coalesce(places.lat, excluded.lat), lng = coalesce(places.lng, excluded.lng) returning id`,
    [randomUUID(), groupId, osm || 'name:' + name.toLowerCase(), name, area, pinned ? lat : null, pinned ? lng : null]
  );
  return row.id;
}

async function addPint(req) {
  const me = await requireMember(req);
  const data = await body(req);
  await throttle(`pint:${me.id}`, 40, 24 * HOUR, 'That is 40 pints logged in a day. Try again tomorrow.');

  let photo = null;
  let line = null;
  if (data.photo) {
    photo = String(data.photo);
    line = data.line;
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(photo) || !photo.startsWith('/9j/')) {
      throw new HttpError(400, 'bad-photo', 'That photo could not be read.');
    }
    if (typeof line !== 'number' || !(line >= 0 && line <= 100)) {
      throw new HttpError(400, 'no-line', 'Mark where the black starts first.');
    }
    photo = (await toWebp(Buffer.from(photo, 'base64'))).toString('base64');
  }

  const members = new Set((await q('select id from members where group_id = $1', [me.group_id])).map((m) => m.id));
  const withIds = [...new Set(Array.isArray(data.withIds) ? data.withIds : [])].filter((id) => id !== me.id && members.has(id));
  const withOther = typeof data.withOther === 'string' ? data.withOther.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  const placeId = await placeFor(me.group_id, data.place);

  const id = randomUUID();
  const insert = `insert into pints (id, group_id, member_id, place_id, with_ids, with_other, line, score)
    values ($1, $2, $3, $4, $5::jsonb, $6, $7::float8, $8::int)`;
  const values = [id, me.group_id, me.id, placeId, JSON.stringify(withIds), withOther, line, line === null ? null : scoreFor(line)];
  if (photo) {
    // One statement, so a pint can never be saved without its photo.
    await q(`with p as (${insert} returning id) insert into photos (pint_id, data) select id, decode($9, 'base64') from p`, [...values, photo]);
  } else {
    await q(insert, values);
  }
  return json({ id }, { status: 201 });
}

// Puts a pub that was typed by hand on the map. Anyone in the group can, but only while it has no pin.
async function pinPlace(req, id) {
  const me = await requireMember(req);
  const data = await body(req);
  const [place] = await q('select id, lat from places where id = $1 and group_id = $2', [id, me.group_id]);
  if (!place) throw new HttpError(404, 'no-place', 'That pub is gone.');
  if (place.lat !== null) throw new HttpError(409, 'pinned', 'That pub is on the map already.');
  const osm = typeof data.osm === 'string' && /^[NWR]\d{1,15}$/.test(data.osm) ? data.osm : null;
  const lat = coordinate(data.lat, 90);
  const lng = coordinate(data.lng, 180);
  if (!osm || lat === null || lng === null) throw new HttpError(400, 'bad-place', 'Pick the pub from the list.');
  const name = text(data.name, 80, 'The place');
  const area = typeof data.area === 'string' ? data.area.trim().slice(0, 120) : '';
  const [same] = await q('select id from places where group_id = $1 and key = $2', [me.group_id, osm]);
  if (same) {
    // The group already has this pub, so its pints move there. One statement, so none can be lost.
    await q(`with moved as (update pints set place_id = $1 where place_id = $2 returning id)
      delete from places where id = $2 and (select count(*) from moved) >= 0`, [same.id, id]);
  } else {
    await q('update places set key = $1, name = $2, area = $3, lat = $4, lng = $5 where id = $6', [osm, name, area, lat, lng, id]);
  }
  return json({ id: same?.id ?? id });
}

async function pintInGroup(id, groupId) {
  const [pint] = await q('select id, member_id, score from pints where id = $1 and group_id = $2', [id, groupId]);
  if (!pint) throw new HttpError(404, 'no-pint', 'That pint is gone.');
  return pint;
}

async function photo(req, id) {
  const me = await requireMember(req);
  await pintInGroup(id, me.group_id);
  const [row] = await q(`select encode(data, 'base64') as data from photos where pint_id = $1`, [id]);
  if (!row) throw new HttpError(404, 'no-photo', 'That pint has no photo.');
  let image = Buffer.from(row.data, 'base64');
  if (!isWebp(image)) {
    // Saved before photos were stored as WebP: shrink it the first time someone looks at it.
    image = await toWebp(image);
    await q(`update photos set data = decode($2, 'base64') where pint_id = $1`, [id, image.toString('base64')]);
  }
  return new Response(image, {
    headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=31536000, immutable' }
  });
}

async function removePint(req, id) {
  const me = await requireMember(req);
  const pint = await pintInGroup(id, me.group_id);
  if (pint.member_id !== me.id) throw new HttpError(403, 'not-yours', 'You can only remove your own pints.');
  await q('delete from pints where id = $1', [id]);
  return json({ ok: true });
}

async function vote(req, id) {
  const me = await requireMember(req);
  const { kind } = await body(req);
  const pint = await pintInGroup(id, me.group_id);
  if (pint.member_id === me.id) throw new HttpError(403, 'own-pint', "You can't vote on your own split.");
  if (kind === null) {
    await q('delete from votes where pint_id = $1 and member_id = $2', [id, me.id]);
  } else if (kind === 'fair' || kind === 'robbed') {
    await q(
      `insert into votes (pint_id, member_id, kind) values ($1, $2, $3)
       on conflict (pint_id, member_id) do update set kind = excluded.kind`, [id, me.id, kind]);
  } else {
    throw new HttpError(400, 'bad-vote', 'Vote fair or robbed.');
  }
  return json({ ok: true });
}

async function resetPin(req, memberId) {
  const me = await requireMember(req);
  if (me.owner_id !== me.id) throw new HttpError(403, 'not-owner', 'Only the person who started the group can reset a PIN.');
  const rows = await q(`update members set pin = '' where id = $1 and group_id = $2 returning id`, [memberId, me.group_id]);
  if (!rows.length) throw new HttpError(404, 'no-member', 'That person is not in this group.');
  // Whoever had the old PIN is signed out, except the owner who is doing this.
  if (memberId !== me.id) await q('delete from sessions where member_id = $1', [memberId]);
  await clearThrottle(`pin:${memberId}`);
  return json({ ok: true });
}

async function route(req, path) {
  const [a, b, c] = path;
  const is = (method, length) => req.method === method && path.length === length;
  if (is('GET', 1) && a === 'state') return state(req);
  if (is('POST', 1) && a === 'groups') return createGroup(req);
  if (is('GET', 2) && a === 'groups') return json({ name: (await findGroup(req, b)).name });
  if (is('POST', 1) && a === 'join') return join(req);
  if (is('POST', 1) && a === 'signout') {
    await endSession(req);
    return json({ ok: true }, { headers: { 'Set-Cookie': cookie(req, '', 0) } });
  }
  if (is('POST', 1) && a === 'pints') return addPint(req);
  if (is('DELETE', 2) && a === 'pints') return removePint(req, b);
  if (is('GET', 3) && a === 'pints' && c === 'photo') return photo(req, b);
  if (is('POST', 3) && a === 'pints' && c === 'vote') return vote(req, b);
  if (is('POST', 3) && a === 'places' && c === 'pin') return pinPlace(req, b);
  if (is('POST', 3) && a === 'members' && c === 'reset-pin') return resetPin(req, b);
  throw new HttpError(404, 'not-found', 'Nothing here.');
}

async function handle(req, ctx) {
  try {
    const origin = req.headers.get('origin');
    if (req.method !== 'GET' && origin && new URL(origin).host !== req.headers.get('host')) {
      throw new HttpError(403, 'wrong-site', 'That request came from another site.');
    }
    return await route(req, (await ctx.params).path);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.code, message: e.message }, { status: e.status });
    console.error(e);
    return json({ error: 'server', message: 'Something broke on our side. Try again in a minute.' }, { status: 500 });
  }
}

export { handle as GET, handle as POST, handle as DELETE };
