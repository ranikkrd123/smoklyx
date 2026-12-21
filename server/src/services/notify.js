// Notifications: each person's preferences, the history they see in the app, and the
// one door every notification goes through, so preferences, quiet hours and the
// "never twice for the same event" rule are applied in a single place.
import { pool, one, update, query } from '../db.js';
import { sqlDateTime } from '../time.js';
import { schema } from '../migrate.js';
import { pushReady, deliver, deviceCount } from './push.js';
import { localParts, inQuietHours, validTimeZone } from './tz.js';
import { EMAIL_TOGGLES, wantsEmail, emailNotification } from './email.js';

/**
 * Every kind of notification: the group it is filed under in the app and the
 * preference that switches it off. Kinds with no preference are always kept.
 */
export const TYPES = {
    limit_75: { category: 'limit', pref: 'daily_limit_alerts' },
    limit_90: { category: 'limit', pref: 'daily_limit_alerts' },
    limit_reached: { category: 'limit', pref: 'daily_limit_alerts' },
    limit_exceeded: { category: 'limit', pref: 'daily_limit_alerts' },
    gap_almost: { category: 'gap', pref: 'target_gap_alerts' },
    gap_achieved: { category: 'gap', pref: 'target_gap_alerts' },
    gap_reminder: { category: 'gap', pref: 'target_gap_alerts' },
    morning: { category: 'reminder', pref: 'morning_reminder' },
    afternoon: { category: 'reminder', pref: 'afternoon_reminder' },
    evening: { category: 'reminder', pref: 'evening_reminder' },
    risk_time: { category: 'reminder', pref: 'risk_alerts' },
    delay_completed: { category: 'quit', pref: 'quit_reminders' },
    delay_encouragement: { category: 'quit', pref: 'quit_reminders' },
    quit_goal: { category: 'quit', pref: 'quit_reminders' },
    weekly_report: { category: 'report', pref: 'weekly_report' },
    test: { category: 'system', pref: null },
    announcement: { category: 'system', pref: null },
};

export const CATEGORIES = ['limit', 'gap', 'reminder', 'quit', 'report', 'system'];
export const SOUNDS = ['default', 'sound', 'silent'];
export const TOGGLES = ['notification_enabled', 'daily_limit_alerts', 'target_gap_alerts', 'morning_reminder', 'afternoon_reminder', 'evening_reminder', 'quit_reminders', 'weekly_report', 'quiet_hours_enabled', 'timezone_auto'];
// Switches that arrived with later database updates; each is offered only once its column exists.
export const SMART_TOGGLES = ['risk_alerts'];
export const CLOCKS = ['morning_time', 'afternoon_time', 'evening_time', 'quit_goal_time', 'quiet_hours_start', 'quiet_hours_end'];

// ---- Preferences ------------------------------------------------------------

/** A person's preferences, created with the defaults the first time they are needed. */
export async function getPrefs(userId) {
    let row = await one('SELECT * FROM notification_preferences WHERE user_id = ? LIMIT 1', [userId]);
    if (!row) {
        const ts = sqlDateTime();
        await pool.query('INSERT IGNORE INTO notification_preferences (user_id, created_at, updated_at) VALUES (?, ?, ?)', [userId, ts, ts]);
        row = await one('SELECT * FROM notification_preferences WHERE user_id = ? LIMIT 1', [userId]);
    }
    return row;
}

export async function savePrefs(userId, changes) {
    await getPrefs(userId);
    if (Object.keys(changes).length) await update('notification_preferences', { ...changes, updated_at: sqlDateTime() }, 'user_id = ?', [userId]);
    return getPrefs(userId);
}

/** The shape the settings screen reads. */
export function publicPrefs(p) {
    const out = { timezone: p.timezone, sound: p.sound };
    for (const key of TOGGLES) out[key] = !!Number(p[key]);
    for (const key of CLOCKS) out[key] = p[key];
    for (const key of EMAIL_TOGGLES) out[key] = schema.emailPrefs ? !!Number(p[key]) : false;
    for (const key of SMART_TOGGLES) out[key] = schema.smart ? !!Number(p[key]) : false;
    return out;
}

/** The device reports its zone; it is kept only while the person has left the choice on automatic. */
export async function noteDeviceTimeZone(userId, tz) {
    if (!validTimeZone(tz)) return null;
    const prefs = await getPrefs(userId);
    if (Number(prefs.timezone_auto) && prefs.timezone !== tz) return savePrefs(userId, { timezone: tz });
    return prefs;
}

// ---- Sending ----------------------------------------------------------------

const clip = (s, n) => {
    const text = String(s ?? '').trim();
    return text.length > n ? `${text.slice(0, n - 1)}\u2026` : text;
};

/**
 * Record a notification and, where allowed, push it to the person's devices.
 *
 *   dedupeKey  the event this is about ("limit_reached:2026-12-18"). A second call with the
 *              same key for the same person does nothing, whoever makes it and whenever.
 *   push       false keeps it in the app's history only.
 *   force      skips quiet hours (used for the "send a test" button).
 *   now        the moment to judge quiet hours by (the scheduler passes its own clock).
 *   wait       true waits for the push services to answer; otherwise that happens in the background.
 *
 * The few kinds that can also go by e-mail are sent there when the person has switched that on.
 * An e-mail waits in an inbox, so quiet hours do not hold it back.
 *
 * Returns { id, push } or null when nothing was created (switched off, or already sent).
 * push is one of: sent, queued, failed, quiet, off, no_device, none.
 */
