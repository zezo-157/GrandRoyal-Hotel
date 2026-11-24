// Check-in / check-out / invoices. Needs: seeded DB + API running with AUTH_RATE_LIMIT=1000.   npm run test:reception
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
await db.query('DELETE FROM cleaning_task'); await db.query('DELETE FROM invoice'); await db.query('DELETE FROM refund'); await db.query('DELETE FROM payment'); await db.query('DELETE FROM booking');
await db.query("UPDATE room SET status='Available'");
const guest = await login('guest@x.com'), sara = await login('sara@x.com'), rec = await login('reception@x.com'), admin = await login('admin@x.com'), hk = await login('housekeeping@x.com');
const rooms = (await call('GET', '/rooms')).json.data.sort((a, b) => a.roomId - b.roomId).filter(r => r.roomType.typeName === 'Standard Room');
const ret = FRONT + '/booking-details';
async function confirmed(room, a, b, tok = guest) {
  const bk = (await call('POST', '/bookings', { roomId: room.roomId, checkInDate: day(a), checkOutDate: day(b), guestsCount: 2 }, tok)).json.data.booking;
  const c = (await call('POST', '/payments', { bookingId: bk.bookingId, method: 'card', returnUrl: ret }, tok)).json.data; const u = new URL(c.checkoutUrl);
  await fetch(u.origin + u.pathname, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ return: u.searchParams.get('return'), sig: u.searchParams.get('sig'), outcome: 'pay' }) });
  await call('POST', `/payments/${c.payment.paymentId}/verify`, null, tok);
  return bk;
}
const CI = { guestIdDocumentReference: 'A1234567', nationalityId: 2 };
const roomStatus = async id => (await db.query('SELECT status FROM room WHERE room_id=$1', [id])).rows[0].status;

// ---- check-in rules
const pending = (await call('POST', '/bookings', { roomId: rooms[0].roomId, checkInDate: day(0), checkOutDate: day(2), guestsCount: 2 }, guest)).json.data.booking;
ok('check-in needs login -> 401', (await call('POST', `/reception/bookings/${pending.bookingId}/check-in`, CI)).status === 401);
ok('guest cannot check in -> 403', (await call('POST', `/reception/bookings/${pending.bookingId}/check-in`, CI, guest)).status === 403);
ok('housekeeping cannot check in -> 403', (await call('POST', `/reception/bookings/${pending.bookingId}/check-in`, CI, hk)).status === 403);
let r = await call('POST', `/reception/bookings/${pending.bookingId}/check-in`, CI, rec);
ok('unpaid booking -> 409 PAYMENT_REQUIRED', r.status === 409 && r.json.code === 'PAYMENT_REQUIRED', JSON.stringify(r.json));
await db.query("UPDATE booking SET booking_status='Cancelled' WHERE booking_id=$1", [pending.bookingId]);
const future = await confirmed(rooms[1], 5, 7);
r = await call('POST', `/reception/bookings/${future.bookingId}/check-in`, CI, rec);
ok('check-in before the arrival date -> 422 CHECKIN_TOO_EARLY', r.status === 422 && r.json.code === 'CHECKIN_TOO_EARLY', JSON.stringify(r.json));

const b = await confirmed(rooms[2], 0, 2);
ok('bad document reference -> 400', (await call('POST', `/reception/bookings/${b.bookingId}/check-in`, { ...CI, guestIdDocumentReference: '<script>' }, rec)).status === 400);
ok('missing nationality -> 400', (await call('POST', `/reception/bookings/${b.bookingId}/check-in`, { guestIdDocumentReference: 'A1234567' }, rec)).status === 400);
ok('unknown nationality -> 422', (await call('POST', `/reception/bookings/${b.bookingId}/check-in`, { ...CI, nationalityId: 9999 }, rec)).status === 422);
ok('unknown booking -> 404', (await call('POST', '/reception/bookings/999999/check-in', CI, rec)).status === 404);
await db.query("UPDATE room SET status='Cleaning' WHERE room_id=$1", [rooms[2].roomId]);
ok('room still being cleaned -> 409 ROOM_NOT_READY', (r = await call('POST', `/reception/bookings/${b.bookingId}/check-in`, CI, rec)).status === 409 && r.json.code === 'ROOM_NOT_READY', JSON.stringify(r.json));
await db.query("UPDATE room SET status='Maintenance' WHERE room_id=$1", [rooms[2].roomId]);
ok('room in maintenance -> 409 ROOM_NOT_READY', (await call('POST', `/reception/bookings/${b.bookingId}/check-in`, CI, rec)).status === 409);
await db.query("UPDATE room SET status='Available' WHERE room_id=$1", [rooms[2].roomId]);

