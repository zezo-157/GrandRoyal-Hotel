// Service requests + feedback. Needs: seeded DB + API running with AUTH_RATE_LIMIT=1000.   npm run test:services
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { Client } = require('pg');
const B = process.env.API_URL ?? 'http://localhost:3000/api';
const DB = process.env.DATABASE_URL ?? 'postgresql://hotel:hotel@localhost:5432/hotel';
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? 'PASS' : 'FAIL') + '  ' + name + (cond ? '' : '  ' + extra)); };
const call = async (method, p, body, token) => {
  const r = await fetch(B + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const login = async email => { const r = (await call('POST', '/auth/login', { email, password: 'Password123!' })).json.data; return { t: r.accessToken, id: r.user.guestId }; };
const day = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
const db = new Client({ connectionString: DB }); await db.connect();
for (const t of ['feedback', 'service_request', 'cleaning_task', 'maintenance_issue', 'invoice', 'refund', 'payment', 'booking']) await db.query('DELETE FROM ' + t);
await db.query("UPDATE room SET status='Available'");
await db.query("DELETE FROM staff WHERE email LIKE '%@svc.test'");
await db.query(`INSERT INTO staff (full_name,email,phone,password_hash,role,employment_status) SELECT 'gen','gen@svc.test','01000000000',password_hash,'Staff','Active' FROM staff WHERE email='housekeeping@x.com'`);
await db.query(`INSERT INTO staff (full_name,email,phone,password_hash,role,employment_status) SELECT 'off','off@svc.test','01000000000',password_hash,'Staff','Inactive' FROM staff WHERE email='housekeeping@x.com'`);
const gu = await login('guest@x.com'), sara = await login('sara@x.com'), rc = await login('reception@x.com'), ad = await login('admin@x.com'), hk = await login('housekeeping@x.com'), gen = await login('gen@svc.test');
const off = (await db.query("SELECT staff_id FROM staff WHERE email='off@svc.test'")).rows[0].staff_id;
const rooms = (await call('GET', '/rooms')).json.data.sort((a, b) => a.roomId - b.roomId);
const ret = 'http://localhost:4200/booking-details';
async function booking(room, a, b, tok = gu.t, finalStatus) {
  const bk = (await call('POST', '/bookings', { roomId: room.roomId, checkInDate: day(a), checkOutDate: day(b), guestsCount: 2 }, tok)).json.data.booking;
  const c = (await call('POST', '/payments', { bookingId: bk.bookingId, method: 'card', returnUrl: ret }, tok)).json.data; const u = new URL(c.checkoutUrl);
  await fetch(u.origin + u.pathname, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ return: u.searchParams.get('return'), sig: u.searchParams.get('sig'), outcome: 'pay' }) });
  await call('POST', `/payments/${c.payment.paymentId}/verify`, null, tok);
  if (finalStatus) await db.query('UPDATE booking SET booking_status=$2 WHERE booking_id=$1', [bk.bookingId, finalStatus]);
  return bk;
}
const active = await booking(rooms[0], 2, 4);
const inHouse = await booking(rooms[1], 3, 5, gu.t, 'CheckedIn');
const done = await booking(rooms[2], 6, 8, gu.t, 'CheckedOut');
const pend = (await call('POST', '/bookings', { roomId: rooms[3].roomId, checkInDate: day(10), checkOutDate: day(12), guestsCount: 2 }, gu.t)).json.data.booking;
const saraDone = await booking(rooms[4], 6, 8, sara.t, 'CheckedOut');
const req = (o, tok = gu.t) => call('POST', '/service-requests', { bookingReference: active.bookingReference, requestType: 'laundry', description: 'Please pick up my laundry', ...o }, tok);

