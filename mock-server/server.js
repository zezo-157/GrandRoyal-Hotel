// Mock API for browsing every screen. Zero dependencies. Run: node mock-server/server.js
// Login with ANY password. Email prefix picks role:
//   admin@x.com | reception@x.com | staff@x.com | housekeeping@x.com | maintenance@x.com | anything else = Guest
const http = require('http');
const PORT = 3000, ORIGIN = 'http://localhost:4200';
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const now = () => new Date().toISOString();
let seq = 1000; const nid = () => ++seq;

const nationalities = ['Egypt', 'Saudi Arabia', 'UAE', 'United Kingdom', 'Germany'].map((countryName, i) => ({ nationalityId: i + 1, countryName }));
const roomTypes = [
  { roomTypeId: 1, typeName: 'Standard', capacity: 2, basePrice: 1500, currency: 'EGP' },
  { roomTypeId: 2, typeName: 'Deluxe', capacity: 3, basePrice: 2500, currency: 'EGP' },
  { roomTypeId: 3, typeName: 'Executive', capacity: 4, basePrice: 4200, currency: 'EGP' },
  { roomTypeId: 4, typeName: 'Presidential', capacity: 6, basePrice: 9000, currency: 'EGP' }];
const statuses = ['Available', 'Reserved', 'Occupied', 'Cleaning', 'Maintenance'];
const rooms = Array.from({ length: 10 }, (_, i) => {
  const rt = roomTypes[i % 4];
  return { roomId: i + 1, roomNumber: String(101 + i + Math.floor(i / 5) * 95), floor: 1 + Math.floor(i / 5), status: statuses[i % 5], roomTypeId: rt.roomTypeId, roomType: rt };
});
const guests = [
  { guestId: 1, fullName: 'Ahmed Guest', email: 'guest@x.com', phone: '01000000001', nationalityId: 1, nationality: nationalities[0] },
  { guestId: 2, fullName: 'Sara Ali', email: 'sara@x.com', phone: '01000000002', nationalityId: 3, nationality: nationalities[2] }];
const staff = [
  { staffId: 1, fullName: 'Mona Reception', email: 'reception@x.com', phone: '01100000001', role: 'Receptionist', employmentStatus: 'Active' },
  { staffId: 2, fullName: 'Hassan Housekeeping', email: 'housekeeping@x.com', phone: '01100000002', role: 'Housekeeping', employmentStatus: 'Active' },
  { staffId: 3, fullName: 'Karim Maintenance', email: 'maintenance@x.com', phone: '01100000003', role: 'Maintenance', employmentStatus: 'Active' },
  { staffId: 4, fullName: 'Nour Admin', email: 'admin@x.com', phone: '01100000004', role: 'Admin', employmentStatus: 'Active' }];
const ref = id => 'GR-' + String(id).padStart(5, '0');
const mk = (id, guestId, roomId, ci, co, st, price) => ({ bookingId: id, bookingReference: ref(id), guestId, roomId, checkInDate: day(ci), checkOutDate: day(co), bookingStatus: st, guestsCount: 2, priceAtBooking: price, currency: 'EGP', discountId: null });
const bookings = [
  mk(1, 1, 2, 5, 8, 'Confirmed', 7500), mk(2, 1, 3, 0, 2, 'CheckedIn', 8400), mk(3, 1, 1, -20, -17, 'CheckedOut', 4500),
  mk(4, 2, 4, 1, 3, 'Pending', 18000), mk(5, 2, 6, 10, 12, 'Cancelled', 3000), mk(6, 2, 7, 0, 1, 'Confirmed', 4200)];
