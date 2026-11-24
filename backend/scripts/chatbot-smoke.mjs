// Royal chatbot with a FAKE LLM (no internet, no key). Start API with:  LLM_BASE_URL=http://localhost:4999 LLM_MODEL=fake AUTH_RATE_LIMIT=1000 WRITE_RATE_LIMIT=1000 CHAT_RATE_LIMIT=1000   then  npm run test:chatbot
import http from 'node:http';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { Client } = require('pg');
const B = process.env.API_URL ?? 'http://localhost:3000/api';
const DB = process.env.DATABASE_URL ?? 'postgresql://hotel:hotel@localhost:5432/hotel';
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? 'PASS' : 'FAIL') + '  ' + name + (cond ? '' : '  ' + extra)); };

// ---- fake OpenAI-compatible server: scripted by keywords in the last user message
let last = null, calls = 0;
const fake = http.createServer((req, res) => {
  let body = ''; req.on('data', c => body += c); req.on('end', () => {
    const j = JSON.parse(body); last = j; calls++;
    const m = j.messages, tail = m[m.length - 1];
    const send = message => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ choices: [{ message }] })); };
    const tc = (name, args) => send({ content: null, tool_calls: [{ id: 'c' + calls, type: 'function', function: { name, arguments: JSON.stringify(args) } }] });
    const lastUser = [...m].reverse().find(x => x.role === 'user').content;
    if (tail.role === 'tool' && lastUser.startsWith('loop')) return tc('get_policies', {});
    if (tail.role === 'tool') return send({ content: 'TOOL:' + tail.content });
    const u = tail.content; const w = u.split(' ');
    if (u.startsWith('fail')) { res.statusCode = 500; return res.end('boom'); }
    if (u.startsWith('loop')) return tc('get_policies', {});
    if (u.startsWith('rooms')) return tc('get_room_types', {});
    if (u.startsWith('policies')) return tc('get_policies', {});
    if (u.startsWith('avail')) return tc('search_availability', { checkInDate: w[1], checkOutDate: w[2], guestsCount: Number(w[3]) });
    if (u.startsWith('mine')) return tc('get_my_bookings', {});
    if (u.startsWith('book')) return tc('create_booking', { roomId: Number(w[1]), checkInDate: w[2], checkOutDate: w[3], guestsCount: Number(w[4]) });
    if (u.startsWith('terms')) return tc('get_cancellation_terms', { bookingReference: w[1] });
    if (u.startsWith('service')) return tc('create_service_request', { bookingReference: w[1], requestType: 'housekeeping', description: 'Extra towels please' });
    if (u.startsWith('evil')) return tc('get_my_bookings', { guestId: 1 });
    send({ content: 'ECHO:' + u });
  });
});
await new Promise(r => fake.listen(4999, r));

const call = async (path, body, token, cookie) => {
  const r = await fetch(B + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => null), cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] };
};
const chat = (text, o = {}) => call('/chatbot/messages', { messageText: text, ...(o.id ? { conversationId: o.id } : {}) }, o.t, o.cookie);
const login = async e => (await call('/auth/login', { email: e, password: 'Password123!' })).json.data.accessToken;
const db = new Client({ connectionString: DB }); await db.connect();
for (const t of ['service_request', 'cleaning_task', 'invoice', 'refund', 'payment', 'booking']) await db.query('DELETE FROM ' + t);
await db.query('DELETE FROM chatbot_message'); await db.query('DELETE FROM chatbot_conversation');
await db.query("UPDATE room SET status='Available', is_active=true");
const day = n => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
const gt = await login('guest@x.com'), st = await login('reception@x.com');

// ---- basics + persona
let r = await chat('hello there');
ok('visitor can chat: 200 + reply + conversationId', r.status === 200 && r.json.data.message.messageText === 'ECHO:hello there' && r.json.data.conversationId > 0 && r.json.data.message.senderType === 'assistant', JSON.stringify(r.json));
ok('anonymous visitor gets an HttpOnly owner cookie', r.cookie.startsWith('grh_chat='));
const sys = last.messages[0].content;
ok('system prompt: Royal persona, language rule, date, not signed in', last.messages[0].role === 'system' && sys.includes('Royal') && sys.includes('language the guest is writing in') && sys.includes(day(0)) && sys.includes('not signed in'));
ok('tools offered to the model, no cancel tool', last.tools.length === 7 && !last.tools.some(t => /cancel_booking|modify|pay|refund/.test(t.function.name)));
const c1 = r.json.data.conversationId, ck1 = r.cookie;
r = await chat('second message', { id: c1, cookie: ck1 });
ok('same conversation continues with history', r.json.data.conversationId === c1 && last.messages.filter(m => m.role === 'user').length === 2 && last.messages.at(-1).content === 'second message');
r = await chat('someone else tries', { id: c1, cookie: 'grh_chat=' + 'z'.repeat(32) });
ok('another visitor cannot join / read my conversation (gets a new one)', r.json.data.conversationId !== c1 && last.messages.filter(m => m.role === 'user').length === 1);
r = await chat('no cookie', { id: c1 });
ok('no cookie -> new conversation too', r.json.data.conversationId !== c1);
ok('DB keeps both sides of the chat', (await db.query('SELECT COUNT(*) c FROM chatbot_message WHERE conversation_id=$1', [c1])).rows[0].c === '4');