// ================= service requests: create
ok('create needs login; staff 403', (await call('POST', '/service-requests', {})).status === 401 && (await req({}, rc.t)).status === 403);
ok('bad type / short description / missing reference -> 400', (await req({ requestType: 'massage' })).status === 400 && (await req({ description: 'x' })).status === 400 && (await call('POST', '/service-requests', { requestType: 'laundry', description: 'something' }, gu.t)).status === 400);
ok('extra field (status) -> 400', (await req({ status: 'Completed' })).status === 400);
ok("someone else's booking -> 404", (await req({ bookingReference: saraDone.bookingReference })).status === 404);
ok('unknown/garbage reference -> 404', (await req({ bookingReference: 'GR-99999' })).status === 404 && (await req({ bookingReference: 'hello' })).status === 404);
ok('unpaid (Pending) booking -> 422 BOOKING_NOT_ACTIVE', (await req({ bookingReference: pend.bookingReference })).status === 422);
ok('completed stay -> 422', (await req({ bookingReference: done.bookingReference })).status === 422);
let r = await req({});
const q1 = r.json?.data;
ok('confirmed booking: 201 Pending, unassigned, with room + guest', r.status === 201 && q1.status === 'Pending' && q1.assignedStaffId === null && q1.bookingId === active.bookingId && q1.guestId === gu.id && q1.room?.roomNumber === rooms[0].roomNumber && q1.guest?.email === 'guest@x.com', JSON.stringify(r.json)?.slice(0, 300));
ok('no password hash leaks', !JSON.stringify(r.json).includes('passwordHash'));
ok('reference forms accepted (#id, lowercase)', (await req({ bookingReference: '#' + inHouse.bookingId, requestType: 'room-service' })).status === 201 && (await req({ bookingReference: inHouse.bookingReference.toLowerCase(), requestType: 'concierge' })).status === 201);
for (let i = 0; i < 8; i++) await req({ bookingReference: inHouse.bookingReference });
ok('11th open request on one booking -> 409 TOO_MANY_OPEN_REQUESTS', (r = await req({ bookingReference: inHouse.bookingReference })).status === 409 && r.json.code === 'TOO_MANY_OPEN_REQUESTS', JSON.stringify(r.json));

// ================= lists
r = await call('GET', '/service-requests/me', null, gu.t);
ok('me: own requests only, newest first', r.status === 200 && r.json.data.length === 11 && r.json.data.every(x => x.guestId === gu.id) && r.json.data[0].requestId > r.json.data.at(-1).requestId, `${r.json?.data?.length}`);
ok("other guest's list is empty", (await call('GET', '/service-requests/me', null, sara.t)).json.data.length === 0);
ok('staff cannot use /me (403); guest cannot use assigned-to-me / admin list (403)', (await call('GET', '/service-requests/me', null, rc.t)).status === 403 && (await call('GET', '/service-requests/assigned-to-me', null, gu.t)).status === 403 && (await call('GET', '/admin/service-requests', null, gu.t)).status === 403);
ok('admin list: reception + admin see all, housekeeping 403', (await call('GET', '/admin/service-requests', null, rc.t)).json.data.length === 11 && (await call('GET', '/admin/service-requests', null, ad.t)).status === 200 && (await call('GET', '/admin/service-requests', null, hk.t)).status === 403);
ok('assigned-to-me empty before assignment', (await call('GET', '/service-requests/assigned-to-me', null, hk.t)).json.data.length === 0);

// ================= update
const patch = (id, o, tok = rc.t) => call('PATCH', `/service-requests/${id}`, o, tok);
ok('guest cannot patch -> 403; bad status -> 400; unknown -> 404', (await patch(q1.requestId, { status: 'Completed' }, gu.t)).status === 403 && (await patch(q1.requestId, { status: 'Done' })).status === 400 && (await patch(99999, { status: 'Completed' })).status === 404);
ok('Assigned without assignee -> 422', (await patch(q1.requestId, { status: 'Assigned' })).status === 422);
ok('assign to inactive staff -> 422; to unknown -> 422', (await patch(q1.requestId, { status: 'Assigned', assignedStaffId: off })).status === 422 && (await patch(q1.requestId, { status: 'Assigned', assignedStaffId: 99999 })).status === 422);
r = await patch(q1.requestId, { status: 'Assigned', assignedStaffId: hk.id });
ok('reception assigns to housekeeping staff', r.status === 200 && r.json.data.status === 'Assigned' && r.json.data.assignedStaffId === hk.id, JSON.stringify(r.json));
ok('assignee sees it in assigned-to-me', (await call('GET', '/service-requests/assigned-to-me', null, hk.t)).json.data.map(x => x.requestId).join() === String(q1.requestId));
ok('another staff member cannot touch it -> 404', (await patch(q1.requestId, { status: 'InProgress' }, gen.t)).status === 404);
ok('assignee cannot reassign -> 403, cannot cancel -> 403', (await patch(q1.requestId, { status: 'Assigned', assignedStaffId: gen.id }, hk.t)).status === 403 && (await patch(q1.requestId, { status: 'Cancelled' }, hk.t)).status === 403);
ok('assignee starts work (InProgress) keeping the assignment', (r = await patch(q1.requestId, { status: 'InProgress' }, hk.t)).status === 200 && r.json.data.status === 'InProgress' && r.json.data.assignedStaffId === hk.id, JSON.stringify(r.json));
ok('assignee completes it', (r = await patch(q1.requestId, { status: 'Completed' }, hk.t)).status === 200 && r.json.data.status === 'Completed');
ok('Completed is final (409)', (await patch(q1.requestId, { status: 'InProgress' })).status === 409);
const q2 = (await req({ requestType: 'maintenance', description: 'The shower is cold' })).json.data;
ok('Pending + assignee in one call becomes Assigned', (r = await patch(q2.requestId, { status: 'Pending', assignedStaffId: gen.id })).status === 200 && r.json.data.status === 'Assigned', JSON.stringify(r.json));
ok('unassign (null) with Pending', (r = await patch(q2.requestId, { status: 'Pending', assignedStaffId: null })).status === 200 && r.json.data.assignedStaffId === null && r.json.data.status === 'Pending', JSON.stringify(r.json));
ok('reception cancels a request', (await patch(q2.requestId, { status: 'Cancelled' })).json.data.status === 'Cancelled');
ok('guest sees the new statuses', (await call('GET', '/service-requests/me', null, gu.t)).json.data.find(x => x.requestId === q1.requestId).status === 'Completed');

