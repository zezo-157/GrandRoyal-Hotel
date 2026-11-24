// Cancel / refund / modify. Needs: seeded DB + API running with AUTH_RATE_LIMIT=1000.   npm run test:changes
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
await db.query('DELETE FROM refund'); await db.query('DELETE FROM payment'); await db.query('DELETE FROM booking');
const guest = await login('guest@x.com'), sara = await login('sara@x.com'), rec = await login('reception@x.com');
const rooms = (await call('GET', '/rooms')).json.data.sort((a, b) => a.roomId - b.roomId);
const R = rooms.filter(r => r.roomType.typeName === 'Standard Room'); // 5 x 1500
const D = rooms.filter(r => r.roomType.typeName === 'Deluxe Room'); // 5 x 2500
const mk = (roomId, a, b, extra = {}) => ({ roomId, checkInDate: day(a), checkOutDate: day(b), guestsCount: 2, ...extra });
const book = async (roomId, a, b, extra, tok = guest) => (await call('POST', '/bookings', mk(roomId, a, b, extra), tok)).json.data.booking;
const ret = FRONT + '/booking-details';
async function payFor(id, tok = guest, outcome = 'pay') {
  const c = (await call('POST', '/payments', { bookingId: id, method: 'card', returnUrl: ret }, tok)).json.data;
  const u = new URL(c.checkoutUrl);
  await fetch(u.origin + u.pathname, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ return: u.searchParams.get('return'), sig: u.searchParams.get('sig'), outcome }) });
  return { paymentId: c.payment.paymentId, verify: () => call('POST', `/payments/${c.payment.paymentId}/verify`, null, tok) };
}
const status = async id => (await db.query('SELECT booking_status s FROM booking WHERE booking_id=$1', [id])).rows[0].s;
const payStatus = async id => (await db.query('SELECT status FROM payment WHERE payment_id=$1', [id])).rows[0].status;

// ---- cancel an unpaid (Pending) booking
let b = await book(R[0].roomId, 30, 32);
const p0 = (await call('POST', '/payments', { bookingId: b.bookingId, method: 'card', returnUrl: ret }, guest)).json.data;
let r = await call('GET', `/bookings/${b.bookingId}/cancellation-quote`, null, guest);
ok('quote for Pending: free, nothing to refund', r.status === 200 && r.json.data.canCancel && r.json.data.cancellationFee === 0 && r.json.data.refundAmount === 0 && r.json.data.currency === 'EGP' && r.json.data.policyText.includes('48 hours'), JSON.stringify(r.json));
ok('cancel needs a reason -> 400', (await call('POST', `/bookings/${b.bookingId}/cancel`, {}, guest)).status === 400);
ok("other guest cannot cancel -> 404", (await call('POST', `/bookings/${b.bookingId}/cancel`, { reason: 'x y' }, sara)).status === 404);
ok("other guest cannot see quote -> 404", (await call('GET', `/bookings/${b.bookingId}/cancellation-quote`, null, sara)).status === 404);
r = await call('POST', `/bookings/${b.bookingId}/cancel`, { reason: 'Change of plans', additionalDetails: 'Sorry' }, guest);
ok('cancel Pending: Cancelled, no refund object', r.status === 200 && r.json.data.booking.bookingStatus === 'Cancelled' && !r.json.data.refund, JSON.stringify(r.json));
ok('its open payment attempt is voided', (await payStatus(p0.payment.paymentId)) === 'Failed');
ok('reason stored', (await db.query('SELECT cancellation_reason r FROM booking WHERE booking_id=$1', [b.bookingId])).rows[0].r === 'Change of plans — Sorry');
ok('room is free again', (await call('POST', '/bookings', mk(R[0].roomId, 30, 32), sara)).status === 201);
ok('cancel twice -> 409', (await call('POST', `/bookings/${b.bookingId}/cancel`, { reason: 'again' }, guest)).status === 409);

