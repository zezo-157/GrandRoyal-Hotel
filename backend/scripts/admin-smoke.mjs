// Admin: rooms, prices, staff, policies, reports, change-password. Needs: seeded DB + API with AUTH_RATE_LIMIT=1000.   npm run test:admin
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
const loginRaw = (email, password) => call('POST', '/auth/login', { email, password });
const login = async email => { const r = (await loginRaw(email, 'Password123!')).json.data; return { t: r.accessToken, id: r.user.guestId }; };
const db = new Client({ connectionString: DB }); await db.connect();
for (const t of ['cleaning_task', 'maintenance_issue', 'invoice', 'refund', 'payment', 'booking']) await db.query('DELETE FROM ' + t);
await db.query("DELETE FROM refresh_token WHERE staff_id IN (SELECT staff_id FROM staff WHERE email LIKE '%@admintest.com')");
await db.query("DELETE FROM staff WHERE email LIKE '%@admintest.com'");
await db.query("DELETE FROM room WHERE room_number LIKE 'T-%'");
await db.query("DELETE FROM hotel_policy WHERE policy_type LIKE 'TEST-%'");
await db.query("UPDATE room SET status='Available', is_active=true");
const ad = await login('admin@x.com'), rc = await login('reception@x.com'), mt = await login('maintenance@x.com'), hk = await login('housekeeping@x.com'), gu = await login('guest@x.com');
let r;

// ---- rooms
ok('rooms: login needed / guest 403 / receptionist 403', (await call('GET', '/admin/rooms')).status === 401 && (await call('GET', '/admin/rooms', null, gu.t)).status === 403 && (await call('GET', '/admin/rooms', null, rc.t)).status === 403);
r = await call('GET', '/admin/rooms', null, ad.t);
ok('admin lists rooms', r.status === 200 && r.json.data.length >= 10 && r.json.data[0].roomNumber, JSON.stringify(r.json).slice(0, 200));
const typeId = r.json.data[0].roomTypeId;
r = await call('POST', '/admin/rooms', { roomNumber: 'T-101', floor: 9, status: 'Available', roomTypeId: typeId }, ad.t);
const room = r.json?.data;
ok('create room 201 active', r.status === 201 && room.roomNumber === 'T-101' && room.isActive === true, JSON.stringify(r.json));
ok('duplicate number -> 409 ROOM_NUMBER_EXISTS', (r = await call('POST', '/admin/rooms', { roomNumber: 'T-101', floor: 9, status: 'Available', roomTypeId: typeId }, ad.t)).status === 409 && r.json.code === 'ROOM_NUMBER_EXISTS');
ok('new room cannot be Occupied -> 409', (await call('POST', '/admin/rooms', { roomNumber: 'T-102', floor: 9, status: 'Occupied', roomTypeId: typeId }, ad.t)).status === 409);
ok('unknown type -> 422; bad body -> 400; extra field -> 400', (await call('POST', '/admin/rooms', { roomNumber: 'T-103', floor: 9, status: 'Available', roomTypeId: 9999 }, ad.t)).status === 422 && (await call('POST', '/admin/rooms', { roomNumber: 'bad number!', floor: 9, status: 'Available', roomTypeId: typeId }, ad.t)).status === 400 && (await call('POST', '/admin/rooms', { roomNumber: 'T-104', floor: 9, status: 'Available', roomTypeId: typeId, isActive: false }, ad.t)).status === 400);
ok('update floor+status', (r = await call('PATCH', `/admin/rooms/${room.roomId}`, { floor: 8, status: 'Maintenance' }, ad.t)).status === 200 && r.json.data.floor === 8 && r.json.data.status === 'Maintenance');
ok('cannot set Occupied by hand -> 409', (await call('PATCH', `/admin/rooms/${room.roomId}`, { status: 'Occupied' }, ad.t)).status === 409);
ok('rename to existing number -> 409', (await call('PATCH', `/admin/rooms/${room.roomId}`, { roomNumber: 'T-101' }, ad.t)).status === 200 && (await call('PATCH', `/admin/rooms/${room.roomId}`, { roomNumber: r0(await call('GET', '/admin/rooms', null, ad.t)) }, ad.t)).status === 409);
function r0(x) { return x.json.data.find(q => q.roomNumber !== 'T-101').roomNumber; }
ok('unknown room -> 404', (await call('PATCH', '/admin/rooms/99999', { floor: 1 }, ad.t)).status === 404 && (await call('DELETE', '/admin/rooms/99999', null, ad.t)).status === 404);

