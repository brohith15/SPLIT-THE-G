import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { q } from './db.js';
import { HttpError } from './http.js';

const derive = promisify(scrypt);
const COOKIE = 'stg';
const YEAR = 60 * 60 * 24 * 365;
const sha = (s) => createHash('sha256').update(s).digest('hex');

// No 0/O, 1/I/L: people read these out loud in pubs.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

export function checkPin(pin) {
  if (typeof pin !== 'string' || !/^\d{4,8}$/.test(pin)) {
    throw new HttpError(400, 'bad-pin', 'Use a PIN of 4 to 8 digits.');
  }
  return pin;
}

export async function hashPin(pin) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + (await derive(pin, salt, 32)).toString('hex');
}

export async function pinMatches(pin, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(Buffer.from(hash, 'hex'), await derive(pin, salt, 32));
}

export async function startSession(req, memberId) {
  const token = randomBytes(32).toString('base64url');
  await q('insert into sessions (token, member_id) values ($1, $2)', [sha(token), memberId]);
  return cookie(req, token, YEAR);
}

export function cookie(req, value, maxAge) {
  const https = (req.headers.get('x-forwarded-proto') || new URL(req.url).protocol).startsWith('https');
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${https ? '; Secure' : ''}`;
}

function tokenOf(req) {
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)stg=([\w-]+)/);
  return m ? sha(m[1]) : null;
}

export async function requireMember(req) {
  // Asked even without a cookie, so a missing database shows up before anyone fills in a form.
  const [me] = await q(
    `select m.id, m.name, m.group_id, g.owner_id from sessions s
     join members m on m.id = s.member_id join groups g on g.id = m.group_id where s.token = $1`,
    [tokenOf(req) || '']
  );
  if (!me) throw new HttpError(401, 'signed-out', 'You are signed out.');
  return me;
}

export async function endSession(req) {
  const token = tokenOf(req);
  if (token) await q('delete from sessions where token = $1', [token]);
}

export const ipKey = (req) => sha(req.headers.get('x-real-ip') || 'local').slice(0, 24);

export async function throttle(key, max, seconds, message) {
  const [row] = await q(
    `insert into throttle (key, count, reset_at) values ($1, 1, now() + make_interval(secs => $2::float8))
     on conflict (key) do update set
       count = case when throttle.reset_at < now() then 1 else throttle.count + 1 end,
       reset_at = case when throttle.reset_at < now() then excluded.reset_at else throttle.reset_at end
     returning count`,
    [key, seconds]
  );
  if (row.count > max) throw new HttpError(429, 'slow-down', message);
}

export const clearThrottle = (key) => q('delete from throttle where key = $1', [key]);
