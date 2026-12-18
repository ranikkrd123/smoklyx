// Web Push: keeping each device's subscription, sending to it, and writing down what happened.
import crypto from 'node:crypto';
import * as webpush from 'web-push';
import { config } from '../config.js';
import { pool, one, query, insert, update, value } from '../db.js';
import { sqlDateTime, parse } from '../time.js';
import { ValidationError } from '../http.js';

export const pushReady = () => !!(config.vapid.publicKey && config.vapid.privateKey);

// ---- Subscriptions ----------------------------------------------------------

// A subscription's address is where the server will later send requests, so only the
// browsers' own push services are accepted. Anything else could point at a private machine.
const PUSH_HOSTS = [
    'fcm.googleapis.com', // Chrome, Edge on Android, Samsung Internet, Opera, Brave
    'android.googleapis.com',
    '.push.services.mozilla.com', // Firefox
    '.notify.windows.com', // Edge on Windows
    '.push.apple.com', // Safari, and installed web apps on iPhone and iPad
];

export function endpointAllowed(endpoint) {
    let url;
    try {
        url = new URL(endpoint);
    } catch {
        return false;
    }
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    if (url.port && url.port !== '443') return false;
    const host = url.hostname.toLowerCase();
    return [...PUSH_HOSTS, ...config.push.extraHosts].some((h) => (h.startsWith('.') ? host.endsWith(h) : host === h));
}

const fromBase64Url = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
const isBase64Url = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]+={0,2}$/.test(s);

/** Check what a browser sent and return the clean values, or throw a 422. */
export function readSubscription(body) {
    const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
    const p256dh = body?.keys?.p256dh;
    const auth = body?.keys?.auth;
    if (!endpoint || endpoint.length > 2000 || !endpointAllowed(endpoint)) {
        throw new ValidationError({ endpoint: 'This browser\u2019s push service is not recognised.' });
    }
    // The public key is an uncompressed P-256 point (65 bytes); the secret is 16 bytes.
    const key = isBase64Url(p256dh) ? fromBase64Url(p256dh) : null;
    const secret = isBase64Url(auth) ? fromBase64Url(auth) : null;
    if (!key || key.length !== 65 || key[0] !== 4 || !secret || secret.length !== 16) {
        throw new ValidationError({ endpoint: 'The push subscription is not valid.' });
    }
    return { endpoint, p256dh, auth };
}

export const endpointHash = (endpoint) => crypto.createHash('sha256').update(endpoint).digest('hex');

const MAX_DEVICES = 10;

export async function saveSubscription(userId, body) {
    const sub = readSubscription(body);
    const hash = endpointHash(sub.endpoint);
    const ts = sqlDateTime();
    const name = typeof body.device_name === 'string' ? body.device_name.trim().slice(0, 120) || null : null;
    const encoding = typeof body.contentEncoding === 'string' ? body.contentEncoding.slice(0, 32) : null;

    // A browser belongs to whoever is signed in on it now: nobody else keeps receiving on this device.
    await query('DELETE FROM push_subscriptions WHERE endpoint_hash = ? AND user_id <> ?', [hash, userId]);

    const fields = { endpoint: sub.endpoint, public_key: sub.p256dh, auth_token: sub.auth, content_encoding: encoding, failure_count: 0, updated_at: ts };
    if (name) fields.device_name = name;
    const existing = await one('SELECT id FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ? LIMIT 1', [userId, hash]);
    if (existing) {
        await update('push_subscriptions', fields, 'id = ?', [existing.id]);
        return existing.id;
    }
    const id = await insert('push_subscriptions', { user_id: userId, endpoint_hash: hash, ...fields, created_at: ts });
    const extra = await query('SELECT id FROM push_subscriptions WHERE user_id = ? ORDER BY id DESC LIMIT 100 OFFSET ?', [userId, MAX_DEVICES]);
    if (extra.length) await query('DELETE FROM push_subscriptions WHERE id IN (?)', [extra.map((r) => r.id)]);
    return id;
}

export async function removeSubscription(userId, endpoint) {
    if (typeof endpoint !== 'string' || !endpoint) return 0;
    const [res] = await pool.query('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ?', [userId, endpointHash(endpoint)]);
    return res.affectedRows;
}