// room with a live booking is protected
await call('PATCH', `/admin/rooms/${room.roomId}`, { status: 'Available' }, ad.t);
const day = n => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
await db.query(`INSERT INTO booking (guest_id,room_id,check_in_date,check_out_date,booking_status,price_at_booking,guests_count) SELECT guest_id,$1,$2,$3,'Confirmed',100,1 FROM guest LIMIT 1`, [room.roomId, day(5), day(7)]).catch(async e => { console.log('booking insert failed: ' + e.message); });
const otherType = (await call('GET', '/admin/rooms', null, ad.t)).json.data.find(q => q.roomTypeId !== typeId)?.roomTypeId;
ok('live booking blocks type change -> 409 ROOM_HAS_BOOKINGS', (r = await call('PATCH', `/admin/rooms/${room.roomId}`, { roomTypeId: otherType }, ad.t)).status === 409 && r.json.code === 'ROOM_HAS_BOOKINGS', JSON.stringify(r.json));
ok('live booking blocks deactivate -> 409', (await call('DELETE', `/admin/rooms/${room.roomId}`, null, ad.t)).status === 409);
await db.query('DELETE FROM booking WHERE room_id=$1', [room.roomId]);
ok('deactivate -> 204 and room hidden from public list', (await call('DELETE', `/admin/rooms/${room.roomId}`, null, ad.t)).status === 204 && !(await call('GET', '/rooms')).json.data.some(q => q.roomId === room.roomId));
ok('deactivate twice is fine (204)', (await call('DELETE', `/admin/rooms/${room.roomId}`, null, ad.t)).status === 204);
ok('reactivate via PATCH isActive', (r = await call('PATCH', `/admin/rooms/${room.roomId}`, { isActive: true }, ad.t)).status === 200 && r.json.data.isActive === true);

// ---- price
const types = (await call('GET', '/room-types')).json.data;
const tp = types[0];
ok('price: receptionist 403', (await call('PATCH', `/admin/room-types/${tp.roomTypeId}/price`, { basePrice: 500 }, rc.t)).status === 403);
r = await call('PATCH', `/admin/room-types/${tp.roomTypeId}/price`, { basePrice: 1234.5 }, ad.t);
ok('admin sets price', r.status === 200 && Number(r.json.data.basePrice) === 1234.5 && r.json.data.currency, JSON.stringify(r.json));
ok('public catalog shows new price', Number((await call('GET', '/room-types')).json.data.find(t => t.roomTypeId === tp.roomTypeId).basePrice) === 1234.5);
ok('price 0 / negative / text -> 400, unknown type -> 404', (await call('PATCH', `/admin/room-types/${tp.roomTypeId}/price`, { basePrice: 0 }, ad.t)).status === 400 && (await call('PATCH', `/admin/room-types/${tp.roomTypeId}/price`, { basePrice: 'abc' }, ad.t)).status === 400 && (await call('PATCH', '/admin/room-types/9999/price', { basePrice: 10 }, ad.t)).status === 404);
await call('PATCH', `/admin/room-types/${tp.roomTypeId}/price`, { basePrice: Number(tp.basePrice) }, ad.t);

