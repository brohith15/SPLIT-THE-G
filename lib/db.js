import { HttpError } from './http.js';

const schema = [
  `create table if not exists groups (
    id text primary key, name text not null, code text not null unique,
    owner_id text, created_at timestamptz not null default now())`,
  `create table if not exists members (
    id text primary key, group_id text not null references groups(id) on delete cascade,
    name text not null, pin text not null, created_at timestamptz not null default now())`,
  `create unique index if not exists members_name on members (group_id, lower(name))`,
  `create table if not exists sessions (
    token text primary key, member_id text not null references members(id) on delete cascade,
    created_at timestamptz not null default now())`,
  `create table if not exists places (
    id text primary key, group_id text not null references groups(id) on delete cascade,
    key text not null, name text not null, area text not null default '',
    lat float8, lng float8, unique (group_id, key))`,
  `create table if not exists pints (
    id text primary key, group_id text not null references groups(id) on delete cascade,
    member_id text not null references members(id) on delete cascade,
    place_id text not null references places(id),
    with_ids jsonb not null default '[]', with_other text not null default '',
    line float8, score int, drank_at timestamptz not null default now())`,
  `create index if not exists pints_group on pints (group_id, drank_at desc)`,
  `create table if not exists photos (
    pint_id text primary key references pints(id) on delete cascade, data bytea not null)`,
  `create table if not exists votes (
    pint_id text not null references pints(id) on delete cascade,
    member_id text not null references members(id) on delete cascade,
    kind text not null, primary key (pint_id, member_id))`,
  `create table if not exists throttle (
    key text primary key, count int not null, reset_at timestamptz not null)`
];

async function open() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  let query;
  if (url) {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(url);
    query = (text, params = []) => sql.query(text, params);
  } else if (process.env.VERCEL) {
    throw new HttpError(503, 'no-database', 'The database is not connected yet.');
  } else {
    // On your own computer: Postgres in a folder, nothing to install.
    const { mkdirSync } = await import('node:fs');
    const dir = process.env.LOCAL_DB_DIR || '.data/pg';
    mkdirSync(dir, { recursive: true });
    const name = '@electric-sql/pglite';
    const { PGlite } = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ name);
    const db = new PGlite(dir);
    query = async (text, params = []) => (await db.query(text, params)).rows;
  }
  // The last table in the list exists only when all the others do.
  const [{ ready }] = await query("select to_regclass('public.throttle') is not null as ready");
  if (!ready) {
    for (const statement of schema) {
      // Two first visitors can race to create the same table; the second try then finds it.
      await query(statement).catch(() => query(statement));
    }
  }
  return query;
}

// Kept on globalThis so that hot reload does not open the local database twice.
export async function q(text, params) {
  globalThis.__stgDb ??= open().catch((e) => {
    globalThis.__stgDb = undefined;
    throw e;
  });
  return (await globalThis.__stgDb)(text, params);
}
