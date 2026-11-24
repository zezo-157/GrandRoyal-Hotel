// Checks rooms / availability / lookups / contact. Needs: seeded DB + API running (AUTH_RATE_LIMIT irrelevant here).
//   npm run seed && npm start      (other terminal)      npm run test:catalog
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { Client } = require('pg');
const B = process.env.API_URL ?? 'http://localhost:3000/api';
const DB = process.env.DATABASE_URL ?? 'postgresql://hotel:hotel@localhost:5432/hotel';
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? 'PASS' : 'FAIL') + '  ' + name + (cond ? '' : '  ' + extra)); };
const get = async p => { const r = await fetch(B + p); return { status: r.status, json: await r.json().catch(() => null) }; };
const post = async (p, body) => { const r = await fetch(B + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, json: await r.json().catch(() => null) }; };
const day = n => { const d = new Date(Date.now() + n * 864e5); return d.toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }); };
const avail = (a, b, g = 2, extra = '') => get(`/rooms/availability?checkInDate=${day(a)}&checkOutDate=${day(b)}&guestsCount=${g}${extra}`);
const ids = r => (r.json?.data ?? []).map(x => x.roomId);

const db = new Client({ connectionString: DB }); await db.connect();
await db.query('DELETE FROM payment'); await db.query('DELETE FROM booking'); await db.query("UPDATE room SET status='Available', is_active=true"); // clean slate (other test scripts leave data behind)

// ---- plain lists (no login needed)
let r = await get('/rooms');
ok('GET /rooms is public, returns active rooms with type + currency', r.status === 200 && r.json.data.length === 20 && r.json.data.every(x => x.roomType?.typeName && x.roomType.currency === 'EGP'), JSON.stringify(r.json)?.slice(0, 200));
r = await get('/room-types');
ok('GET /room-types: 4 types, cheapest first, prices are numbers', r.status === 200 && r.json.data.length === 4 && typeof r.json.data[0].basePrice === 'number' && r.json.data[0].basePrice <= r.json.data[3].basePrice, JSON.stringify(r.json));
r = await get('/nationalities');
const names = r.json?.data?.map(x => x.countryName) ?? [];
ok('GET /nationalities sorted A-Z', r.status === 200 && names.length === 7 && names.join() === [...names].sort().join(), names.join());
r = await get('/policies');
ok('GET /policies hides inactive ones', r.status === 200 && r.json.data.length === 2 && r.json.data.every(p => p.isActive), JSON.stringify(r.json));

// ---- availability: validation
ok('past check-in -> 400', (await avail(-3, -1)).status === 400);
ok('check-out before check-in -> 400', (await avail(5, 3)).status === 400);
ok('check-out = check-in -> 400', (await avail(5, 5)).status === 400);
ok('impossible date (Feb 31) -> 400', (await get('/rooms/availability?checkInDate=2027-02-31&checkOutDate=2027-03-02&guestsCount=2')).status === 400);
ok('guestsCount 0 -> 400', (await avail(5, 7, 0)).status === 400);
ok('guestsCount 11 -> 400', (await avail(5, 7, 11)).status === 400);
ok('missing params -> 400', (await get('/rooms/availability')).status === 400);
ok('stay over 30 nights -> 400', (await avail(5, 40)).status === 400);
ok('today as check-in is allowed', (await avail(0, 1)).status === 200);

// ---- availability: results
r = await avail(20, 22, 2);
ok('2 guests: every room fits, cheapest first', r.status === 200 && r.json.data.length === 20 && r.json.data[0].roomType.basePrice <= r.json.data.at(-1).roomType.basePrice, `${r.json?.data?.length}`);
r = await avail(20, 22, 5);
ok('5 guests: only the big suites (capacity >= 5)', r.json.data.length === 5 && r.json.data.every(x => x.roomType.capacity >= 5), `${r.json?.data?.length}`);
const typeId = (await get('/room-types')).json.data[1].roomTypeId;
r = await avail(20, 22, 2, `&roomTypeId=${typeId}`);
ok('roomTypeId filter', r.json.data.length === 5 && r.json.data.every(x => x.roomTypeId === typeId));

// ---- availability: overlapping bookings (the important part)
const room = (await db.query('SELECT room_id FROM room WHERE room_number = $1', ['101'])).rows[0].room_id;
const book = (a, b, status = 'Confirmed') => db.query(
  `INSERT INTO booking (guest_id, room_id, check_in_date, check_out_date, booking_status, guests_count, price_at_booking) VALUES (1, $1, $2, $3, $4, 2, 1)`, [room, day(a), day(b), status]);