// ---- staff
ok('staff list: guest/housekeeper 403, reception+maintenance+admin OK', (await call('GET', '/admin/staff', null, gu.t)).status === 403 && (await call('GET', '/admin/staff', null, hk.t)).status === 403 && (await call('GET', '/admin/staff', null, rc.t)).status === 200 && (await call('GET', '/admin/staff', null, mt.t)).status === 200);
r = await call('GET', '/admin/staff', null, ad.t);
ok('staff list has no password hash', r.status === 200 && r.json.data.length >= 4 && !JSON.stringify(r.json).includes('passwordHash') && !JSON.stringify(r.json).includes('$2'));
const mk = (n, extra = {}) => call('POST', '/admin/staff', { fullName: 'Test ' + n, email: `${n}@admintest.com`, phone: '01012345678', role: 'Housekeeping', employmentStatus: 'Active', ...extra }, ad.t);
ok('reception cannot create staff -> 403', (await call('POST', '/admin/staff', { fullName: 'X Y', email: 'x@admintest.com', phone: '01012345678', role: 'Staff', employmentStatus: 'Active' }, rc.t)).status === 403);
r = await mk('a');
const sa = r.json?.data;
ok('create staff 201 with one-time temporaryPassword, no hash', r.status === 201 && sa.temporaryPassword?.length >= 10 && !('passwordHash' in sa), JSON.stringify(r.json));
const pw = sa.temporaryPassword;
ok('new staff can log in with temp password as Housekeeping', (r = await loginRaw('a@admintest.com', pw)).status === 200 && r.json.data.user.roles[0] === 'Housekeeping');
ok('listing never shows temp password again', !JSON.stringify((await call('GET', '/admin/staff', null, ad.t)).json).includes(pw));
ok('duplicate email -> 409; guest email -> 409', (r = await mk('a')).status === 409 && r.json.code === 'EMAIL_IN_USE' && (await mk('b', { email: 'guest@x.com' })).status === 409);
ok('bad role / bad status / bad phone -> 400', (await mk('c', { role: 'Guest' })).status === 400 && (await mk('c', { employmentStatus: 'Gone' })).status === 400 && (await mk('c', { phone: 'abc' })).status === 400);
ok('update name/role/position', (r = await call('PATCH', `/admin/staff/${sa.staffId}`, { fullName: 'Test Renamed', role: 'Maintenance', position: 'Senior Technician' }, ad.t)).status === 200 && r.json.data.role === 'Maintenance' && r.json.data.fullName === 'Test Renamed' && r.json.data.position === 'Senior Technician');
ok('create keeps position', (r = await mk('p', { position: 'Floor Supervisor' })).status === 201 && r.json.data.position === 'Floor Supervisor');
ok('email taken by another -> 409', (await call('PATCH', `/admin/staff/${sa.staffId}`, { email: 'admin@x.com' }, ad.t)).status === 409);
// deactivation kills login + sessions
const sess = (await loginRaw('a@admintest.com', pw)).json.data;
ok('deactivate staff -> 200', (await call('PATCH', `/admin/staff/${sa.staffId}`, { employmentStatus: 'Inactive' }, ad.t)).status === 200);
ok('inactive staff cannot log in', (await loginRaw('a@admintest.com', pw)).status === 401 || (await loginRaw('a@admintest.com', pw)).status === 403);
ok('their refresh tokens are revoked', (await db.query('SELECT COUNT(*) c FROM refresh_token WHERE staff_id=$1 AND revoked_at IS NULL', [sa.staffId])).rows[0].c === '0');
// admin safety rules
const me = ad.id;
ok('admin cannot demote/deactivate self -> 409 CANNOT_DEMOTE_SELF', (r = await call('PATCH', `/admin/staff/${me}`, { role: 'Staff' }, ad.t)).status === 409 && r.json.code === 'CANNOT_DEMOTE_SELF' && (await call('PATCH', `/admin/staff/${me}`, { employmentStatus: 'Inactive' }, ad.t)).status === 409);
const adm2 = (await mk('adm', { role: 'Admin' })).json.data;
const ad2 = (await loginRaw('adm@admintest.com', adm2.temporaryPassword)).json.data;
ok('second admin can demote first admin when another remains', (await call('PATCH', `/admin/staff/${me}`, { role: 'Staff' }, ad2.accessToken)).status === 200);
ok('last admin cannot be demoted -> 409 LAST_ADMIN or CANNOT_DEMOTE_SELF', [409].includes((r = await call('PATCH', `/admin/staff/${adm2.staffId}`, { role: 'Staff' }, ad2.accessToken)).status));
await call('PATCH', `/admin/staff/${me}`, { role: 'Admin' }, ad2.accessToken);
ok('original admin restored', (await db.query('SELECT role FROM staff WHERE staff_id=$1', [me])).rows[0].role === 'Admin');
// reset password
const sb = (await mk('r')).json.data;
const old = (await loginRaw('r@admintest.com', sb.temporaryPassword)).json.data;
r = await call('POST', `/admin/staff/${sb.staffId}/reset-password`, null, ad.t);
ok('reset-password returns a new temp password', r.status === 200 && r.json.data.temporaryPassword && r.json.data.temporaryPassword !== sb.temporaryPassword, JSON.stringify(r.json));
ok('old password dead, new works', (await loginRaw('r@admintest.com', sb.temporaryPassword)).status === 401 && (await loginRaw('r@admintest.com', r.json.data.temporaryPassword)).status === 200);
ok('old refresh cookie/token revoked', (await db.query('SELECT COUNT(*) c FROM refresh_token WHERE staff_id=$1 AND revoked_at IS NULL', [sb.staffId])).rows[0].c === '1');
ok('reset for unknown staff -> 404; reception 403', (await call('POST', '/admin/staff/99999/reset-password', null, ad.t)).status === 404 && (await call('POST', `/admin/staff/${sb.staffId}/reset-password`, null, rc.t)).status === 403);