export async function notify(userId, type, { title, message, url = '/notifications', dedupeKey = null, push = true, force = false, wait = false, prefs: given = null, now = new Date() } = {}) {
    const def = TYPES[type];
    if (!def || !schema.notifications) return null;
    const prefs = given ?? (await getPrefs(userId));
    if (!prefs) return null;
    const enabled = !!Number(prefs.notification_enabled);
    if (def.pref && (!enabled || !Number(prefs[def.pref]))) return null;

    const ts = sqlDateTime();
    const row = { user_id: userId, title: clip(title, 160), message: clip(message, 600), type, category: def.category, url: clip(url, 255) };
    const [res] = await pool.query(
        'INSERT IGNORE INTO notifications (user_id, title, message, type, category, url, dedupe_key, push_state, sent_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [row.user_id, row.title, row.message, row.type, row.category, row.url, dedupeKey ? clip(dedupeKey, 120) : null, 'none', ts, ts],
    );
    // Somebody already told them about this event.
    if (!res.affectedRows) return null;
    row.id = res.insertId;

    if (wantsEmail(type, prefs)) {
        const mail = emailNotification(userId, row).catch((err) => console.error(`E-mail for "${type}" was not sent:`, err.code || err.message));
        if (wait) await mail;
    }

    let state = 'none';
    if (push) {
        if (!pushReady() || (!enabled && !force)) state = 'off';
        else if (!force && inQuietHours(prefs, localParts(now, prefs.timezone).minutes)) state = 'quiet';
        else if (!(await deviceCount(userId))) state = 'no_device';
        else state = 'queued';
    }
    if (state !== 'none') await update('notifications', { push_state: state }, 'id = ?', [row.id]);

    if (state === 'queued') {
        const job = deliver(row, prefs)
            .then((r) => {
                state = r.state;
                return update('notifications', { push_state: r.state }, 'id = ?', [row.id]);
            })
            .catch((err) => console.error('Push delivery failed:', err.code || err.message));
        if (wait) await job;
    }
    return { id: row.id, push: state };
}

/** Like notify(), for places where a notification must never get in the way of the main job. */
export async function notifyQuietly(userId, type, options) {
    try {
        return await notify(userId, type, options);
    } catch (err) {
        console.error(`Notification "${type}" was not created:`, err.code || err.message);
        return null;
    }
}

// ---- History ----------------------------------------------------------------

export const unreadCount = async (userId) =>
    Number((await one('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND deleted_at IS NULL AND read_at IS NULL', [userId]))?.n ?? 0);

export function publicNotification(n) {
    return { id: n.id, title: n.title, message: n.message, type: n.type, category: n.category, url: n.url, read: n.read_at !== null, sent_at: n.sent_at ? `${String(n.sent_at).replace(' ', 'T')}Z` : null, push: n.push_state };
}

export async function listNotifications(userId, { category = null, unreadOnly = false, before = null, limit = 20 } = {}) {
    const where = ['user_id = ?', 'deleted_at IS NULL'];
    const params = [userId];
    if (category) {
        where.push('category = ?');
        params.push(category);
    }
    if (unreadOnly) where.push('read_at IS NULL');
    if (before) {
        where.push('id < ?');
        params.push(before);
    }
    const rows = await query(`SELECT * FROM notifications WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ?`, [...params, limit + 1]);
    const more = rows.length > limit;
    const items = rows.slice(0, limit).map(publicNotification);
    return { items, next_before: more ? items[items.length - 1].id : null };
}

/** Unread totals per group, for the filter chips. */
export async function unreadByCategory(userId) {
    const rows = await query('SELECT category, COUNT(*) AS n FROM notifications WHERE user_id = ? AND deleted_at IS NULL AND read_at IS NULL GROUP BY category', [userId]);
    return Object.fromEntries(rows.map((r) => [r.category, Number(r.n)]));
}

// Every change below names the owner in its WHERE, so one person can never touch another's rows.
export async function markRead(userId, id, read = true) {
    const [res] = await pool.query(`UPDATE notifications SET read_at = ${read ? '?' : 'NULL'} WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, read ? [sqlDateTime(), id, userId] : [id, userId]);
    return res.affectedRows > 0;
}

export async function markAllRead(userId, category = null) {
    const [res] = await pool.query(
        `UPDATE notifications SET read_at = ? WHERE user_id = ? AND deleted_at IS NULL AND read_at IS NULL${category ? ' AND category = ?' : ''}`,
        category ? [sqlDateTime(), userId, category] : [sqlDateTime(), userId],
    );
    return res.affectedRows;
}

/** Removed from the person's list. The row stays for a while so the same event is not announced again. */
export async function removeNotification(userId, id) {
    const ts = sqlDateTime();
    const [res] = await pool.query('UPDATE notifications SET deleted_at = ?, read_at = COALESCE(read_at, ?) WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [ts, ts, id, userId]);
    return res.affectedRows > 0;
}

/** Old history and delivery logs are cleared out once a day. */
export async function prune(now = new Date()) {
    const days = (n) => sqlDateTime(new Date(now.getTime() - n * 86400000));
    await query('DELETE FROM push_deliveries WHERE created_at < ?', [days(30)]);
    await query('DELETE FROM notifications WHERE created_at < ?', [days(90)]);
}