const payments = bookings.filter(b => b.bookingStatus !== 'Pending').map((b, i) => ({ paymentId: i + 1, bookingId: b.bookingId, amount: b.priceAtBooking, paymentDate: now(), method: 'Card', status: b.bookingStatus === 'Cancelled' ? 'Refunded' : 'Paid', gatewayReference: 'MOCK-' + (i + 1), currency: 'EGP' }));
const invoices = [{ invoiceId: 1, bookingId: 3, issuedAt: now(), subtotal: 4500, taxAmount: 630, totalAmount: 5130, currency: 'EGP' }];
const policies = [
  { policyId: 1, policyType: 'Cancellation', policyText: 'Free cancellation up to 48 hours before check-in.', isActive: true },
  { policyId: 2, policyType: 'Check-in', policyText: 'Check-in from 2 PM, check-out until 12 PM.', isActive: true },
  { policyId: 3, policyType: 'Pets', policyText: 'Pets are not allowed.', isActive: false }];
const serviceRequests = [
  { requestId: 1, bookingId: 2, guestId: 1, requestType: 'Housekeeping', description: 'Extra towels please', status: 'Pending', requestedAt: now(), assignedStaffId: null },
  { requestId: 2, bookingId: 2, guestId: 1, requestType: 'Room Service', description: 'Breakfast at 8 AM', status: 'Assigned', requestedAt: now(), assignedStaffId: 2 }];
const tasks = [
  { taskId: 1, roomId: 4, staffId: 2, scheduledAt: now(), completedAt: null, status: 'Pending' },
  { taskId: 2, roomId: 9, staffId: 2, scheduledAt: now(), completedAt: null, status: 'InProgress' }];
const issues = [
  { issueId: 1, roomId: 5, reportedByStaffId: 3, description: 'AC not cooling', priority: 'High', status: 'Open', reportedAt: now(), assignedStaffId: 3 },
  { issueId: 2, roomId: 10, reportedByStaffId: 2, description: 'Leaking tap', priority: 'Low', status: 'InProgress', reportedAt: now(), assignedStaffId: null }];
const feedbacks = [];

const roleOf = email => { const p = (email || '').split('@')[0].toLowerCase();
  return { admin: 'Admin', reception: 'Receptionist', staff: 'Staff', housekeeping: 'Housekeeping', maintenance: 'Maintenance' }[p] || 'Guest'; };
const sessionFor = (email, role) => {
  const g = guests.find(x => x.email === email) || guests[0];
  const s = staff.find(x => x.email === email);
  return { accessToken: 'mock.' + role, expiresIn: 900, user: { guestId: role === 'Guest' ? g.guestId : (s ? s.staffId : 1), fullName: role === 'Guest' ? g.fullName : (s ? s.fullName : role + ' User'), email, phone: '0100000000', nationalityId: 1, roles: [role] } };
};
const withRels = b => ({ ...b, guest: guests.find(g => g.guestId === b.guestId), room: rooms.find(r => r.roomId === b.roomId), payments: payments.filter(p => p.bookingId === b.bookingId) });
const reqRel = r => ({ ...r, guest: guests.find(g => g.guestId === r.guestId), room: rooms.find(x => x.roomId === (bookings.find(b => b.bookingId === r.bookingId) || {}).roomId) });
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').filter(Boolean).map(c => c.trim().split('=')));
const tokenRole = req => ((req.headers.authorization || '').match(/^Bearer mock\.(\w+)/) || [])[1] || 'Guest';

