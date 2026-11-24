// Quick check of the auth endpoints. Needs the API running with a seeded DB:  npm run seed && npm start  (then in another terminal)  npm run test:auth
// Start the API with AUTH_RATE_LIMIT=1000 or the login-rate limiter (10/min) will stop the test.
import { createRequire } from 'node:module';
const { Client } = createRequire(import.meta.url)('pg');
const B = 'http://localhost:3000/api';
// repeatable: remove the guests this script registers
{ const db = new Client({ connectionString: process.env.DATABASE_URL ?? 'postgresql://hotel:hotel@localhost:5432/hotel' }); await db.connect(); await db.query("DELETE FROM refresh_token WHERE guest_id IN (SELECT guest_id FROM guest WHERE email IN ('test.user@example.com','a@b.com'))"); await db.query("DELETE FROM guest WHERE email IN ('test.user@example.com','a@b.com')"); await db.end(); }
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? 'PASS' : 'FAIL') + '  ' + name + (cond ? '' : '  ' + extra)); };
const call = async (path, { method = 'POST', body, cookie, token } = {}) => {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let json; try { json = JSON.parse(text); } catch {}
  const sc = r.headers.get('set-cookie') || '';
  return { status: r.status, json, setCookie: sc, cookie: (sc.match(/grh_refresh=([^;]*)/) || [])[1] };
};
const good = { fullName: 'Test User', email: 'Test.User@Example.com ', phone: '+20 100 000 0000', password: 'LongPassword1!', nationalityId: 1 };

let r = await call('/auth/register', { body: good });
ok('register -> 201', r.status === 201, JSON.stringify(r.json));
ok('register returns accessToken + guest role', r.json?.data?.accessToken && r.json.data.user.roles[0] === 'Guest' && r.json.data.user.email === 'test.user@example.com', JSON.stringify(r.json));
ok('refresh cookie is HttpOnly, path /api/auth', /HttpOnly/i.test(r.setCookie) && /Path=\/api\/auth/.test(r.setCookie) && /SameSite=Lax/i.test(r.setCookie), r.setCookie);
ok('no password/hash in response', !JSON.stringify(r.json).toLowerCase().includes('password'));
ok('refresh token NOT in JSON body', !JSON.stringify(r.json).includes(r.cookie));

r = await call('/auth/register', { body: good });
ok('duplicate email -> 409 EMAIL_TAKEN', r.status === 409 && r.json.code === 'EMAIL_TAKEN', JSON.stringify(r.json));
r = await call('/auth/register', { body: { ...good, email: 'a@b.com', password: 'short' } });
ok('weak password -> 400 with details', r.status === 400 && r.json.code === 'VALIDATION_ERROR' && Array.isArray(r.json.details), JSON.stringify(r.json));
r = await call('/auth/register', { body: { ...good, email: 'c@d.com', nationalityId: 999 } });
ok('unknown nationality -> 400', r.status === 400, JSON.stringify(r.json));
r = await call('/auth/register', { body: { ...good, email: 'e@f.com', role: 'Admin' } });
ok('extra field "role" rejected (cannot self-promote)', r.status === 400, JSON.stringify(r.json));

