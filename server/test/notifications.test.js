// Run with a throwaway database, never the real one:
//   DB_NAME=sx_test npm test --prefix server
// The push services are replaced by a stand-in, so nothing leaves the machine.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

if (!/test/i.test(process.env.DB_NAME || '')) {
    console.error('Refusing to run: set DB_NAME to a test database (its name must contain "test").');
    process.exit(1);
}
process.env.VAPID_PUBLIC_KEY ||= 'test-public';
process.env.VAPID_PRIVATE_KEY ||= 'test-private';
process.env.SCHEDULER_ENABLED = 'false';

const { pool, query, one, insert, value } = await import('../src/db.js');
const { ensureSchema } = await import('../src/migrate.js');
const { sqlDateTime } = await import('../src/time.js');
const tz = await import('../src/services/tz.js');
const push = await import('../src/services/push.js');
const { notify, getPrefs, savePrefs, unreadCount, listNotifications, markRead, removeNotification } = await import('../src/services/notify.js');
const { limitLevel, afterCigarette } = await import('../src/services/alerts.js');
const { tick } = await import('../src/services/scheduler.js');

const sent = [];
let failWith = null;
push.setTransport(async (subscription) => {
    const code = typeof failWith === 'function' ? failWith(subscription) : failWith;
    if (code) throw Object.assign(new Error(`Received unexpected response code ${code}`), { statusCode: code });
    sent.push(subscription.endpoint);
    return { statusCode: 201 };
});

const b64u = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function fakeSubscription(name) {
    const ecdh = crypto.createECDH('prime256v1');
    ecdh.generateKeys();
    return { endpoint: `https://fcm.googleapis.com/fcm/send/${name}-${crypto.randomUUID()}`, keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(crypto.randomBytes(16)) }, device_name: name };
}

let seq = 0;
async function makeUser(prefs = {}) {
    const ts = sqlDateTime();
    seq += 1;
    const id = await insert('users', { name: `Test ${seq}`, email: `t${Date.now()}-${seq}@example.test`, password: 'x', created_at: ts, updated_at: ts });
    await insert('user_settings', { user_id: id, daily_limit: 10, price_per_cigarette: 15, quit_mode: 0, created_at: ts, updated_at: ts });
    // Quiet hours off unless a test asks for them, so the time the tests run at does not matter.
    await savePrefs(id, { quiet_hours_enabled: 0, timezone: 'UTC', ...prefs });
    return id;
}

before(async () => {
    const s = await ensureSchema();
    assert.equal(s.notifications, true);
    await query("DELETE FROM users WHERE email LIKE '%@example.test'");
});
after(async () => {
    await query("DELETE FROM users WHERE email LIKE '%@example.test'");
    await pool.end();
});

test('local time, windows and quiet hours', () => {
    const at = new Date('2026-12-18T02:35:00Z');
    assert.deepEqual(tz.localParts(at, 'Asia/Kolkata'), { date: '2026-12-18', minutes: 8 * 60 + 5, weekday: 5, time: '08:05' });
    assert.equal(tz.localParts(at, 'America/Los_Angeles').date, '2026-12-17');
    assert.equal(tz.localParts(at, 'Not/AZone').time, '02:35');
    assert.equal(tz.validTimeZone('Europe/Berlin'), true);
    assert.equal(tz.validTimeZone('Mars/Olympus'), false);

    assert.equal(tz.inWindow(485, 480, 45), true);
    assert.equal(tz.inWindow(479, 480, 45), false);
    assert.equal(tz.inWindow(525, 480, 45), false);
    assert.equal(tz.inWindow(10, 1430, 45), true, 'a window may run past midnight');

    const overnight = { quiet_hours_enabled: 1, quiet_hours_start: '22:00', quiet_hours_end: '07:00' };
    assert.equal(tz.inQuietHours(overnight, 23 * 60), true);
    assert.equal(tz.inQuietHours(overnight, 6 * 60 + 59), true);
    assert.equal(tz.inQuietHours(overnight, 7 * 60), false);
    assert.equal(tz.inQuietHours(overnight, 12 * 60), false);
    assert.equal(tz.inQuietHours({ ...overnight, quiet_hours_enabled: 0 }, 23 * 60), false);
    assert.equal(tz.inQuietHours({ quiet_hours_enabled: 1, quiet_hours_start: '13:00', quiet_hours_end: '15:00' }, 14 * 60), true);
});

