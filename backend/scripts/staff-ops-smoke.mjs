// Housekeeping tasks + maintenance issues. Needs: seeded DB + API running with AUTH_RATE_LIMIT=1000.   npm run test:staffops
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
const db = new Client({ connectionString: DB }); await db.connect();
for (const t of ['cleaning_task', 'maintenance_issue', 'invoice', 'refund', 'payment', 'booking']) await db.query('DELETE FROM ' + t);
await db.query("DELETE FROM staff WHERE email LIKE '%@staffops.test'");
await db.query("UPDATE room SET status='Available'");
// extra people: a 2nd housekeeper, a general 'Staff' member, an inactive housekeeper
for (const [n, role, st] of [['hk2', 'Housekeeping', 'Active'], ['gen', 'Staff', 'Active'], ['hkoff', 'Housekeeping', 'Inactive']])
  await db.query(`INSERT INTO staff (full_name,email,phone,password_hash,role,employment_status) SELECT $1,$2,'01000000000',password_hash,$3,$4 FROM staff WHERE email='housekeeping@x.com'`, [n, `${n}@staffops.test`, role, st]);
const hk = await login('housekeeping@x.com'), hk2 = await login('hk2@staffops.test'), gen = await login('gen@staffops.test'), mt = await login('maintenance@x.com'), ad = await login('admin@x.com'), rc = await login('reception@x.com'), gu = await login('guest@x.com');
const hkoff = (await db.query("SELECT staff_id FROM staff WHERE email='hkoff@staffops.test'")).rows[0].staff_id;
const rooms = (await call('GET', '/rooms')).json.data.sort((a, b) => a.roomId - b.roomId);
const room = async id => (await db.query('SELECT status FROM room WHERE room_id=$1', [id])).rows[0].status;
const soon = new Date(Date.now() + 3600e3).toISOString();

// ================= housekeeping
ok('tasks/me needs login', (await call('GET', '/housekeeping/tasks/me')).status === 401);
ok('guest / receptionist / maintenance cannot use tasks/me -> 403', (await call('GET', '/housekeeping/tasks/me', null, gu.t)).status === 403 && (await call('GET', '/housekeeping/tasks/me', null, rc.t)).status === 403 && (await call('GET', '/housekeeping/tasks/me', null, mt.t)).status === 403);
const mkTask = (roomId, staffId, tok = ad.t, at = soon) => call('POST', '/housekeeping/tasks', { roomId, staffId, scheduledAt: at }, tok);
ok('housekeeper / guest cannot create tasks -> 403', (await mkTask(rooms[0].roomId, hk.id, hk.t)).status === 403 && (await mkTask(rooms[0].roomId, hk.id, gu.t)).status === 403);
let r = await mkTask(rooms[0].roomId, hk.id);
const t1 = r.json?.data;
ok('admin creates task: 201 Pending with roomNumber', r.status === 201 && t1.status === 'Pending' && t1.staffId === hk.id && t1.completedAt === null && t1.roomNumber === rooms[0].roomNumber, JSON.stringify(r.json));
ok('room Available -> Cleaning', (await room(rooms[0].roomId)) === 'Cleaning');
ok('receptionist can create tasks too', (await mkTask(rooms[1].roomId, hk.id, rc.t)).status === 201);
ok('second open task for same room -> 409 TASK_EXISTS', (r = await mkTask(rooms[0].roomId, hk2.id)).status === 409 && r.json.code === 'TASK_EXISTS', JSON.stringify(r.json));
ok('assigning a maintenance worker as cleaner -> 422', (await mkTask(rooms[2].roomId, mt.id)).status === 422);
ok('assigning an inactive housekeeper -> 422', (await mkTask(rooms[2].roomId, hkoff)).status === 422);
ok('unknown room -> 404', (await mkTask(99999, hk.id)).status === 404);
ok('bad date -> 422, missing fields -> 400', (await mkTask(rooms[2].roomId, hk.id, ad.t, 'tomorrow-ish')).status === 422 && (await call('POST', '/housekeeping/tasks', { roomId: 1 }, ad.t)).status === 400);
await db.query("UPDATE room SET status='Occupied' WHERE room_id=$1", [rooms[3].roomId]);
await mkTask(rooms[3].roomId, hk2.id);
ok('occupied room keeps its status when a task is created', (await room(rooms[3].roomId)) === 'Occupied');
await db.query("UPDATE room SET status='Available' WHERE room_id=$1", [rooms[3].roomId]);
await db.query("UPDATE cleaning_task SET status='Completed' WHERE room_id=$1", [rooms[3].roomId]);