// ================= feedback
const fb = (o, tok = gu.t) => call('POST', '/feedback', { bookingReference: done.bookingReference, rating: 5, comments: 'Wonderful stay\n\nLovely staff', ...o }, tok);
ok('feedback needs login; staff 403', (await call('POST', '/feedback', {})).status === 401 && (await fb({}, rc.t)).status === 403);
ok('rating 0 / 6 / 3.5 / text -> 400; empty comment -> 400', (await fb({ rating: 0 })).status === 400 && (await fb({ rating: 6 })).status === 400 && (await fb({ rating: 3.5 })).status === 400 && (await fb({ rating: 'five' })).status === 400 && (await fb({ comments: '' })).status === 400);
ok("someone else's stay -> 403", (await fb({ bookingReference: saraDone.bookingReference })).status === 403);
ok('stay not completed yet (Confirmed / CheckedIn / Pending) -> 403', (await fb({ bookingReference: active.bookingReference })).status === 403 && (await fb({ bookingReference: inHouse.bookingReference })).status === 403 && (await fb({ bookingReference: pend.bookingReference })).status === 403);
ok('unknown reference -> 403 (same answer, no probing)', (await fb({ bookingReference: 'GR-99999' })).status === 403);
r = await fb({});
ok('completed stay: 201 with rating and comments', r.status === 201 && r.json.data.rating === 5 && r.json.data.bookingId === done.bookingId && r.json.data.guestId === gu.id && r.json.data.comments.includes('Wonderful'), JSON.stringify(r.json));
ok('second review of the same stay -> 409', (r = await fb({ rating: 1 })).status === 409 && r.json.code === 'FEEDBACK_ALREADY_SUBMITTED', JSON.stringify(r.json));
const race = await Promise.all([1, 2, 3].map(() => fb({ bookingReference: saraDone.bookingReference, rating: 4 }, sara.t)));
ok('3 simultaneous reviews: exactly one stored', race.filter(x => x.status === 201).length === 1 && race.filter(x => x.status === 409).length === 2 && (await db.query('SELECT 1 FROM feedback WHERE booking_id=$1', [saraDone.bookingId])).rowCount === 1, race.map(x => x.status).join());
ok('text is stored as-is, never executed (HTML kept literal)', (await db.query("SELECT comments FROM feedback WHERE booking_id=$1", [done.bookingId])).rows[0].comments === 'Wonderful stay\n\nLovely staff');
ok('admin/feedback: reception + admin see 2; guest 403', (await call('GET', '/admin/feedback', null, rc.t)).json.data.length === 2 && (await call('GET', '/admin/feedback', null, ad.t)).status === 200 && (await call('GET', '/admin/feedback', null, gu.t)).status === 403);

await db.query("DELETE FROM service_request WHERE 1=1"); await db.query("DELETE FROM staff WHERE email LIKE '%@svc.test'").catch(() => {});
await db.end();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