// ---- cancel a paid booking far ahead: full refund
b = await book(R[1].roomId, 40, 42);
let pay = await payFor(b.bookingId); await pay.verify();
r = await call('GET', `/bookings/${b.bookingId}/cancellation-quote`, null, guest);
ok('quote early: fee 0, refund 3000', r.json.data.cancellationFee === 0 && r.json.data.refundAmount === 3000, JSON.stringify(r.json));
r = await call('POST', `/bookings/${b.bookingId}/cancel`, { reason: 'Change of plans' }, guest);
const refund1 = r.json.data.refund;
ok('cancel Confirmed early: refund 3000 Succeeded', r.status === 200 && r.json.data.booking.bookingStatus === 'Cancelled' && refund1?.amount === 3000 && refund1.status === 'Succeeded' && refund1.currency === 'EGP', JSON.stringify(r.json));
ok('payment becomes Refunded', (await payStatus(pay.paymentId)) === 'Refunded');
ok('GET /refunds/:id by owner', (r = await call('GET', `/refunds/${refund1.refundId}`, null, guest)).status === 200 && r.json.data.amount === 3000, JSON.stringify(r.json));
ok("GET /refunds/:id by other guest -> 404", (await call('GET', `/refunds/${refund1.refundId}`, null, sara)).status === 404);
ok('GET /refunds/:id by receptionist', (await call('GET', `/refunds/${refund1.refundId}`, null, rec)).status === 200);
ok('refund needs login', (await call('GET', `/refunds/${refund1.refundId}`)).status === 401);
ok('cancel again -> 409 and no second refund', (await call('POST', `/bookings/${b.bookingId}/cancel`, { reason: 'again' }, guest)).status === 409 && (await db.query('SELECT 1 FROM refund')).rowCount === 1);
ok('quote after cancel: canCancel false', (await call('GET', `/bookings/${b.bookingId}/cancellation-quote`, null, guest)).json.data.canCancel === false);

// ---- late cancellation (check-in tomorrow): one night charged
b = await book(R[2].roomId, 1, 3); pay = await payFor(b.bookingId); await pay.verify();
r = await call('GET', `/bookings/${b.bookingId}/cancellation-quote`, null, guest);
ok('quote late: fee 1500 (one night), refund 1500', r.json.data.cancellationFee === 1500 && r.json.data.refundAmount === 1500, JSON.stringify(r.json));
r = await call('POST', `/bookings/${b.bookingId}/cancel`, { reason: 'Emergency' }, rec);
ok('receptionist cancels for guest: refund 1500, payment PartiallyRefunded', r.status === 200 && r.json.data.refund.amount === 1500 && (await payStatus(pay.paymentId)) === 'PartiallyRefunded', JSON.stringify(r.json));

// ---- cannot cancel checked-in
b = await book(R[3].roomId, 5, 7); pay = await payFor(b.bookingId); await pay.verify();
await db.query("UPDATE booking SET booking_status='CheckedIn' WHERE booking_id=$1", [b.bookingId]);
ok('quote CheckedIn: canCancel false', (await call('GET', `/bookings/${b.bookingId}/cancellation-quote`, null, guest)).json.data.canCancel === false);
ok('cancel CheckedIn -> 409', (await call('POST', `/bookings/${b.bookingId}/cancel`, { reason: 'nope' }, guest)).status === 409);
ok('modify CheckedIn -> 409', (await call('PATCH', `/bookings/${b.bookingId}`, { checkInDate: day(5), checkOutDate: day(8), guestsCount: 2 }, guest)).status === 409);

// ---- modify Pending: re-priced, old payment voided, new checkout
b = await book(R[4].roomId, 50, 52);
const old = (await call('POST', '/payments', { bookingId: b.bookingId, method: 'card', returnUrl: ret }, guest)).json.data;
r = await call('PATCH', `/bookings/${b.bookingId}`, { checkInDate: day(50), checkOutDate: day(53), guestsCount: 2 }, guest);
ok('modify Pending (3 nights): price 4500, paymentRequired + checkout url', r.status === 200 && r.json.data.booking.priceAtBooking === 4500 && r.json.data.paymentRequired === true && r.json.data.paymentCheckoutUrl?.includes('mock-checkout'), JSON.stringify(r.json)?.slice(0, 300));
ok('old payment voided, new one open with new amount', (await payStatus(old.payment.paymentId)) === 'Failed' && (await db.query("SELECT amount FROM payment WHERE booking_id=$1 AND status='Pending'", [b.bookingId])).rows[0].amount === '4500.00');
r = await call('PATCH', `/bookings/${b.bookingId}`, { checkInDate: day(50), checkOutDate: day(52), guestsCount: 2, roomId: D[0].roomId }, guest);
ok('modify Pending to a Deluxe room: price 5000', r.status === 200 && r.json.data.booking.priceAtBooking === 5000 && r.json.data.booking.roomId === D[0].roomId, JSON.stringify(r.json)?.slice(0, 200));
ok('modify to 5 guests in Deluxe (cap 3) -> 422', (await call('PATCH', `/bookings/${b.bookingId}`, { checkInDate: day(50), checkOutDate: day(52), guestsCount: 5 }, guest)).status === 422);
await book(D[1].roomId, 50, 52, {}, sara);
ok('modify into a taken room/date -> 409, booking unchanged', (await call('PATCH', `/bookings/${b.bookingId}`, { checkInDate: day(50), checkOutDate: day(52), guestsCount: 2, roomId: D[1].roomId }, guest)).status === 409 && (await db.query('SELECT room_id FROM booking WHERE booking_id=$1', [b.bookingId])).rows[0].room_id === D[0].roomId);
ok('modify past dates -> 400', (await call('PATCH', `/bookings/${b.bookingId}`, { checkInDate: day(-2), checkOutDate: day(1), guestsCount: 2 }, guest)).status === 400);
ok("other guest cannot modify -> 404", (await call('PATCH', `/bookings/${b.bookingId}`, { checkInDate: day(50), checkOutDate: day(52), guestsCount: 2 }, sara)).status === 404);
ok('extra field in modify -> 400', (await call('PATCH', `/bookings/${b.bookingId}`, { checkInDate: day(50), checkOutDate: day(52), guestsCount: 2, priceAtBooking: 1 }, guest)).status === 400);
ok('modify a stay into itself (own dates overlap) is allowed', (await call('PATCH', `/bookings/${b.bookingId}`, { checkInDate: day(51), checkOutDate: day(53), guestsCount: 2 }, guest)).status === 200);

