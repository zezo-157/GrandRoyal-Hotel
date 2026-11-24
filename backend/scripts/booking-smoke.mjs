// Bookings, discounts, payments, hold expiry. Needs: seeded DB + API running with AUTH_RATE_LIMIT=1000 (many logins).
//   npm run seed && AUTH_RATE_LIMIT=1000 npm start     (other terminal)      npm run test:booking
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { Client } = require('pg');
const B = process.env.API_URL ?? 'http://localhost:3000/api';
const DB = process.env.DATABASE_URL ?? 'postgresql://hotel:hotel@localhost:5432/hotel';
const FRONT = process.env.FRONTEND_ORIGIN ?? 'http://localhost:4200';
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? 'PASS' : 'FAIL') + '  ' + name + (cond ? '' : '  ' + extra)); };
const call = async (method, p, body, token) => {
  const r = await fetch(B + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const login = async email => (await call('POST', '/auth/login', { email, password: 'Password123!' })).json.data.accessToken;
const day = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
const db = new Client({ connectionString: DB }); await db.connect();
await db.query("DELETE FROM payment WHERE booking_id IN (SELECT booking_id FROM booking WHERE check_in_date >= now()::date)");
await db.query("DELETE FROM booking WHERE check_in_date >= now()::date");
await db.query("DELETE FROM guest WHERE email LIKE 'walkin%@test.com'");

const guest = await login('guest@x.com'), sara = await login('sara@x.com'), admin = await login('admin@x.com'), rec = await login('reception@x.com');
const rooms = (await call('GET', '/rooms')).json.data;
const std = rooms.filter(r => r.roomType.typeName !== 'Royal Presidential Suite').sort((a, b) => a.roomId - b.roomId); // pool: 15 rooms (first 5 are Standard)
const suite = rooms.find(r => r.roomType.typeName === 'Royal Presidential Suite');
const mk = (roomId, a, b, extra = {}) => ({ roomId, checkInDate: day(a), checkOutDate: day(b), guestsCount: 2, ...extra });

// ---- auth / validation
ok('booking needs login -> 401', (await call('POST', '/bookings', mk(std[0].roomId, 10, 12))).status === 401);
let r = await call('POST', '/bookings', mk(std[0].roomId, 10, 12), guest);
ok('guest creates booking -> 201 Pending, price = 2 nights x 1500', r.status === 201 && r.json.data.booking.bookingStatus === 'Pending' && r.json.data.booking.priceAtBooking === 3000 && r.json.data.paymentRequired === true, JSON.stringify(r.json)?.slice(0, 300));
const b1 = r.json.data.booking;
ok('booking has reference GR-xxxxx, currency, guest, room.roomType', /^GR-\d{5}$/.test(b1.bookingReference) && b1.currency === 'EGP' && b1.guest?.email === 'guest@x.com' && b1.room?.roomType?.typeName === 'Standard Room', JSON.stringify(b1).slice(0, 300));
ok('no password hash leaks', !JSON.stringify(r.json).includes('passwordHash') && !JSON.stringify(r.json).includes('$2'));
ok('same room, overlapping dates -> 409 ROOM_UNAVAILABLE', (r = await call('POST', '/bookings', mk(std[0].roomId, 11, 13), sara)).status === 409 && r.json.code === 'ROOM_UNAVAILABLE', JSON.stringify(r.json));
ok('back-to-back (check-in = other check-out) is allowed', (await call('POST', '/bookings', mk(std[0].roomId, 12, 14), sara)).status === 201);
ok('5 guests in a Standard room -> 422 CAPACITY_EXCEEDED', (r = await call('POST', '/bookings', mk(std[1].roomId, 10, 12, { guestsCount: 5 }), guest)).status === 422 && r.json.code === 'CAPACITY_EXCEEDED', JSON.stringify(r.json));
ok('unknown room -> 422', (await call('POST', '/bookings', mk(99999, 10, 12), guest)).status === 422);
ok('past dates -> 400', (await call('POST', '/bookings', mk(std[1].roomId, -2, 1), guest)).status === 400);
ok('extra/unknown field -> 400 (whitelist)', (await call('POST', '/bookings', { ...mk(std[1].roomId, 10, 12), priceAtBooking: 1 }, guest)).status === 400);
ok('client cannot choose guestId (ignored): booking belongs to token owner', (await call('POST', '/bookings', { ...mk(std[2].roomId, 10, 12), email: 'sara@x.com', fullName: 'Hacker X', phone: '01000000000', nationalityId: 1 }, guest)).json.data.booking.guest.email === 'guest@x.com');
await db.query("UPDATE room SET status='Maintenance' WHERE room_id=$1", [std[3].roomId]);
ok('room in Maintenance -> 422', (await call('POST', '/bookings', mk(std[3].roomId, 10, 12), guest)).status === 422);
await db.query("UPDATE room SET status='Available' WHERE room_id=$1", [std[3].roomId]);

// ---- race: 5 people book the same room at once -> exactly one wins
const tokens = [guest, sara, guest, sara, guest];
const race = await Promise.all(tokens.map(t => call('POST', '/bookings', mk(std[4].roomId, 20, 22), t)));
ok('5 simultaneous bookings of one room: exactly 1 succeeds, 4 get 409', race.filter(x => x.status === 201).length === 1 && race.filter(x => x.status === 409).length === 4, race.map(x => x.status).join());

// ---- discounts
r = await call('POST', '/discounts/validate', { code: 'welcome10', bookingAmount: 3000, checkInDate: day(10) }, guest);
ok('WELCOME10 (case-insensitive): 300 off, final 2700', r.status === 200 && r.json.data.valid && r.json.data.discountAmount === 300 && r.json.data.finalAmount === 2700, JSON.stringify(r.json));
r = await call('POST', '/discounts/validate', { code: 'NOPE', bookingAmount: 3000, checkInDate: day(10) }, guest);
ok('unknown code -> valid:false with reason (200)', r.status === 200 && r.json.data.valid === false && r.json.data.finalAmount === 3000 && !!r.json.data.reason, JSON.stringify(r.json));
ok('discount validate needs login', (await call('POST', '/discounts/validate', { code: 'WELCOME10', bookingAmount: 1, checkInDate: day(1) })).status === 401);
r = await call('POST', '/bookings', mk(std[2].roomId, 30, 32, { discountCode: 'WELCOME10' }), guest);
ok('booking with WELCOME10: price 2700, discountId set', r.status === 201 && r.json.data.booking.priceAtBooking === 2700 && r.json.data.booking.discountId > 0, JSON.stringify(r.json)?.slice(0, 200));
r = await call('POST', '/bookings', mk(std[6].roomId, 30, 32, { discountCode: 'BADCODE' }), guest);
ok('booking with bad code -> 400 INVALID_DISCOUNT, nothing created', r.status === 400 && r.json.code === 'INVALID_DISCOUNT' && (await db.query('SELECT 1 FROM booking WHERE room_id=$1', [std[6].roomId])).rowCount === 0, JSON.stringify(r.json));

// ---- reads
r = await call('GET', '/bookings/me', null, guest);
ok('GET /bookings/me: only own bookings, newest first', r.status === 200 && r.json.data.length >= 3 && r.json.data.every(b => b.guest.email === 'guest@x.com') && r.json.data[0].bookingId > r.json.data.at(-1).bookingId);
ok('GET /bookings/me for staff -> 403', (await call('GET', '/bookings/me', null, admin)).status === 403);
ok('owner reads by id', (await call('GET', `/bookings/${b1.bookingId}`, null, guest)).status === 200);
ok("other guest reads someone's booking -> 404", (await call('GET', `/bookings/${b1.bookingId}`, null, sara)).status === 404);
ok('receptionist reads any booking', (await call('GET', `/bookings/${b1.bookingId}`, null, rec)).status === 200);
for (const ref of [b1.bookingReference, b1.bookingReference.toLowerCase(), '#' + b1.bookingId, String(b1.bookingId)])
  ok(`by-reference "${ref}"`, (r = await call('GET', `/bookings/by-reference/${encodeURIComponent(ref)}`, null, guest)).status === 200 && r.json.data.bookingId === b1.bookingId);
ok('by-reference garbage -> 404', (await call('GET', '/bookings/by-reference/hello', null, guest)).status === 404);
ok('by-reference of another guest -> 404', (await call('GET', `/bookings/by-reference/${b1.bookingReference}`, null, sara)).status === 404);
ok('/bookings/abc -> 400', (await call('GET', '/bookings/abc', null, guest)).status === 400);
ok('admin list: staff only (guest 403, admin 200)', (await call('GET', '/admin/bookings', null, guest)).status === 403 && (await call('GET', '/admin/bookings', null, admin)).status === 200);

// ---- staff booking for walk-in guest
const walk = { ...mk(suite.roomId, 10, 11, { guestsCount: 4 }), fullName: 'Walk In', email: 'WalkIn1@test.com', phone: '01012345678', nationalityId: 1 };
r = await call('POST', '/bookings', walk, rec);
ok('receptionist books for new guest: guest account created', r.status === 201 && r.json.data.booking.guest.email === 'walkin1@test.com', JSON.stringify(r.json)?.slice(0, 200));
ok('staff booking without guest details -> 400', (await call('POST', '/bookings', mk(suite.roomId, 15, 16), rec)).status === 400);
r = await call('POST', '/bookings', { ...walk, ...mk(suite.roomId, 12, 13, { guestsCount: 4 }) }, admin);
ok('second booking by email reuses the same guest', r.status === 201 && (await db.query("SELECT 1 FROM guest WHERE email='walkin1@test.com'")).rowCount === 1);
ok('walk-in guest cannot log in with a guessable password', (await call('POST', '/auth/login', { email: 'walkin1@test.com', password: 'Password123!' })).status === 401);

// ---- payments
const ret = FRONT + '/booking/confirmation';
ok('payment needs login', (await call('POST', '/payments', { bookingId: b1.bookingId, method: 'card', returnUrl: ret })).status === 401);
ok("other guest cannot pay someone's booking -> 404", (await call('POST', '/payments', { bookingId: b1.bookingId, method: 'card', returnUrl: ret }, sara)).status === 404);
ok('foreign returnUrl -> 400 (open-redirect guard)', (await call('POST', '/payments', { bookingId: b1.bookingId, method: 'card', returnUrl: 'https://evil.com/x' }, guest)).status === 400);
ok('bad method -> 400', (await call('POST', '/payments', { bookingId: b1.bookingId, method: 'bitcoin', returnUrl: ret }, guest)).status === 400);
r = await call('POST', '/payments', { bookingId: b1.bookingId, method: 'card', returnUrl: ret }, guest);
const pay = r.json?.data;
ok('create payment -> 201 Pending, amount from server, checkoutUrl', r.status === 201 && pay.payment.status === 'Pending' && pay.payment.amount === 3000 && pay.payment.currency === 'EGP' && pay.checkoutUrl.includes('/payments/mock-checkout/'), JSON.stringify(r.json));
r = await call('POST', '/payments', { bookingId: b1.bookingId, method: 'wallet', returnUrl: ret }, guest);
ok('double click: same payment reused, no second charge', r.status === 201 && r.json.data.payment.paymentId === pay.payment.paymentId && (await db.query('SELECT 1 FROM payment WHERE booking_id=$1', [b1.bookingId])).rowCount === 1, JSON.stringify(r.json));
r = await call('POST', `/payments/${pay.payment.paymentId}/verify`, null, guest);
ok('verify before paying: still Pending, booking still Pending', r.status === 200 && r.json.data.payment.status === 'Pending' && (await db.query('SELECT booking_status s FROM booking WHERE booking_id=$1', [b1.bookingId])).rows[0].s === 'Pending', JSON.stringify(r.json));

const page = await fetch(pay.checkoutUrl);
const html = await page.text();
ok('checkout page renders with amount and CSP allowing the frontend', page.status === 200 && html.includes('3000.00') && (page.headers.get('content-security-policy') ?? '').includes(FRONT), page.status + ' ' + page.headers.get('content-security-policy'));
const u = new URL(pay.checkoutUrl);
ok('tampered signature -> 404', (await fetch(pay.checkoutUrl.replace(/sig=[0-9a-f]{6}/, 'sig=000000'))).status === 404);
const tampered = new URLSearchParams(u.search); tampered.set('return', 'https://evil.com');
ok('tampered return address -> 404', (await fetch(u.origin + u.pathname + '?' + tampered)).status === 404);
const form = (outcome, ret2 = u.searchParams.get('return'), sig = u.searchParams.get('sig')) => fetch(pay.checkoutUrl.split('?')[0], { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ return: ret2, sig, outcome }) });
ok('forged form (evil return) -> 404, nothing changes', (await form('pay', 'https://evil.com', u.searchParams.get('sig'))).status === 404);
let f = await form('fail');
ok('"Fail" -> 303 redirect back to frontend with paymentId', f.status === 303 && f.headers.get('location') === `${ret}?paymentId=${pay.payment.paymentId}`, f.status + ' ' + f.headers.get('location'));
r = await call('POST', `/payments/${pay.payment.paymentId}/verify`, null, guest);
ok('verify after fail -> Failed, booking stays Pending', r.json.data.payment.status === 'Failed' && (await db.query('SELECT booking_status s FROM booking WHERE booking_id=$1', [b1.bookingId])).rows[0].s === 'Pending', JSON.stringify(r.json));
r = await call('POST', '/payments', { bookingId: b1.bookingId, method: 'card', returnUrl: ret }, guest);
ok('retry after failure creates a NEW payment', r.status === 201 && r.json.data.payment.paymentId !== pay.payment.paymentId, JSON.stringify(r.json));
const pay2 = r.json.data;
const u2 = new URL(pay2.checkoutUrl);
f = await fetch(u2.origin + u2.pathname, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ return: u2.searchParams.get('return'), sig: u2.searchParams.get('sig'), outcome: 'pay' }) });
ok('"Pay" -> 303', f.status === 303);
ok("other guest cannot verify someone's payment -> 404", (await call('POST', `/payments/${pay2.payment.paymentId}/verify`, null, sara)).status === 404);
r = await call('POST', `/payments/${pay2.payment.paymentId}/verify`, null, guest);
ok('verify after pay -> Paid', r.status === 200 && r.json.data.payment.status === 'Paid', JSON.stringify(r.json));
ok('booking is now Confirmed', (await call('GET', `/bookings/${b1.bookingId}`, null, guest)).json.data.bookingStatus === 'Confirmed');
ok('verify again is idempotent', (await call('POST', `/payments/${pay2.payment.paymentId}/verify`, null, guest)).json.data.payment.status === 'Paid');
ok('GET booking includes its payments (Failed + Paid)', (await call('GET', `/bookings/${b1.bookingId}`, null, guest)).json.data.payments.map(p => p.status).join() === 'Failed,Paid');
ok('paying a Confirmed booking -> 409', (await call('POST', '/payments', { bookingId: b1.bookingId, method: 'card', returnUrl: ret }, guest)).status === 409);
ok('replaying the gateway form after Paid changes nothing', (await form('fail')).status === 303 && (await call('POST', `/payments/${pay2.payment.paymentId}/verify`, null, guest)).json.data.payment.status === 'Paid');