export async function listDevices(userId) {
    const rows = await query('SELECT id, endpoint_hash, device_name, created_at, last_success_at FROM push_subscriptions WHERE user_id = ? ORDER BY id DESC', [userId]);
    return rows.map((r) => ({ id: r.id, key: r.endpoint_hash, name: r.device_name || 'Browser', added_at: r.created_at, last_success_at: r.last_success_at }));
}

export const deviceCount = async (userId) => Number((await value('SELECT COUNT(*) FROM push_subscriptions WHERE user_id = ?', [userId])) ?? 0);

// ---- Sending ----------------------------------------------------------------

// How long a push service keeps a message for a device that is switched off, in seconds.
// A gap alert that arrives hours late is worse than none.
const TTL = { limit: 4 * 3600, gap: 30 * 60, reminder: 2 * 3600, quit: 3600, report: 24 * 3600, system: 3600 };
const URGENT = new Set(['gap', 'quit']);
// Waits before the 2nd, 3rd and 4th try, in seconds. After that the delivery is marked failed.
const RETRY_AFTER = [60, 5 * 60, 15 * 60];
const DEAD_AFTER_FAILURES = 8;

let transport = (subscription, payload, options) => webpush.sendNotification(subscription, payload, options);
/** Tests swap the network call for their own. */
export function setTransport(fn) {
    transport = fn || ((subscription, payload, options) => webpush.sendNotification(subscription, payload, options));
}

export function buildPayload(n, prefs, unread = null) {
    const sound = prefs?.sound || 'default';
    return JSON.stringify({
        id: n.id,
        type: n.type,
        category: n.category,
        title: n.title,
        body: n.message,
        url: n.url || '/notifications',
        // One visible notification per kind: a newer limit alert replaces the older one.
        tag: `sx-${n.category}`,
        icon: '/icon-192.png',
        badge: '/icons/badge-96.png',
        silent: sound === 'silent',
        vibrate: sound === 'default',
        unread,
    });
}

function sendOptions(category) {
    return {
        TTL: TTL[category] ?? 3600,
        urgency: URGENT.has(category) ? 'high' : 'normal',
        topic: `sx-${category}`.slice(0, 32),
        timeout: 10000,
        vapidDetails: { subject: config.vapid.subject, publicKey: config.vapid.publicKey, privateKey: config.vapid.privateKey },
    };
}

/**
 * One try for one device. Updates the delivery row and the subscription.
 * Returns 'sent', 'retry', 'expired' or 'failed'.
 */
async function attempt(delivery, sub, payload, category) {
    const ts = sqlDateTime();
    const attempts = Number(delivery.attempts) + 1;
    try {
        const res = await transport({ endpoint: sub.endpoint, keys: { p256dh: sub.public_key, auth: sub.auth_token } }, payload, sendOptions(category));
        await update('push_deliveries', { status: 'sent', attempts, status_code: res?.statusCode ?? 201, error: null, next_attempt_at: null, updated_at: ts }, 'id = ?', [delivery.id]);
        await update('push_subscriptions', { last_success_at: ts, failure_count: 0 }, 'id = ?', [sub.id]);
        return 'sent';
    } catch (err) {
        const code = Number(err?.statusCode) || null;
        const error = String(err?.message || 'Push failed').slice(0, 255);
        // The browser dropped this subscription (uninstalled, permission withdrawn, expired).
        if (code === 404 || code === 410) {
            await update('push_deliveries', { status: 'expired', attempts, status_code: code, error, next_attempt_at: null, updated_at: ts }, 'id = ?', [delivery.id]);
            await query('DELETE FROM push_subscriptions WHERE id = ?', [sub.id]);
            return 'expired';
        }
        // No answer, "slow down" or a fault at the push service: worth another try later.
        const temporary = code === null || code === 408 || code === 429 || code >= 500;
        if (temporary && attempts <= RETRY_AFTER.length) {
            const next = sqlDateTime(new Date(Date.now() + RETRY_AFTER[attempts - 1] * 1000));
            await update('push_deliveries', { status: 'retry', attempts, status_code: code, error, next_attempt_at: next, updated_at: ts }, 'id = ?', [delivery.id]);
            return 'retry';
        }
        await update('push_deliveries', { status: 'failed', attempts, status_code: code, error, next_attempt_at: null, updated_at: ts }, 'id = ?', [delivery.id]);
        const failures = Number(sub.failure_count ?? 0) + 1;
        if (failures >= DEAD_AFTER_FAILURES) await query('DELETE FROM push_subscriptions WHERE id = ?', [sub.id]);
        else await update('push_subscriptions', { failure_count: failures }, 'id = ?', [sub.id]);
        return 'failed';
    }
}