// login
r = await call('/auth/login', { body: { email: 'admin@x.com', password: 'Password123!' } });
ok('admin login -> 200, role Admin', r.status === 200 && r.json.data.user.roles[0] === 'Admin', JSON.stringify(r.json));
const adminToken = r.json?.data?.accessToken; let adminCookie = r.cookie;
r = await call('/auth/login', { body: { email: 'guest@x.com', password: 'Password123!' } });
ok('guest login -> 200, role Guest', r.status === 200 && r.json.data.user.roles[0] === 'Guest');
r = await call('/auth/login', { body: { email: 'reception@x.com', password: 'Password123!' } });
ok('receptionist login -> Receptionist', r.json?.data?.user?.roles?.[0] === 'Receptionist');
r = await call('/auth/login', { body: { email: 'housekeeping@x.com', password: 'Password123!' } });
ok('housekeeping login -> Housekeeping', r.json?.data?.user?.roles?.[0] === 'Housekeeping');
const wrongPw = await call('/auth/login', { body: { email: 'admin@x.com', password: 'wrong-password' } });
const wrongEmail = await call('/auth/login', { body: { email: 'nobody@x.com', password: 'wrong-password' } });
ok('wrong password -> 401', wrongPw.status === 401 && wrongPw.json.code === 'INVALID_CREDENTIALS');
ok('unknown email -> identical 401 (no account enumeration)', wrongEmail.status === 401 && wrongEmail.json.message === wrongPw.json.message);
ok('email is case-insensitive', (await call('/auth/login', { body: { email: 'ADMIN@X.COM', password: 'Password123!' } })).status === 200);

// protected route
r = await call('/auth/me', { method: 'GET' });
ok('/auth/me without token -> 401', r.status === 401 && r.json.code === 'UNAUTHORIZED', JSON.stringify(r.json));
r = await call('/auth/me', { method: 'GET', token: 'garbage.token.here' });
ok('/auth/me with bad token -> 401', r.status === 401);
r = await call('/auth/me', { method: 'GET', token: adminToken });
ok('/auth/me with token -> admin', r.status === 200 && r.json.data.email === 'admin@x.com');
ok('/health is public', (await call('/health', { method: 'GET' })).status === 200);

// refresh rotation
r = await call('/auth/refresh', { cookie: `grh_refresh=${adminCookie}` });
ok('refresh -> 200 + new cookie', r.status === 200 && r.cookie && r.cookie !== adminCookie, JSON.stringify(r.json));
const newCookie = r.cookie;
r = await call('/auth/refresh', { cookie: `grh_refresh=${adminCookie}` });
ok('OLD cookie rejected after rotation -> 401', r.status === 401, JSON.stringify(r.json));
r = await call('/auth/refresh', { cookie: `grh_refresh=${newCookie}` });
ok('new cookie still works (reuse inside 10s grace does not log the user out)', r.status === 200, JSON.stringify(r.json));
r = await call('/auth/refresh', {});
ok('refresh without cookie -> 401', r.status === 401);
r = await call('/auth/refresh', { cookie: 'grh_refresh=made-up-value' });
ok('refresh with fake cookie -> 401', r.status === 401);

// parallel refresh: only one wins
const login = await call('/auth/login', { body: { email: 'guest@x.com', password: 'Password123!' } });
const [p1, p2] = await Promise.all([call('/auth/refresh', { cookie: `grh_refresh=${login.cookie}` }), call('/auth/refresh', { cookie: `grh_refresh=${login.cookie}` })]);
ok('two parallel refreshes with the same cookie: exactly one succeeds', [p1.status, p2.status].sort().join() === '200,401', `${p1.status},${p2.status}`);

// logout
const l2 = await call('/auth/login', { body: { email: 'guest@x.com', password: 'Password123!' } });
r = await call('/auth/logout', { cookie: `grh_refresh=${l2.cookie}` });
ok('logout -> 204 and clears cookie', r.status === 204 && /grh_refresh=;/.test(r.setCookie), r.setCookie);
r = await call('/auth/refresh', { cookie: `grh_refresh=${l2.cookie}` });
ok('cookie dead after logout', r.status === 401);
ok('logout without cookie is harmless -> 204', (await call('/auth/logout', {})).status === 204);

// forgot password
const f1 = await call('/auth/forgot-password', { body: { email: 'guest@x.com' } });
const f2 = await call('/auth/forgot-password', { body: { email: 'ghost@x.com' } });
ok('forgot-password -> 202 for real AND fake email (identical)', f1.status === 202 && f2.status === 202 && (f1.json === undefined) === (f2.json === undefined));
ok('forgot-password bad email -> 400', (await call('/auth/forgot-password', { body: { email: 'nope' } })).status === 400);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