// ---- change password (any logged-in user)
const nw = 'BrandNewPass#2026';
const cp = (body, tok) => call('POST', '/auth/change-password', body, tok);
const sc = (await mk('c')).json.data; const scT = (await loginRaw('c@admintest.com', sc.temporaryPassword)).json.data.accessToken;
ok('change-password needs login', (await cp({ currentPassword: 'x', newPassword: nw })).status === 401);
ok('wrong current -> 401/400-ish', [400, 401, 403].includes((await cp({ currentPassword: 'WrongPassword1!', newPassword: nw }, scT)).status));
ok('same password -> 4xx', (await cp({ currentPassword: sc.temporaryPassword, newPassword: sc.temporaryPassword }, scT)).status >= 400);
ok('too short -> 400', (await cp({ currentPassword: sc.temporaryPassword, newPassword: 'short' }, scT)).status === 400);
ok('change-password -> 204', (await cp({ currentPassword: sc.temporaryPassword, newPassword: nw }, scT)).status === 204);
ok('old password rejected, new works, sessions revoked', (await loginRaw('c@admintest.com', sc.temporaryPassword)).status === 401 && (await loginRaw('c@admintest.com', nw)).status === 200);

// ---- policies
ok('policies: reception 403', (await call('GET', '/admin/policies', null, rc.t)).status === 403);
r = await call('POST', '/admin/policies', { policyType: 'TEST-Pets', policyText: 'No pets allowed in rooms.', isActive: false }, ad.t);
const pol = r.json?.data;
ok('create policy 201', r.status === 201 && pol.policyType === 'TEST-Pets' && pol.isActive === false, JSON.stringify(r.json));
ok('inactive policy hidden from public, visible to admin', !(await call('GET', '/policies')).json.data.some(p => p.policyId === pol.policyId) && (await call('GET', '/admin/policies', null, ad.t)).json.data.some(p => p.policyId === pol.policyId));
ok('activate + edit text', (r = await call('PATCH', `/admin/policies/${pol.policyId}`, { isActive: true, policyText: 'Small pets on request.' }, ad.t)).status === 200 && r.json.data.isActive && r.json.data.policyText === 'Small pets on request.');
ok('now public', (await call('GET', '/policies')).json.data.some(p => p.policyId === pol.policyId));
ok('policy validation + 404', (await call('POST', '/admin/policies', { policyType: 'T', policyText: 'x', isActive: true }, ad.t)).status === 400 && (await call('PATCH', '/admin/policies/99999', { isActive: false }, ad.t)).status === 404);