function route(req, url, body) {
  const m = req.method, p = url.pathname.replace(/^\/api/, ''), q = url.searchParams, seg = p.split('/').filter(Boolean);
  const role = tokenRole(req);
  const ok = data => [200, { data }];
  // auth
  if (p === '/auth/login' && m === 'POST') { const r = roleOf(body.email); return [200, { data: sessionFor(body.email, r) }, { 'Set-Cookie': `rt=${r}|${encodeURIComponent(body.email)}; Path=/; HttpOnly; SameSite=Lax` }]; }
  if (p === '/auth/register' && m === 'POST') return [200, { data: sessionFor(body.email, 'Guest') }, { 'Set-Cookie': `rt=Guest|${encodeURIComponent(body.email)}; Path=/; HttpOnly; SameSite=Lax` }];
  if (p === '/auth/refresh') { const c = cookies(req).rt; if (!c) return [401, { statusCode: 401, code: 'UNAUTHORIZED', message: 'No session' }]; const [r, e] = c.split('|'); return ok(sessionFor(decodeURIComponent(e || 'guest@x.com'), r)); }
  if (p === '/auth/logout') return [204, null, { 'Set-Cookie': 'rt=; Path=/; Max-Age=0' }];
  if (p === '/auth/forgot-password' || p === '/contact/messages') return [204, null];
  // lookups
  if (p === '/nationalities') return ok(nationalities);
  if (p === '/room-types') return ok(roomTypes);
  if (p === '/rooms') return ok(rooms.filter(r => r.status !== 'Maintenance' || true));
  if (p === '/rooms/availability') { const rt = q.get('roomTypeId'); return ok(rooms.filter(r => r.status === 'Available' && (!rt || r.roomTypeId == rt))); }
  if (p === '/policies') return ok(policies.filter(x => x.isActive));
  // bookings
  if (p === '/bookings' && m === 'POST') { const id = nid(); const room = rooms.find(r => r.roomId == body.roomId) || rooms[0];
    const nights = Math.max(1, Math.round((new Date(body.checkOutDate) - new Date(body.checkInDate)) / 864e5));
    const b = { bookingId: id, bookingReference: ref(id), guestId: 1, roomId: room.roomId, checkInDate: body.checkInDate, checkOutDate: body.checkOutDate, bookingStatus: 'Pending', guestsCount: body.guestsCount, priceAtBooking: room.roomType.basePrice * nights, currency: 'EGP', discountId: null };
    bookings.push(b); return ok({ booking: withRels(b), paymentRequired: true }); }
  if (p === '/bookings/me') return ok(bookings.filter(b => b.guestId === 1).map(withRels));
  if (p === '/admin/bookings') return ok(bookings.map(withRels));
  if (seg[0] === 'bookings' && seg[1] === 'by-reference') { const k = decodeURIComponent(seg[2]); const b = bookings.find(x => x.bookingReference.toLowerCase() === k.toLowerCase() || String(x.bookingId) === k); return b ? ok(withRels(b)) : [404, { statusCode: 404, code: 'NOT_FOUND', message: 'Booking not found' }]; }
  if (seg[0] === 'bookings' && seg[1]) { const b = bookings.find(x => x.bookingId == seg[1]); if (!b) return [404, { statusCode: 404, code: 'NOT_FOUND', message: 'Booking not found' }];
    if (seg[2] === 'cancellation-quote') return ok({ bookingId: b.bookingId, canCancel: true, cancellationFee: 500, refundAmount: Math.max(0, b.priceAtBooking - 500), currency: 'EGP', policyText: policies[0].policyText });
    if (seg[2] === 'cancel') { b.bookingStatus = 'Cancelled'; return ok({ booking: withRels(b), refund: { refundId: nid(), paymentId: 1, amount: b.priceAtBooking - 500, refundDate: now(), status: 'Processing' } }); }
    if (m === 'PATCH') { Object.assign(b, { checkInDate: body.checkInDate || b.checkInDate, checkOutDate: body.checkOutDate || b.checkOutDate, guestsCount: body.guestsCount || b.guestsCount }); return ok({ booking: withRels(b), paymentRequired: false }); }
    return ok(withRels(b)); }
  if (p === '/discounts/validate') { const v = String(body.code || '').toUpperCase() === 'WELCOME10'; return ok({ valid: v, discountAmount: v ? body.bookingAmount * 0.1 : 0, finalAmount: v ? body.bookingAmount * 0.9 : body.bookingAmount, reason: v ? undefined : 'Invalid code (try WELCOME10)' }); }
  if (p === '/payments' && m === 'POST') { const b = bookings.find(x => x.bookingId == body.bookingId); if (b) b.bookingStatus = 'Confirmed'; const pay = { paymentId: nid(), bookingId: body.bookingId, amount: b ? b.priceAtBooking : 0, paymentDate: now(), method: body.method || 'Card', status: 'Paid', gatewayReference: 'MOCK', currency: 'EGP' }; payments.push(pay); return ok({ payment: pay }); }
  if (seg[0] === 'payments' && seg[2] === 'verify') return ok({ payment: payments.find(x => x.paymentId == seg[1]) || payments[0] });
  if (seg[0] === 'refunds') return ok({ refundId: +seg[1], paymentId: 1, amount: 1000, refundDate: now(), status: 'Succeeded' });
  // service requests / feedback / chatbot
  if (p === '/service-requests' && m === 'POST') { const r = { requestId: nid(), bookingId: (bookings.find(b => b.bookingReference === body.bookingReference) || bookings[1]).bookingId, guestId: 1, requestType: body.requestType, description: body.description, status: 'Pending', requestedAt: now(), assignedStaffId: null }; serviceRequests.push(r); return ok(reqRel(r)); }
  if (p === '/service-requests/me') return ok(serviceRequests.filter(r => r.guestId === 1).map(reqRel));
  if (p === '/service-requests/assigned-to-me') return ok(serviceRequests.filter(r => r.assignedStaffId).map(reqRel));
  if (p === '/admin/service-requests') return ok(serviceRequests.map(reqRel));
  if (seg[0] === 'service-requests' && m === 'PATCH') { const r = serviceRequests.find(x => x.requestId == seg[1]); if (r) Object.assign(r, body); return ok(r ? reqRel(r) : {}); }
  if (p === '/feedback') { const f = { feedbackId: nid(), guestId: 1, bookingId: 3, rating: body.rating, comments: body.comments, submittedAt: now() }; feedbacks.push(f); return ok(f); }
  if (p === '/chatbot/messages') return ok({ conversationId: body.conversationId || nid(), message: { messageId: nid(), senderType: 'Bot', messageText: 'Mock bot: check-in is from 2 PM and check-out until 12 PM. Ask me about rooms or policies.', sentAt: now() } });
  // reception
  if (seg[0] === 'reception') { const b = bookings.find(x => x.bookingId == seg[2]); if (!b) return [404, { statusCode: 404, code: 'NOT_FOUND', message: 'Booking not found' }];
    if (seg[3] === 'check-in') { b.bookingStatus = 'CheckedIn'; return ok(withRels(b)); }
    if (seg[3] === 'checkout-preview') return ok({ booking: withRels(b), subtotal: b.priceAtBooking, taxAmount: Math.round(b.priceAtBooking * 0.14), totalAmount: Math.round(b.priceAtBooking * 1.14), currency: 'EGP' });
    if (seg[3] === 'check-out') { b.bookingStatus = 'CheckedOut'; const inv = { invoiceId: nid(), bookingId: b.bookingId, issuedAt: now(), subtotal: b.priceAtBooking, taxAmount: Math.round(b.priceAtBooking * 0.14), totalAmount: Math.round(b.priceAtBooking * 1.14), currency: 'EGP' }; invoices.push(inv); return ok({ booking: withRels(b), invoice: inv }); } }
  if (p === '/admin/invoices') return ok(invoices.map(i => ({ ...i, booking: withRels(bookings.find(b => b.bookingId === i.bookingId) || bookings[0]) })));
  if (seg[0] === 'invoices') { const i = invoices.find(x => x.bookingId == seg[2]); return i ? ok({ ...i, booking: withRels(bookings.find(b => b.bookingId === i.bookingId)) }) : [404, { statusCode: 404, code: 'NOT_FOUND', message: 'No invoice' }]; }
  // housekeeping / maintenance
  if (p === '/housekeeping/tasks/me') return ok(tasks);
  if (p === '/housekeeping/tasks' && m === 'POST') { const t = { taskId: nid(), roomId: body.roomId, staffId: body.staffId, scheduledAt: body.scheduledAt, completedAt: null, status: 'Pending' }; tasks.push(t); return ok(t); }
  if (seg[0] === 'housekeeping' && seg[3] === 'complete') { const t = tasks.find(x => x.taskId == seg[2]); if (t) { t.status = 'Completed'; t.completedAt = now(); } return ok(t || {}); }
  if (p === '/maintenance/issues' && m === 'POST') { const i = { issueId: nid(), roomId: body.roomId, reportedByStaffId: 3, description: body.description, priority: body.priority, status: 'Open', reportedAt: now(), assignedStaffId: body.assignedStaffId || null }; issues.push(i); return ok(i); }
  if (p === '/maintenance/issues/me' || p === '/admin/maintenance/issues') return ok(issues);
  if (seg[0] === 'maintenance' && m === 'PATCH') { const i = issues.find(x => x.issueId == seg[2]); if (i) Object.assign(i, body); return ok(i || {}); }
  // admin
  if (p === '/admin/rooms' && m === 'GET') return ok(rooms);
  if (p === '/admin/rooms' && m === 'POST') { const rt = roomTypes.find(t => t.roomTypeId == body.roomTypeId) || roomTypes[0]; const r = { roomId: nid(), ...body, roomType: rt }; rooms.push(r); return ok(r); }
  if (seg[0] === 'admin' && seg[1] === 'rooms' && seg[2]) { const i = rooms.findIndex(r => r.roomId == seg[2]); if (m === 'DELETE') { if (i >= 0) rooms[i].status = 'Maintenance'; return [204, null]; } if (i >= 0) Object.assign(rooms[i], body); return ok(rooms[i] || {}); }
  if (p === '/admin/staff' && m === 'GET') return ok(staff);
  if (p === '/admin/staff' && m === 'POST') { const s = { staffId: nid(), ...body }; staff.push(s); return ok(s); }
  if (seg[0] === 'admin' && seg[1] === 'staff' && seg[2]) { const s = staff.find(x => x.staffId == seg[2]); if (s) Object.assign(s, body); return ok(s || {}); }
  if (p === '/admin/policies' && m === 'GET') return ok(policies);
  if (p === '/admin/policies' && m === 'POST') { const x = { policyId: nid(), ...body }; policies.push(x); return ok(x); }
  if (seg[0] === 'admin' && seg[1] === 'policies' && seg[2]) { const x = policies.find(y => y.policyId == seg[2]); if (x) Object.assign(x, body); return ok(x || {}); }
  if (seg[0] === 'admin' && seg[1] === 'room-types') { const t = roomTypes.find(x => x.roomTypeId == seg[2]); if (t) t.basePrice = body.basePrice; return ok(t || {}); }
  if (p === '/admin/reports') return ok({ reportType: q.get('reportType'), from: q.get('from'), to: q.get('to'), generatedAt: now(), summary: { totalRevenue: 128500, currency: 'EGP', occupancyRate: 72.5, bookingCount: bookings.length, taskCompletionRate: 88 }, rows: bookings.map(b => ({ bookingReference: b.bookingReference, status: b.bookingStatus, checkIn: b.checkInDate, amount: b.priceAtBooking })) });
  return [404, { statusCode: 404, code: 'NOT_FOUND', message: `Mock: no route ${m} ${p}` }];
}

http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  let raw = ''; req.on('data', c => raw += c); req.on('end', () => {
    let body = {}; try { body = raw ? JSON.parse(raw) : {}; } catch {}
    const url = new URL(req.url, 'http://x');
    let out; try { out = route(req, url, body); } catch (e) { out = [500, { statusCode: 500, code: 'MOCK_ERROR', message: String(e) }]; }
    const [status, json, extra] = out;
    console.log(req.method, url.pathname, status);
    res.writeHead(status, { 'Content-Type': 'application/json', ...cors, ...(extra || {}) });
    res.end(json == null ? undefined : JSON.stringify(json));
  });
}).listen(PORT, () => console.log(`Mock API on http://localhost:${PORT}/api`));