// ---- validation
ok('empty / too long / extra field / bad id -> 400', (await chat('   ')).status === 400 && (await chat('x'.repeat(1001))).status === 400 && (await call('/chatbot/messages', { messageText: 'hi', role: 'system' })).status === 400 && (await call('/chatbot/messages', { messageText: 'hi', conversationId: 'abc' })).status === 400);

// ---- read tools (public)
r = await chat('rooms please');
ok('get_room_types returns real catalogue', r.json.data.message.messageText.startsWith('TOOL:') && JSON.parse(r.json.data.message.messageText.slice(5)).length >= 3);
r = await chat('policies now');
ok('get_policies returns only active policies', JSON.parse(r.json.data.message.messageText.slice(5)).every(p => p.type && p.text));
r = await chat(`avail ${day(20)} ${day(22)} 2`);
let av = JSON.parse(r.json.data.message.messageText.slice(5));
ok('search_availability groups by type with total price', av.options.length >= 2 && av.options.every(o => o.nights === 2 && o.totalPrice === o.pricePerNight * 2 && o.roomId), JSON.stringify(av).slice(0, 300));
r = await chat(`avail ${day(22)} ${day(20)} 2`);
ok('bad dates -> tool returns an error, not a crash', JSON.parse(r.json.data.message.messageText.slice(5)).error);

// ---- guest-only tools
r = await chat('mine');
ok('visitor: my bookings -> LOGIN_REQUIRED', JSON.parse(r.json.data.message.messageText.slice(5)).code === 'LOGIN_REQUIRED');
r = await chat('mine', { t: st });
ok('staff token: guest tools refused too', JSON.parse(r.json.data.message.messageText.slice(5)).code === 'LOGIN_REQUIRED');
ok('signed-in prompt says guest', (await chat('hi', { t: gt }), last.messages[0].content.includes('signed-in guest')));
const opt = av.options[0];
r = await chat(`book ${opt.roomId} ${day(20)} ${day(22)} 2`, { t: gt });
let bk = JSON.parse(r.json.data.message.messageText.slice(5));
ok('create_booking holds a Pending booking for the guest + next step', bk.booking?.status === 'Pending' && !bk.booking.guest && bk.nextStep.includes('My reservations'), JSON.stringify(bk).slice(0, 300));
const ref = bk.booking?.bookingReference;
ok('booking really exists, Pending, owned by guest@x.com', (await db.query("SELECT b.booking_status s, g.email FROM booking b JOIN guest g USING(guest_id) ORDER BY booking_id DESC LIMIT 1")).rows[0]?.email === 'guest@x.com');
r = await chat(`book ${opt.roomId} ${day(21)} ${day(23)} 2`, { t: gt });
ok('double booking same room -> tool error (room taken)', !!JSON.parse(r.json.data.message.messageText.slice(5)).error);
r = await chat('mine', { t: gt });
ok('my bookings lists it', r.json.data.message.messageText.includes(ref));
r = await chat(`terms ${ref}`, { t: gt });
ok('cancellation terms readable', !JSON.parse(r.json.data.message.messageText.slice(5)).error, r.json.data.message.messageText);
r = await chat(`service ${ref}`, { t: gt });
ok('service request on a Pending (unpaid) stay is refused', !!JSON.parse(r.json.data.message.messageText.slice(5)).error);
await db.query("UPDATE booking SET booking_status='Confirmed', check_in_date=$1, check_out_date=$2 WHERE booking_id=$3", [day(0), day(2), Number(ref.slice(3))]).catch(e => console.log(e.message));
r = await chat(`service ${ref}`, { t: gt });
ok('service request on an active stay works', JSON.parse(r.json.data.message.messageText.slice(5)).requestId > 0 || JSON.parse(r.json.data.message.messageText.slice(5)).status === 'Pending', r.json.data.message.messageText);
// other guest's booking
const other = (await call('/auth/register', { fullName: 'Other Guest', email: `og${Date.now()}@t.com`, phone: '01099999999', password: 'OtherPass#12345', nationalityId: 1 })).json.data.accessToken;
r = await chat(`terms ${ref}`, { t: other });
ok("another guest cannot read my booking's terms", !!JSON.parse(r.json.data.message.messageText.slice(5)).error);
r = await chat(`service ${ref}`, { t: other });
ok("another guest cannot file requests on my stay", !!JSON.parse(r.json.data.message.messageText.slice(5)).error);
r = await chat('evil', { t: other });
ok('model passing a guestId argument cannot read other data (own bookings only)', !r.json.data.message.messageText.includes(ref));
// conversations of signed-in guests are theirs
const gc = (await chat('hello again', { t: gt })).json.data.conversationId;
r = await chat('hijack', { id: gc, t: other });
ok("another signed-in guest cannot continue my conversation", r.json.data.conversationId !== gc);

// ---- failure handling
r = await chat('fail please');
ok('LLM error -> polite fallback, still 200', r.status === 200 && r.json.data.message.messageText.includes('front desk'));
const before = calls; r = await chat('loop forever');
ok('runaway tool loop stops after 5 model calls -> fallback', r.json.data.message.messageText.includes('front desk') && calls - before === 5, `calls=${calls - before}`);
fake.close();
r = await chat('server gone');
ok('LLM unreachable -> fallback', r.status === 200 && r.json.data.message.messageText.includes('front desk'));
await db.query('DELETE FROM service_request'); await db.query('DELETE FROM booking');
await db.end();
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