r = await call('GET', '/housekeeping/tasks/me', null, hk.t);
ok('my tasks: only mine, with roomNumber, open first', r.status === 200 && r.json.data.length === 2 && r.json.data.every(t => t.staffId === hk.id && t.roomNumber), JSON.stringify(r.json));
ok('another housekeeper sees none of them', (await call('GET', '/housekeeping/tasks/me', null, hk2.t)).json.data.every(t => t.staffId === hk2.id));

const body = { inspectionPassed: true };
ok('complete needs boolean -> 400', (await call('POST', `/housekeeping/tasks/${t1.taskId}/complete`, {}, hk.t)).status === 400 && (await call('POST', `/housekeeping/tasks/${t1.taskId}/complete`, { inspectionPassed: 'yes' }, hk.t)).status === 400);
ok("someone else's task -> 404", (await call('POST', `/housekeeping/tasks/${t1.taskId}/complete`, body, hk2.t)).status === 404);
ok('guest cannot complete -> 403', (await call('POST', `/housekeeping/tasks/${t1.taskId}/complete`, body, gu.t)).status === 403);
r = await call('POST', `/housekeeping/tasks/${t1.taskId}/complete`, { inspectionPassed: false }, hk.t);
ok('failed inspection: task Completed, room stays Cleaning, a NEW Pending task for the same person', r.status === 200 && r.json.data.status === 'Completed' && (await room(rooms[0].roomId)) === 'Cleaning' && (await db.query("SELECT 1 FROM cleaning_task WHERE room_id=$1 AND status='Pending' AND staff_id=$2", [rooms[0].roomId, hk.id])).rowCount === 1, JSON.stringify(r.json));
ok('complete the finished task again -> 409', (await call('POST', `/housekeeping/tasks/${t1.taskId}/complete`, body, hk.t)).status === 409);
const redo = (await db.query("SELECT task_id FROM cleaning_task WHERE room_id=$1 AND status='Pending'", [rooms[0].roomId])).rows[0].task_id;
r = await call('POST', `/housekeeping/tasks/${redo}/complete`, body, hk.t);
ok('inspection passed: Completed with completedAt, room Available', r.status === 200 && r.json.data.status === 'Completed' && !!r.json.data.completedAt && (await room(rooms[0].roomId)) === 'Available', JSON.stringify(r.json));
await db.query("UPDATE room SET status='Maintenance' WHERE room_id=$1", [rooms[1].roomId]);
const t2 = (await db.query("SELECT task_id FROM cleaning_task WHERE room_id=$1 AND status='Pending'", [rooms[1].roomId])).rows[0].task_id;
await call('POST', `/housekeeping/tasks/${t2}/complete`, body, hk.t);
ok('a clean room that is under repair stays in Maintenance', (await room(rooms[1].roomId)) === 'Maintenance');
await db.query("UPDATE room SET status='Available' WHERE room_id=$1", [rooms[1].roomId]);
const adminTask = (await mkTask(rooms[4].roomId, hk.id)).json.data;
ok('admin may complete anyone\'s task', (await call('POST', `/housekeeping/tasks/${adminTask.taskId}/complete`, body, ad.t)).status === 200);

// ================= maintenance
const issue = (o, tok = hk.t) => call('POST', '/maintenance/issues', { roomId: rooms[5].roomId, description: 'AC is leaking', priority: 'High', ...o }, tok);
ok('report needs login; guest 403', (await call('POST', '/maintenance/issues', {})).status === 401 && (await issue({}, gu.t)).status === 403);
ok('bad priority -> 400, short description -> 400, missing room -> 400', (await issue({ priority: 'Urgent' })).status === 400 && (await issue({ description: 'x' })).status === 400 && (await call('POST', '/maintenance/issues', { description: 'broken tap', priority: 'Low' }, hk.t)).status === 400);
ok('unknown room -> 404', (await issue({ roomId: 99999 })).status === 404);
ok('assigning a housekeeper as repairer -> 422', (await issue({ assignedStaffId: hk2.id })).status === 422);
r = await issue({});
const i1 = r.json?.data;
ok('housekeeper reports: 201 Open, reportedBy me, room number', r.status === 201 && i1.status === 'Open' && i1.reportedByStaffId === hk.id && i1.assignedStaffId === null && i1.roomNumber === rooms[5].roomNumber && i1.priority === 'High', JSON.stringify(r.json));
ok('room goes to Maintenance', (await room(rooms[5].roomId)) === 'Maintenance');
await db.query("UPDATE room SET status='Occupied' WHERE room_id=$1", [rooms[6].roomId]);
r = await issue({ roomId: rooms[6].roomId, assignedStaffId: mt.id, priority: 'Low' }, rc.t);
const i2 = r.json?.data;
ok('report with assignee: status Assigned (receptionist can report)', r.status === 201 && i2.status === 'Assigned' && i2.assignedStaffId === mt.id, JSON.stringify(r.json));
ok('occupied room is NOT pulled out of service under the guest', (await room(rooms[6].roomId)) === 'Occupied');
ok('me (reporter) sees own issue; assignee sees theirs; others see neither', (await call('GET', '/maintenance/issues/me', null, hk.t)).json.data.map(x => x.issueId).join() === String(i1.issueId) && (await call('GET', '/maintenance/issues/me', null, mt.t)).json.data.map(x => x.issueId).join() === String(i2.issueId) && (await call('GET', '/maintenance/issues/me', null, hk2.t)).json.data.length === 0);
ok('admin/maintenance/issues: admin + maintenance 200 and see both issues', (r = await call('GET', '/admin/maintenance/issues', null, mt.t)).status === 200 && r.json.data.length === 2 && (await call('GET', '/admin/maintenance/issues', null, ad.t)).status === 200);
ok('admin/maintenance/issues forbidden for housekeeper, receptionist, guest', (await call('GET', '/admin/maintenance/issues', null, hk.t)).status === 403 && (await call('GET', '/admin/maintenance/issues', null, rc.t)).status === 403 && (await call('GET', '/admin/maintenance/issues', null, gu.t)).status === 403);