const unreadCount = async (userId) => Number((await value('SELECT COUNT(*) FROM notifications WHERE user_id = ? AND deleted_at IS NULL AND read_at IS NULL', [userId])) ?? 0);

/** Send one stored notification to every device of its owner. */
export async function deliver(n, prefs) {
    if (!pushReady()) return { state: 'off', sent: 0, devices: 0 };
    // Only ever the owner's own devices.
    const subs = await query('SELECT * FROM push_subscriptions WHERE user_id = ?', [n.user_id]);
    if (!subs.length) return { state: 'no_device', sent: 0, devices: 0 };
    const payload = buildPayload(n, prefs, await unreadCount(n.user_id));
    const ts = sqlDateTime();
    const results = await Promise.all(
        subs.map(async (sub) => {
            const id = await insert('push_deliveries', { notification_id: n.id, user_id: n.user_id, subscription_id: sub.id, status: 'pending', attempts: 0, created_at: ts, updated_at: ts });
            return attempt({ id, attempts: 0 }, sub, payload, n.category);
        }),
    );
    const sent = results.filter((r) => r === 'sent').length;
    const state = sent ? 'sent' : results.includes('retry') ? 'queued' : 'failed';
    return { state, sent, devices: subs.length };
}

/** Second and later tries for deliveries that hit a temporary problem. Called by the scheduler. */
export async function processRetries(now = new Date()) {
    const due = await query(
        `SELECT d.id, d.attempts, d.subscription_id, d.notification_id, n.user_id, n.title, n.message, n.type, n.category, n.url, n.created_at AS notified_at
           FROM push_deliveries d JOIN notifications n ON n.id = d.notification_id
          WHERE d.status = 'retry' AND d.next_attempt_at <= ? ORDER BY d.id LIMIT 200`,
        [sqlDateTime(now)],
    );
    let sent = 0;
    for (const d of due) {
        const ts = sqlDateTime();
        const sub = d.subscription_id ? await one('SELECT * FROM push_subscriptions WHERE id = ? AND user_id = ? LIMIT 1', [d.subscription_id, d.user_id]) : null;
        const age = (now.getTime() - (parse(d.notified_at)?.getTime() ?? 0)) / 1000;
        if (!sub) {
            await update('push_deliveries', { status: 'expired', error: 'The device was removed.', next_attempt_at: null, updated_at: ts }, 'id = ?', [d.id]);
            continue;
        }
        if (age > (TTL[d.category] ?? 3600)) {
            await update('push_deliveries', { status: 'failed', error: 'Too late to be useful.', next_attempt_at: null, updated_at: ts }, 'id = ?', [d.id]);
            continue;
        }
        const prefs = await one('SELECT sound FROM notification_preferences WHERE user_id = ? LIMIT 1', [d.user_id]);
        const n = { id: d.notification_id, user_id: d.user_id, title: d.title, message: d.message, type: d.type, category: d.category, url: d.url };
        const result = await attempt(d, sub, buildPayload(n, prefs, await unreadCount(d.user_id)), d.category);
        if (result === 'sent') {
            sent += 1;
            await query("UPDATE notifications SET push_state = 'sent' WHERE id = ? AND push_state <> 'sent'", [d.notification_id]);
        } else if (result !== 'retry') {
            await query("UPDATE notifications SET push_state = 'failed' WHERE id = ? AND push_state = 'queued'", [d.notification_id]);
        }
    }
    return { due: due.length, sent };
}
