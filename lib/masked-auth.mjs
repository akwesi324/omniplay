// Masked Group sign-in: invite-only accounts, scrypt passwords, server-side sessions in an HttpOnly cookie.
// Framework-free. Each app passes its own database query function. © Masked Group 2026. All rights reserved.
//
//   const auth = makeAuth({ q: (text, params) => rows, signupCode: process.env.SIGNUP_CODE, app: 'lull' });
//   await auth.handle('signin', { username, password }, { cookie, ip })  -> { status, body, cookie? }
//   await auth.user(cookieHeader)                                         -> { id, username } | null
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);
const COOKIE = 'mg_session', DAYS = 30;
const SCHEMA = [
  `create table if not exists masked_users (id text primary key, username text not null unique, pass_hash text not null, created_at timestamptz not null default now())`,
  `create table if not exists masked_sessions (token_hash text primary key, user_id text not null references masked_users on delete cascade, expires_at timestamptz not null)`,
  `create table if not exists masked_limits (key text primary key, n int not null, resets_at timestamptz not null)`,
];
class Refuse extends Error { constructor(status, message) { super(message); this.status = status; } }
const no = (status, message) => { throw new Refuse(status, message); };
const sha = s => createHash('sha256').update(s).digest('hex');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const N = 16384, R = 8, P = 1, LEN = 64;

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, LEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`;
}
async function checkPassword(password, stored) {
  const [kind, n, r, p, salt, key] = String(stored).split('$');
  if (kind !== 'scrypt') return false;
  const want = Buffer.from(key, 'base64');
  const got = await scrypt(password.normalize('NFKC'), Buffer.from(salt, 'base64'), want.length, { N: +n, r: +r, p: +p, maxmem: 64 * 1024 * 1024 });
  return timingSafeEqual(got, want);
}
// A real hash to compare against when the name doesn't exist, so a wrong name takes as long as a wrong password.
let dummy = null;

export function makeAuth({ q, signupCode, app = 'app', secure = true }) {
  let ready = null;
  // Two first requests can race to create the same table; Postgres then reports a duplicate, which is harmless.
  const setup = () => (ready ??= (async () => { for (const s of SCHEMA) { try { await q(s, []); } catch (e) { if (e?.code !== '23505' && e?.code !== '42P07') throw e; } } })().catch(e => { ready = null; throw e; }));

  async function limit(key, max, seconds) {
    const [r] = await q(`insert into masked_limits (key, n, resets_at) values ($1, 1, now() + $2 * interval '1 second')
      on conflict (key) do update set n = case when masked_limits.resets_at < now() then 1 else masked_limits.n + 1 end,
      resets_at = case when masked_limits.resets_at < now() then excluded.resets_at else masked_limits.resets_at end returning n`, [sha(`${app}:${key}`), seconds]);
    if (r.n > max) no(429, 'Too many tries. Wait a few minutes, then try again.');
  }
  const cookieFor = (token, age) => `${COOKIE}=${token}; Path=/; HttpOnly;${secure ? ' Secure;' : ''} SameSite=Strict; Max-Age=${age}`;
  async function startSession(userId) {
    const token = randomBytes(32).toString('base64url');
    await q(`insert into masked_sessions (token_hash, user_id, expires_at) values ($1, $2, now() + $3 * interval '1 day')`, [sha(token), userId, DAYS]);
    if (Math.random() < .05) await q('delete from masked_sessions where expires_at < now()', []);
    return cookieFor(token, DAYS * 86400);
  }
  const tokenFrom = cookie => new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{43})`).exec(cookie || '')?.[1];

  async function user(cookie) {
    const token = tokenFrom(cookie); if (!token) return null;
    await setup();
    const [u] = await q(`select u.id, u.username from masked_sessions s join masked_users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()`, [sha(token)]);
    return u ?? null;
  }

  const name = v => { const s = String(v ?? '').trim().toLowerCase(); if (!/^[a-z0-9_.-]{3,32}$/.test(s)) no(400, 'Pick a name of 3 to 32 letters, numbers, dots, dashes or underscores.'); return s; };
  const pass = v => { const s = String(v ?? ''); if (s.length < 10) no(400, 'Use a password of at least 10 characters.'); if (s.length > 200) no(400, 'That password is too long.'); return s; };

  const calls = {
    async join({ code, username, password }, c) {
      await limit('join:' + c.ip, 10, 3600);
      if (!signupCode) no(403, 'New accounts are closed right now.');
      if (!same(String(code ?? '').trim(), signupCode.trim())) no(403, 'That invite code does not work.');
      const u = name(username), p = pass(password);
      if ((await q('select 1 from masked_users where username = $1', [u])).length) no(409, 'That name is taken. Try another.');
      const id = randomBytes(12).toString('base64url');
      await q('insert into masked_users (id, username, pass_hash) values ($1, $2, $3)', [id, u, await hashPassword(p)]);
      c.cookie = await startSession(id); return { user: { id, username: u } };
    },
    async signin({ username, password }, c) {
      const u = String(username ?? '').trim().toLowerCase();
      await limit('signin:' + c.ip, 30, 900); await limit('signin:' + u, 10, 900);
      const [row] = await q('select id, username, pass_hash from masked_users where username = $1', [u]);
      dummy ??= await hashPassword('masked-group-dummy-password');
      const ok = await checkPassword(String(password ?? ''), row?.pass_hash ?? dummy);
      if (!row || !ok) no(401, 'That name and password do not match.');
      c.cookie = await startSession(row.id); return { user: { id: row.id, username: row.username } };
    },
    async signout(_b, c) { const t = tokenFrom(c.cookieIn); if (t) await q('delete from masked_sessions where token_hash = $1', [sha(t)]); c.cookie = cookieFor('', 0); return {}; },
    async me(_b, c) { return { user: await user(c.cookieIn) }; },
  };

  /** One entry point for /api/auth?call=NAME (POST, JSON). */
  async function handle(call, body, { cookie = '', ip = 'unknown' } = {}) {
    const c = { ip, cookieIn: cookie };
    try {
      if (!Object.hasOwn(calls, call)) no(404, 'Not found.');
      await setup();
      return { status: 200, body: await calls[call](body && typeof body === 'object' ? body : {}, c), cookie: c.cookie };
    } catch (e) {
      if (e instanceof Refuse) return { status: e.status, body: { error: e.message } };
      console.error('auth', call, e?.code ?? '', e?.message);
      return { status: 500, body: { error: 'Something went wrong on our side. Try again in a moment.' } };
    }
  }
  return { handle, user };
}

/** For a Web-standard handler (Vercel functions, Next route handlers): POST /api/auth?call=signin */
export async function webHandler(auth, request) {
  const head = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== request.headers.get('host')) return new Response('{"error":"Not allowed."}', { status: 403, headers: head });
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return new Response('{"error":"That request was not understood."}', { status: 415, headers: head });
  let body; try { const t = await request.text(); if (t.length > 10000) throw 0; body = JSON.parse(t || '{}'); } catch { return new Response('{"error":"That request was not understood."}', { status: 400, headers: head }); }
  const call = new URL(request.url).searchParams.get('call') ?? '';
  const ip = request.headers.get('x-real-ip') || (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  const r = await auth.handle(call, body, { cookie: request.headers.get('cookie') ?? '', ip });
  if (r.cookie) head['set-cookie'] = r.cookie;
  return new Response(JSON.stringify(r.body), { status: r.status, headers: head });
}