await book(10, 13);
ok('room booked D+10..D+13 is hidden for D+11..D+12 (inside)', !ids(await avail(11, 12)).includes(room));
ok('hidden for D+9..D+11 (overlaps the start)', !ids(await avail(9, 11)).includes(room));
ok('hidden for D+12..D+15 (overlaps the end)', !ids(await avail(12, 15)).includes(room));
ok('hidden for D+8..D+16 (covers the whole stay)', !ids(await avail(8, 16)).includes(room));
ok('FREE for D+13..D+15 (guest checks out the day the next arrives)', ids(await avail(13, 15)).includes(room));
ok('FREE for D+8..D+10 (next guest leaves the day this one arrives)', ids(await avail(8, 10)).includes(room));
ok('FREE for dates far away', ids(await avail(20, 22)).includes(room));
await db.query('DELETE FROM booking WHERE price_at_booking = 1');
await book(10, 13, 'Cancelled');
ok('a CANCELLED booking does not block the room', ids(await avail(11, 12)).includes(room));
await db.query('DELETE FROM booking WHERE price_at_booking = 1');
await book(10, 13, 'Pending');
ok('a PENDING booking blocks the room (held while paying)', !ids(await avail(11, 12)).includes(room));
await db.query('DELETE FROM booking WHERE price_at_booking = 1');

// ---- database-level protection (even if the app code had a bug)
await book(10, 13);
let blocked = false; try { await book(12, 14); } catch (e) { blocked = e.code === '23P01'; }
ok('DB refuses an overlapping booking on the same room (exclusion constraint)', blocked);
let adjacentOk = true; try { await book(13, 15); } catch { adjacentOk = false; }
ok('DB allows back-to-back bookings (checkout day = next check-in day)', adjacentOk);
let cancelledOk = true; try { await book(11, 12, 'Cancelled'); } catch { cancelledOk = false; }
ok('DB allows a cancelled booking over an active one', cancelledOk);
let badDates = false; try { await book(5, 5); } catch (e) { badDates = e.code === '23514'; }
ok('DB refuses check-out = check-in (check constraint)', badDates);
await db.query('DELETE FROM booking WHERE price_at_booking = 1');

// ---- rooms that cannot be sold
await db.query("UPDATE room SET status = 'Maintenance' WHERE room_id = $1", [room]);
ok('room in Maintenance is not offered', !ids(await avail(20, 22)).includes(room));
await db.query("UPDATE room SET status = 'Occupied' WHERE room_id = $1", [room]);
ok('room that is Occupied TODAY is still offered for later dates', ids(await avail(20, 22)).includes(room));
await db.query("UPDATE room SET status = 'Available', is_active = false WHERE room_id = $1", [room]);
ok('deactivated room is not offered', !ids(await avail(20, 22)).includes(room));
ok('deactivated room is hidden from GET /rooms', !(await get('/rooms')).json.data.some(x => x.roomId === room));
await db.query('UPDATE room SET is_active = true WHERE room_id = $1', [room]);

// ---- contact form (limit: 5 per minute per IP)
await db.query('DELETE FROM contact_message');
const msg = { fullName: 'Sara Test', email: 'Sara@Test.com', subject: 'room', message: 'Do you have a room with a sea view?' };
r = await post('/contact/messages', msg);
ok('contact message -> 202', r.status === 202, JSON.stringify(r.json));
ok('bad subject -> 400', (await post('/contact/messages', { ...msg, subject: 'spam' })).status === 400);
ok('too-short message -> 400', (await post('/contact/messages', { ...msg, message: 'hi' })).status === 400);
ok('unknown field -> 400', (await post('/contact/messages', { ...msg, admin: true })).status === 400);
ok('phone is optional and accepted', (await post('/contact/messages', { ...msg, phone: '+20 100 000 0000' })).status === 202);
ok('6th request in a minute -> 429 (spam protection)', (await post('/contact/messages', msg)).status === 429);
const saved = (await db.query('SELECT email, subject FROM contact_message ORDER BY message_id')).rows;
ok('only the 2 valid messages were saved, email lower-cased', saved.length === 2 && saved[0].email === 'sara@test.com', JSON.stringify(saved));

await db.end();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