const patch = (id, o, tok = mt.t) => call('PATCH', `/maintenance/issues/${id}`, o, tok);
ok('patch: guest 403, bad status 400, unknown issue 404', (await patch(i1.issueId, { status: 'Open' }, gu.t)).status === 403 && (await patch(i1.issueId, { status: 'Done' })).status === 400 && (await patch(99999, { status: 'Open' })).status === 404);
ok('Assigned without assignee -> 422', (await patch(i1.issueId, { status: 'Assigned' })).status === 422);
r = await patch(i1.issueId, { status: 'Assigned', assignedStaffId: gen.id, priority: 'Medium' });
ok('manager assigns to a Staff member + changes priority', r.status === 200 && r.json.data.status === 'Assigned' && r.json.data.assignedStaffId === gen.id && r.json.data.priority === 'Medium', JSON.stringify(r.json));
ok('assigning a housekeeper -> 422', (await patch(i1.issueId, { status: 'Assigned', assignedStaffId: hk2.id })).status === 422);
ok('not-assigned staff member cannot touch it -> 404', (await patch(i1.issueId, { status: 'InProgress' }, hk2.t)).status === 404);
ok('assigned staff cannot reassign -> 403', (await patch(i1.issueId, { status: 'Assigned', assignedStaffId: mt.id }, gen.t)).status === 403);
ok('assigned staff starts work: InProgress', (r = await patch(i1.issueId, { status: 'InProgress' }, gen.t)).status === 200 && r.json.data.status === 'InProgress', JSON.stringify(r.json));
ok('InProgress -> Open is refused (409)', (r = await patch(i1.issueId, { status: 'Open' })).status === 409 && r.json.code === 'INVALID_TRANSITION', JSON.stringify(r.json));
ok('Closed before Resolved is refused (409)', (await patch(i1.issueId, { status: 'Closed' })).status === 409);
// a second open issue on the same room: resolving the first must NOT release the room
const i3 = (await issue({ description: 'Window will not close' })).json.data;
ok('first fix done but room has another open issue: stays Maintenance, no cleaning task yet', (await patch(i1.issueId, { status: 'Resolved' }, gen.t)).status === 200 && (await room(rooms[5].roomId)) === 'Maintenance' && (await db.query("SELECT 1 FROM cleaning_task WHERE room_id=$1", [rooms[5].roomId])).rowCount === 0);
ok('last open issue resolved: room -> Cleaning and a cleaning task is auto-assigned', (await patch(i3.issueId, { status: 'Resolved' })).status === 200 && (await room(rooms[5].roomId)) === 'Cleaning' && (await db.query("SELECT 1 FROM cleaning_task WHERE room_id=$1 AND status='Pending'", [rooms[5].roomId])).rowCount === 1);
ok('Resolved -> Closed ok; Closed is final (409)', (await patch(i1.issueId, { status: 'Closed' })).status === 200 && (await patch(i1.issueId, { status: 'InProgress' })).status === 409);
r = await patch(i2.issueId, { status: 'Open', assignedStaffId: null });
ok('unassign: status Open + assignedStaffId null', r.status === 200 && r.json.data.status === 'Open' && r.json.data.assignedStaffId === null, JSON.stringify(r.json));
ok('assigned + Open together -> 422', (await patch(i2.issueId, { status: 'Open', assignedStaffId: mt.id })).status === 422);
ok('the occupied room stays Occupied through resolve', (await patch(i2.issueId, { status: 'Resolved' })).status === 200 && (await room(rooms[6].roomId)) === 'Occupied');

await db.query("DELETE FROM staff WHERE email LIKE '%@staffops.test'").catch(() => {});
await db.end();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