test('limit levels', () => {
    assert.equal(limitLevel(7, 10), null);
    assert.equal(limitLevel(8, 10), 'limit_75');
    assert.equal(limitLevel(9, 10), 'limit_90');
    assert.equal(limitLevel(10, 10), 'limit_reached');
    assert.equal(limitLevel(11, 10), 'limit_exceeded');
    assert.equal(limitLevel(3, 4), 'limit_75');
    assert.equal(limitLevel(1, 0), null);
});

test('only real push services are accepted', () => {
    assert.equal(push.endpointAllowed('https://fcm.googleapis.com/fcm/send/abc'), true);
    assert.equal(push.endpointAllowed('https://updates.push.services.mozilla.com/wpush/v2/abc'), true);
    assert.equal(push.endpointAllowed('https://web.push.apple.com/abc'), true);
    assert.equal(push.endpointAllowed('https://wns2-pn1p.notify.windows.com/w/?token=abc'), true);
    assert.equal(push.endpointAllowed('http://fcm.googleapis.com/fcm/send/abc'), false);
    assert.equal(push.endpointAllowed('https://localhost/hook'), false);
    assert.equal(push.endpointAllowed('https://169.254.169.254/latest'), false);
    assert.equal(push.endpointAllowed('https://evil.example/fcm.googleapis.com'), false);
    assert.equal(push.endpointAllowed('https://fcm.googleapis.com.evil.example/x'), false);
    assert.throws(() => push.readSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/a', keys: { p256dh: 'short', auth: 'short' } }));
});

test('the same event is never announced twice', async () => {
    const user = await makeUser();
    const first = await notify(user, 'limit_reached', { title: 'a', message: 'b', dedupeKey: 'limit_reached:2026-12-18' });
    const second = await notify(user, 'limit_reached', { title: 'a', message: 'b', dedupeKey: 'limit_reached:2026-12-18' });
    assert.ok(first?.id);
    assert.equal(second, null);
    assert.equal(await unreadCount(user), 1);

    // Deleting it from the list does not bring it back.
    assert.equal(await removeNotification(user, first.id), true);
    assert.equal(await notify(user, 'limit_reached', { title: 'a', message: 'b', dedupeKey: 'limit_reached:2026-12-18' }), null);
    assert.equal((await listNotifications(user)).items.length, 0);

    // Twenty at once: still one.
    const burst = await Promise.all(Array.from({ length: 20 }, () => notify(user, 'limit_exceeded', { title: 'a', message: 'b', dedupeKey: 'limit_exceeded:2026-12-18' })));
    assert.equal(burst.filter(Boolean).length, 1);
});

test('preferences are respected', async () => {
    const user = await makeUser({ daily_limit_alerts: 0 });
    assert.equal(await notify(user, 'limit_75', { title: 'a', message: 'b' }), null, 'this kind is switched off');
    assert.ok(await notify(user, 'gap_achieved', { title: 'a', message: 'b' }), 'other kinds still arrive');
    await savePrefs(user, { notification_enabled: 0 });
    assert.equal(await notify(user, 'gap_achieved', { title: 'a', message: 'b' }), null, 'everything is switched off');
});

test('quiet hours keep the phone silent but the history complete', async () => {
    const user = await makeUser({ quiet_hours_enabled: 1, quiet_hours_start: '22:00', quiet_hours_end: '07:00', timezone: 'Asia/Kolkata' });
    await push.saveSubscription(user, fakeSubscription('phone'));
    sent.length = 0;
    // 18:30 UTC is midnight in India.
    const night = await notify(user, 'gap_achieved', { title: 'a', message: 'b', wait: true, now: new Date('2026-12-18T18:30:00Z') });
    assert.equal(night.push, 'quiet');
    assert.equal(sent.length, 0);
    // 06:30 UTC is noon in India.
    const day = await notify(user, 'gap_achieved', { title: 'a', message: 'b', wait: true, now: new Date('2026-12-18T06:30:00Z') });
    assert.equal(day.push, 'sent');
    assert.equal(sent.length, 1);
    assert.equal(await unreadCount(user), 2);
});

test('several devices, and nobody else\u2019s', async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    const phone = fakeSubscription('phone');
    const laptop = fakeSubscription('laptop');
    const bobs = fakeSubscription('bob');
    await push.saveSubscription(alice, phone);
    await push.saveSubscription(alice, laptop);
    await push.saveSubscription(alice, laptop); // the same browser again: still one row
    await push.saveSubscription(bob, bobs);
    assert.equal((await push.listDevices(alice)).length, 2);

    sent.length = 0;
    const r = await notify(alice, 'test', { title: 'a', message: 'b', wait: true });
    assert.equal(r.push, 'sent');
    assert.deepEqual([...sent].sort(), [phone.endpoint, laptop.endpoint].sort());
    assert.equal(await unreadCount(bob), 0);
    assert.equal(await markRead(bob, r.id), false, 'one person cannot mark another\u2019s notification');

    // Bob signs in on Alice's laptop: that browser now belongs to Bob only.
    await push.saveSubscription(bob, laptop);
    assert.equal((await push.listDevices(alice)).length, 1);
    assert.equal((await push.listDevices(bob)).length, 2);
});