// ---- modify Confirmed
b = await book(D[2].roomId, 60, 64, { discountCode: 'WELCOME10' }); // 4 x 2500 = 10000 -> 9000
ok('setup: discounted price 9000', b.priceAtBooking === 9000, JSON.stringify(b));
pay = await payFor(b.bookingId); await pay.verify();
r = await call('PATCH', `/bookings/${b.bookingId}`, { checkInDate: day(60), checkOutDate: day(62), guestsCount: 2 }, guest);
ok('shorten Confirmed 4->2 nights: discount kept, price 4500, 4500 refunded, no payment needed', r.status === 200 && r.json.data.paymentRequired === false && r.json.data.booking.priceAtBooking === 4500 && r.json.data.booking.discountId > 0 && Number((await db.query('SELECT SUM(amount) s FROM refund WHERE payment_id=$1', [pay.paymentId])).rows[0].s) === 4500, JSON.stringify(r.json)?.slice(0, 300));
ok('payment now PartiallyRefunded, booking still Confirmed', (await payStatus(pay.paymentId)) === 'PartiallyRefunded' && (await status(b.bookingId)) === 'Confirmed');
r = await call('PATCH', `/bookings/${b.bookingId}`, { checkInDate: day(60), checkOutDate: day(65), guestsCount: 2 }, guest);
ok('lengthen Confirmed (costs more than paid) -> 422 PRICE_INCREASE_NOT_SUPPORTED, unchanged', r.status === 422 && r.json.code === 'PRICE_INCREASE_NOT_SUPPORTED' && (await db.query('SELECT check_out_date::text d FROM booking WHERE booking_id=$1', [b.bookingId])).rows[0].d === day(62), JSON.stringify(r.json));
r = await call('GET', `/bookings/${b.bookingId}/cancellation-quote`, null, guest);
ok('quote after partial refund uses what is left (net 4500)', r.json.data.cancellationFee === 0 && r.json.data.refundAmount === 4500, JSON.stringify(r.json));
r = await call('POST', `/bookings/${b.bookingId}/cancel`, { reason: 'Change of plans' }, guest);
ok('cancel then refunds only the remaining 4500; total refunded = 9000 = paid', r.json.data.refund.amount === 4500 && Number((await db.query('SELECT SUM(amount) s FROM refund WHERE payment_id=$1', [pay.paymentId])).rows[0].s) === 9000 && (await payStatus(pay.paymentId)) === 'Refunded', JSON.stringify(r.json));

// ---- late payment after the booking expired -> automatic refund
b = await book(R[0].roomId, 70, 72);
const late = await payFor(b.bookingId);                       // guest pays at the gateway...
await db.query("UPDATE booking SET booking_status='Cancelled' WHERE booking_id=$1", [b.bookingId]); // ...but the hold expired meanwhile
r = await late.verify();
ok('verify after expiry -> 409 BOOKING_EXPIRED mentioning refund', r.status === 409 && r.json.code === 'BOOKING_EXPIRED' && r.json.message.includes('refunded'), JSON.stringify(r.json));
ok('money returned automatically: payment Refunded + refund row', (await payStatus(late.paymentId)) === 'Refunded' && (await db.query('SELECT 1 FROM refund WHERE payment_id=$1 AND amount=3000', [late.paymentId])).rowCount === 1);
ok('booking stays Cancelled', (await status(b.bookingId)) === 'Cancelled');
r = await late.verify();
ok('verify again does not refund twice', (await db.query('SELECT 1 FROM refund WHERE payment_id=$1', [late.paymentId])).rowCount === 1, JSON.stringify(r.json));

await db.end();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