// ---- hold expiry (cron runs every minute)
r = await call('POST', '/bookings', mk(std[7].roomId, 40, 42), guest);
const stale = r.json.data.booking.bookingId;
await call('POST', '/payments', { bookingId: stale, method: 'card', returnUrl: ret }, guest);
await db.query("UPDATE booking SET created_at = now() - interval '45 minutes' WHERE booking_id=$1", [stale]);
r = await call('POST', '/bookings', mk(std[8].roomId, 40, 42), guest);
const paidStale = r.json.data.booking.bookingId;
const pp = (await call('POST', '/payments', { bookingId: paidStale, method: 'card', returnUrl: ret }, guest)).json.data;
await db.query("UPDATE payment SET status='Authorized' WHERE payment_id=$1", [pp.payment.paymentId]);
await db.query("UPDATE booking SET created_at = now() - interval '45 minutes' WHERE booking_id=$1", [paidStale]);
const fresh = (await call('POST', '/bookings', mk(std[9].roomId, 40, 42), guest)).json.data.booking.bookingId;
process.stdout.write('waiting for the expiry job (up to 70s)... ');
for (let i = 0; i < 14; i++) { await new Promise(s => setTimeout(s, 5000)); if ((await db.query('SELECT booking_status s FROM booking WHERE booking_id=$1', [stale])).rows[0].s === 'Cancelled') break; }
console.log('');
const st = id => db.query('SELECT booking_status s FROM booking WHERE booking_id=$1', [id]).then(x => x.rows[0].s);
ok('unpaid booking older than 30 min -> Cancelled', (await st(stale)) === 'Cancelled');
ok('its open payment attempt -> Failed', (await db.query('SELECT status FROM payment WHERE booking_id=$1', [stale])).rows[0].status === 'Failed');
ok('booking with money received (Authorized) is NOT cancelled', (await st(paidStale)) === 'Pending');
ok('fresh Pending booking is untouched', (await st(fresh)) === 'Pending');
ok('released room can be booked again', (await call('POST', '/bookings', mk(std[7].roomId, 40, 42), sara)).status === 201);
ok('paying an expired booking -> 409', (await call('POST', '/payments', { bookingId: stale, method: 'card', returnUrl: ret }, guest)).status === 409);

await db.end();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