test('an expired subscription is removed', async () => {
    const user = await makeUser();
    const gone = fakeSubscription('old-phone');
    const good = fakeSubscription('new-phone');
    await push.saveSubscription(user, gone);
    await push.saveSubscription(user, good);
    sent.length = 0;
    failWith = (s) => (s.endpoint === gone.endpoint ? 410 : null);
    const r = await notify(user, 'test', { title: 'a', message: 'b', wait: true });
    failWith = null;
    assert.equal(r.push, 'sent');
    const devices = await push.listDevices(user);
    assert.equal(devices.length, 1);
    assert.equal(devices[0].name, 'new-phone');
    const statuses = (await query('SELECT status, status_code FROM push_deliveries WHERE notification_id = ? ORDER BY status', [r.id])).map((d) => `${d.status}:${d.status_code}`);
    assert.deepEqual(statuses, ['expired:410', 'sent:201']);
});

test('a temporary failure is retried, then gives up', async () => {
    const user = await makeUser();
    await push.saveSubscription(user, fakeSubscription('phone'));
    sent.length = 0;
    failWith = 503;
    const r = await notify(user, 'limit_reached', { title: 'a', message: 'b', wait: true });
    assert.equal(r.push, 'queued');
    const row = () => one('SELECT * FROM push_deliveries WHERE notification_id = ?', [r.id]);
    assert.equal((await row()).status, 'retry');
    assert.equal((await row()).attempts, 1);

    // Not due yet.
    assert.equal((await push.processRetries(new Date())).due, 0);
    // Two minutes on, the service is back.
    failWith = null;
    const out = await push.processRetries(new Date(Date.now() + 2 * 60000));
    assert.deepEqual(out, { due: 1, sent: 1 });
    assert.equal((await row()).status, 'sent');
    assert.equal((await row()).attempts, 2);
    assert.equal(await value('SELECT push_state FROM notifications WHERE id = ?', [r.id]), 'sent');

    // A service that never recovers: four tries, then failed. The device is kept.
    failWith = 500;
    const r2 = await notify(user, 'limit_exceeded', { title: 'a', message: 'b', wait: true });
    const row2 = () => one('SELECT * FROM push_deliveries WHERE notification_id = ?', [r2.id]);
    for (const minutes of [2, 8, 25]) await push.processRetries(new Date(Date.now() + minutes * 60000));
    failWith = null;
    assert.equal((await row2()).status, 'failed');
    assert.equal((await row2()).attempts, 4);
    assert.equal((await push.listDevices(user)).length, 1);
});

test('limit alerts after logging', async () => {
    const user = await makeUser();
    const base = { limit: 10, dateKey: '2026-12-18', gapSeconds: null, targetGapMinutes: null, loggedAt: new Date(), offline: false };
    const kinds = [];
    for (let count = 1; count <= 13; count += 1) {
        const out = await afterCigarette(user, { ...base, eventId: count, count });
        if (out.limit) kinds.push(`${count}:${out.limit.type}`);
    }
    assert.deepEqual(kinds, ['8:limit_75', '9:limit_90', '10:limit_reached', '11:limit_exceeded']);
});