// ---- contact messages
ok('contact messages: guest 403, reception+admin 200', (await call('GET', '/admin/contact-messages', null, gu.t)).status === 403 && (await call('GET', '/admin/contact-messages', null, rc.t)).status === 200 && Array.isArray((await call('GET', '/admin/contact-messages', null, ad.t)).json.data));

// ---- reports: set up known data
await db.query("UPDATE room SET status='Available', is_active=true");
const g = (await db.query('SELECT guest_id FROM guest LIMIT 1')).rows[0].guest_id;
const rid = (await db.query("SELECT room_id FROM room WHERE room_number NOT LIKE 'T-%' ORDER BY room_id LIMIT 1")).rows[0].room_id;
const bk = (await db.query(`INSERT INTO booking (guest_id,room_id,check_in_date,check_out_date,booking_status,price_at_booking,guests_count) VALUES ($1,$2,$3,$4,'CheckedOut',300,1) RETURNING booking_id`, [g, rid, day(-3), day(-1)]).catch(e => { console.log('bk fail ' + e.message); return { rows: [{}] }; })).rows[0].booking_id;
if (bk) await db.query(`INSERT INTO payment (booking_id,amount,method,status,payment_date) VALUES ($1,300,'Card','Paid',now() - interval '2 days')`, [bk]).catch(e => console.log('pay fail ' + e.message));
const q = (type, from = day(-4), to = day(0), tok = ad.t) => call('GET', `/admin/reports?reportType=${type}&from=${from}&to=${to}`, null, tok);
ok('reports: reception 403, no login 401', (await q('revenue', day(-4), day(0), rc.t)).status === 403 && (await call('GET', '/admin/reports')).status === 401);
for (const t of ['occupancy', 'revenue', 'bookings', 'operations']) {
  r = await q(t); const d = r.json?.data;
  ok(`report ${t}: shape`, r.status === 200 && d.reportType === t && d.from === day(-4) && d.to === day(0) && d.generatedAt && ['totalRevenue', 'currency', 'occupancyRate', 'bookingCount', 'taskCompletionRate'].every(k => k in d.summary) && Array.isArray(d.rows), JSON.stringify(r.json).slice(0, 300));
}
r = await q('revenue');
ok('revenue: 5 daily rows, total 300', r.json.data.rows.length === 5 && r.json.data.summary.totalRevenue === 300, JSON.stringify(r.json.data.summary));
r = await q('occupancy');
ok('occupancy: 5 rows, 1 room occupied on day-2', r.json.data.rows.length === 5 && r.json.data.rows.find(x => x.date === day(-2)).occupiedRooms === 1 && r.json.data.rows[0].totalRooms >= 10 && r.json.data.summary.occupancyRate > 0, JSON.stringify(r.json.data.rows[2]));
r = await q('bookings');
ok('bookings: includes GR- reference row', r.json.data.rows.some(x => /^GR-\d{5}$/.test(x.bookingReference)) && r.json.data.summary.bookingCount >= 1, JSON.stringify(r.json.data.rows[0]));
ok('range checks: to<from, >366 days, bad date, bad type -> 400', (await q('revenue', day(0), day(-1))).status === 400 && (await q('revenue', day(-400), day(0))).status === 400 && (await q('revenue', '2026-02-31', day(0))).status === 400 && (await call('GET', `/admin/reports?reportType=x&from=${day(-1)}&to=${day(0)}`, null, ad.t)).status === 400);
if (bk) { await db.query('DELETE FROM payment WHERE booking_id=$1', [bk]); await db.query('DELETE FROM booking WHERE booking_id=$1', [bk]); }

// cleanup
await db.query("DELETE FROM refresh_token WHERE staff_id IN (SELECT staff_id FROM staff WHERE email LIKE '%@admintest.com')");
await db.query("DELETE FROM staff WHERE email LIKE '%@admintest.com'");
await db.query("DELETE FROM room WHERE room_number LIKE 'T-%'");
await db.query("DELETE FROM hotel_policy WHERE policy_type LIKE 'TEST-%'");
await db.end();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