// concurrent double-click
const race = await Promise.all([1, 2, 3].map(() => call('POST', `/reception/bookings/${b.bookingId}/check-in`, CI, rec)));
ok('3 simultaneous check-ins: exactly one succeeds', race.filter(x => x.status === 200).length === 1 && race.filter(x => x.status === 409).length === 2, race.map(x => x.status).join());
r = race.find(x => x.status === 200);
ok('result: booking CheckedIn with payments and reference', r.json.data.bookingStatus === 'CheckedIn' && /^GR-/.test(r.json.data.bookingReference) && r.json.data.payments.length === 1, JSON.stringify(r.json)?.slice(0, 200));
ok('room is now Occupied', (await roomStatus(rooms[2].roomId)) === 'Occupied');
ok("guest's nationality updated from the passport", (await db.query('SELECT nationality_id n FROM guest WHERE email=$1', ['guest@x.com'])).rows[0].n === 2);
ok('ID document is stored but never sent back to anyone', (await db.query('SELECT id_document_reference d FROM booking WHERE booking_id=$1', [b.bookingId])).rows[0].d === 'A1234567' && !JSON.stringify((await call('GET', `/bookings/${b.bookingId}`, null, guest)).json).includes('A1234567') && !JSON.stringify((await call('GET', '/admin/bookings', null, rec)).json).includes('A1234567'));
ok('check-in again -> 409', (await call('POST', `/reception/bookings/${b.bookingId}/check-in`, CI, rec)).status === 409);
ok('a checked-in booking can no longer be cancelled', (await call('POST', `/bookings/${b.bookingId}/cancel`, { reason: 'late' }, guest)).status === 409);

// ---- check-out
ok('preview of a booking that is not checked in -> 409', (await call('GET', `/reception/bookings/${future.bookingId}/checkout-preview`, null, rec)).status === 409);
ok('guest cannot preview -> 403', (await call('GET', `/reception/bookings/${b.bookingId}/checkout-preview`, null, guest)).status === 403);
r = await call('GET', `/reception/bookings/${b.bookingId}/checkout-preview`, null, rec);
ok('preview: total 3000 = paid, subtotal 2631.58 + tax 368.42 (14%)', r.status === 200 && r.json.data.totalAmount === 3000 && r.json.data.subtotal === 2631.58 && r.json.data.taxAmount === 368.42 && r.json.data.currency === 'EGP' && r.json.data.booking.bookingId === b.bookingId, JSON.stringify(r.json)?.slice(0, 300));
ok('preview does not change anything', (await db.query('SELECT 1 FROM invoice')).rowCount === 0 && (await roomStatus(rooms[2].roomId)) === 'Occupied');
ok('guest cannot check out -> 403', (await call('POST', `/reception/bookings/${b.bookingId}/check-out`, {}, guest)).status === 403);
const outs = await Promise.all([1, 2].map(() => call('POST', `/reception/bookings/${b.bookingId}/check-out`, {}, rec)));
ok('2 simultaneous check-outs: one succeeds, one 409', outs.filter(x => x.status === 200).length === 1 && outs.filter(x => x.status === 409).length === 1, outs.map(x => x.status).join());
r = outs.find(x => x.status === 200);
ok('result: CheckedOut + invoice (3000)', r.json.data.booking.bookingStatus === 'CheckedOut' && r.json.data.invoice.totalAmount === 3000 && r.json.data.invoice.currency === 'EGP' && r.json.data.invoice.bookingId === b.bookingId, JSON.stringify(r.json)?.slice(0, 300));
ok('room goes to Cleaning', (await roomStatus(rooms[2].roomId)) === 'Cleaning');
const task = (await db.query('SELECT t.*, s.email FROM cleaning_task t JOIN staff s USING(staff_id) WHERE room_id=$1', [rooms[2].roomId])).rows;
ok('cleaning task auto-assigned to housekeeping (Pending)', task.length === 1 && task[0].email === 'housekeeping@x.com' && task[0].status === 'Pending', JSON.stringify(task));
ok('exactly one invoice exists', (await db.query('SELECT 1 FROM invoice WHERE booking_id=$1', [b.bookingId])).rowCount === 1);

// ---- invoices
r = await call('GET', `/invoices/by-booking/${b.bookingId}`, null, guest);
ok('guest reads own invoice', r.status === 200 && r.json.data.totalAmount === 3000 && r.json.data.taxAmount === 368.42, JSON.stringify(r.json));
ok("other guest -> 404", (await call('GET', `/invoices/by-booking/${b.bookingId}`, null, sara)).status === 404);
ok('receptionist reads invoice', (await call('GET', `/invoices/by-booking/${b.bookingId}`, null, rec)).status === 200);
ok('no invoice for a booking not checked out -> 404', (await call('GET', `/invoices/by-booking/${future.bookingId}`, null, guest)).status === 404);
ok('invoice needs login', (await call('GET', `/invoices/by-booking/${b.bookingId}`)).status === 401);
ok('admin/invoices: guest 403, reception 200 and lists it', (await call('GET', '/admin/invoices', null, guest)).status === 403 && (r = await call('GET', '/admin/invoices', null, admin)).status === 200 && r.json.data.length === 1 && r.json.data[0].booking?.bookingId === b.bookingId);
ok('after check-out the room can be booked for the same dates again? (stay ended -> yes for later dates)', (await call('POST', '/bookings', { roomId: rooms[2].roomId, checkInDate: day(3), checkOutDate: day(4), guestsCount: 2 }, sara)).status === 201);

await db.end();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