test('the scheduler: reminders at local time, once', async () => {
    const user = await makeUser({ timezone: 'Asia/Kolkata', morning_time: '08:00', evening_reminder: 0, quit_reminders: 0, weekly_report: 0 });
    const other = await makeUser({ timezone: 'America/New_York', morning_time: '08:00', evening_reminder: 0, quit_reminders: 0, weekly_report: 0 });
    const phone = fakeSubscription('phone');
    await push.saveSubscription(user, phone);
    await push.saveSubscription(other, fakeSubscription('phone'));
    const mine = async (id) => (await query("SELECT type FROM notifications WHERE user_id = ? AND type = 'morning'", [id])).length;

    // 02:35 UTC on a Friday: 08:05 in India, the evening before in New York.
    sent.length = 0;
    await tick(new Date('2026-12-18T02:35:00Z'));
    assert.equal(await mine(user), 1);
    assert.equal(await mine(other), 0);
    assert.equal(sent.filter((e) => e === phone.endpoint).length, 1);

    // The next minutes, and a restart later in the window: nothing more.
    await tick(new Date('2026-12-18T02:36:00Z'));
    await tick(new Date('2026-12-18T02:59:00Z'));
    assert.equal(await mine(user), 1);

    // Outside the window (the server was down all morning): skipped, not sent late.
    const late = await makeUser({ timezone: 'Asia/Kolkata', morning_time: '06:00', evening_reminder: 0, quit_reminders: 0, weekly_report: 0 });
    await push.saveSubscription(late, fakeSubscription('phone'));
    await tick(new Date('2026-12-18T02:40:00Z'));
    assert.equal(await mine(late), 0);

    // 13:05 UTC: 08:05 in New York.
    await tick(new Date('2026-12-18T13:05:00Z'));
    assert.equal(await mine(other), 1);
    assert.equal(await mine(user), 1);
});

test('the scheduler: target gap and delay', async () => {
    const user = await makeUser();
    await push.saveSubscription(user, fakeSubscription('phone'));
    await query('UPDATE user_settings SET target_gap_minutes = 60 WHERE user_id = ?', [user]);
    const smoked = new Date('2026-12-18T10:00:00Z');
    const ts = sqlDateTime(smoked);
    await insert('cigarette_events', { user_id: user, logged_at: ts, trigger_type: 'habit', created_at: ts, updated_at: ts });
    const types = async () => (await query("SELECT type FROM notifications WHERE user_id = ? AND category IN ('gap', 'quit') ORDER BY id", [user])).map((r) => r.type);

    await tick(new Date('2026-12-18T10:30:00Z'));
    assert.deepEqual(await types(), []);
    await tick(new Date('2026-12-18T10:49:00Z'));
    await tick(new Date('2026-12-18T10:50:00Z'));
    assert.deepEqual(await types(), ['gap_almost']);
    await tick(new Date('2026-12-18T11:00:30Z'));
    await tick(new Date('2026-12-18T11:01:30Z'));
    assert.deepEqual(await types(), ['gap_almost', 'gap_achieved']);

    // Long after the moment (say the feature was switched on days later): nothing.
    const old = await makeUser();
    await push.saveSubscription(old, fakeSubscription('phone'));
    await query('UPDATE user_settings SET target_gap_minutes = 60 WHERE user_id = ?', [old]);
    await insert('cigarette_events', { user_id: old, logged_at: ts, trigger_type: 'habit', created_at: ts, updated_at: ts });
    await tick(new Date('2026-12-18T15:00:00Z'));
    assert.equal(Number(await value('SELECT COUNT(*) FROM notifications WHERE user_id = ?', [old])), 0);

    // A delay timer that ran out a minute ago.
    const now = new Date();
    await query('UPDATE user_settings SET delay_started_at = ?, delay_locked_until = ?, delay_planned_minutes = 10 WHERE user_id = ?', [
        sqlDateTime(new Date(now.getTime() - 11 * 60000)),
        sqlDateTime(new Date(now.getTime() - 60000)),
        user,
    ]);
    await tick(now);
    await tick(new Date(now.getTime() + 60000));
    assert.deepEqual((await types()).filter((t) => t === 'delay_completed'), ['delay_completed']);
});

test('preferences are created with sensible defaults', async () => {
    const ts = sqlDateTime();
    const id = await insert('users', { name: 'Fresh', email: `fresh${Date.now()}@example.test`, password: 'x', created_at: ts, updated_at: ts });
    const p = await getPrefs(id);
    assert.equal(Number(p.notification_enabled), 1);
    assert.equal(p.morning_time, '08:00');
    assert.equal(p.quiet_hours_start, '22:00');
    assert.equal(p.timezone, 'UTC');
});
