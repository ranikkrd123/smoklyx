// Notification history, preferences and this person's push devices.
// Mounted behind requireAuth: every query below is tied to req.user.id.
import { Router } from 'express';
import { config } from '../config.js';
import { query } from '../db.js';
import { wrap, validate, has, HttpError, ValidationError } from '../http.js';
import { requireRole, ROLE_SUPER_ADMIN } from '../auth.js';
import { schema } from '../migrate.js';
import {
    CATEGORIES, SOUNDS, TOGGLES, SMART_TOGGLES, CLOCKS, getPrefs, savePrefs, publicPrefs, noteDeviceTimeZone, notify,
    listNotifications, unreadCount, unreadByCategory, markRead, markAllRead, removeNotification,
} from '../services/notify.js';
import { pushReady, saveSubscription, removeSubscription, listDevices, deviceCount } from '../services/push.js';
import { validTimeZone, validClock } from '../services/tz.js';
import { EMAIL_TOGGLES, emailReady, sendTestEmail } from '../services/email.js';
import { riskProfile } from '../services/smart.js';

const router = Router();

const NOT_CONFIGURED = { message: 'Push notifications are not set up on this server yet.' };
const needTables = (req, res, next) => (schema.notifications ? next() : next(new HttpError(503, 'Notifications are not available yet.')));
const idParam = (req) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw new HttpError(404, 'Not found.');
    return id;
};

// ---- Push devices -----------------------------------------------------------

// Only the public half of the key pair ever leaves the server.
router.get('/push/public-key', (req, res) => res.json({ key: pushReady() && schema.notifications ? config.vapid.publicKey : null }));

const subscribe = wrap(async (req, res) => {
    if (!pushReady()) return res.status(503).json(NOT_CONFIGURED);
    await saveSubscription(req.user.id, req.body ?? {});
    const tz = req.body?.timezone;
    if (tz) await noteDeviceTimeZone(req.user.id, tz);
    else await getPrefs(req.user.id);
    res.json({ ok: true, devices: await listDevices(req.user.id) });
});
router.post('/subscribe', needTables, subscribe); // the address older copies of the app use
router.post('/push/subscribe', needTables, subscribe);

/** The browser replaced its subscription by itself: swap the old address for the new one. */
router.post(
    '/push/resubscribe',
    needTables,
    wrap(async (req, res) => {
        if (!pushReady()) return res.status(503).json(NOT_CONFIGURED);
        if (req.body?.old_endpoint) await removeSubscription(req.user.id, req.body.old_endpoint);
        await saveSubscription(req.user.id, req.body?.subscription ?? {});
        res.json({ ok: true });
    }),
);

/** Stop pushing to one browser, named by its subscription address. */
router.delete(
    '/push/subscription',
    needTables,
    wrap(async (req, res) => {
        const removed = await removeSubscription(req.user.id, req.body?.endpoint);
        res.json({ ok: true, removed, devices: await listDevices(req.user.id) });
    }),
);

/** Remove any of your devices from the list in settings. */
router.delete(
    '/push/devices/:id',
    needTables,
    wrap(async (req, res) => {
        await query('DELETE FROM push_subscriptions WHERE id = ? AND user_id = ?', [idParam(req), req.user.id]);
        res.json({ ok: true, devices: await listDevices(req.user.id) });
    }),
);

const lastTest = new Map();
router.post(
    '/push/test',
    needTables,
    wrap(async (req, res) => {
        if (!pushReady()) return res.status(503).json(NOT_CONFIGURED);
        const since = Date.now() - (lastTest.get(req.user.id) ?? 0);
        if (since < 20000) throw new HttpError(429, `Please wait ${Math.ceil((20000 - since) / 1000)} seconds before sending another test.`);
        if (!(await deviceCount(req.user.id))) throw new HttpError(422, 'Turn notifications on for this device first.');
        lastTest.set(req.user.id, Date.now());
        const result = await notify(req.user.id, 'test', {
            force: true,
            wait: true,
            url: '/notifications',
            title: 'Notifications are working',
            message: 'This is how Smokly X will reach you on this device.',
        });
        res.json({ ok: result?.push === 'sent', push: result?.push ?? 'failed', devices: await listDevices(req.user.id) });
    }),
);

// ---- Preferences ------------------------------------------------------------

const settingsPayload = async (userId, given) => {
    const prefs = given ?? (await getPrefs(userId));
    return {
        prefs: publicPrefs(prefs),
        devices: await listDevices(userId),
        push_configured: pushReady(),
        email_configured: emailReady(),
        // What this person's own log says about their day; null until the database knows the switch.
        insights: schema.smart ? await riskProfile(userId, prefs.timezone, { fresh: true }) : null,
    };
};

const lastTestEmail = new Map();
router.post(
    '/email/test',
    needTables,
    wrap(async (req, res) => {
        if (!emailReady()) throw new HttpError(503, 'E-mail is not set up on this server yet.');
        const since = Date.now() - (lastTestEmail.get(req.user.id) ?? 0);
        if (since < 60000) throw new HttpError(429, `Please wait ${Math.ceil((60000 - since) / 1000)} seconds before sending another test.`);
        lastTestEmail.set(req.user.id, Date.now());
        try {
            await sendTestEmail(req.user);
        } catch (err) {
            console.error('Test e-mail failed:', err.code || err.message);
            throw new HttpError(502, 'The e-mail could not be sent just now. Please try again later.');
        }
        res.json({ ok: true, to: req.user.email });
    }),
);

router.get('/notification-preferences', needTables, wrap(async (req, res) => res.json(await settingsPayload(req.user.id))));

router.patch(
    '/notification-preferences',
    needTables,
    wrap(async (req, res) => {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const rules = { sound: { sometimes: true, string: true, in: SOUNDS }, timezone: { sometimes: true, string: true, max: 64 } };
        const toggles = [...TOGGLES, ...(schema.emailPrefs ? EMAIL_TOGGLES : []), ...(schema.smart ? SMART_TOGGLES : [])];
        for (const key of toggles) rules[key] = { sometimes: true, boolean: true };
        for (const key of CLOCKS) rules[key] = { sometimes: true, string: true, max: 5 };
        const data = validate(body, rules);

        const changes = {};
        const errors = {};
        for (const key of toggles) if (has(data, key) && data[key] !== null) changes[key] = data[key] ? 1 : 0;
        for (const key of CLOCKS) {
            if (!has(data, key) || data[key] === null) continue;
            if (validClock(data[key])) changes[key] = data[key];
            else errors[key] = 'Enter a time like 08:30.';
        }
        if (has(data, 'sound') && data.sound !== null) changes.sound = data.sound;
        if (has(data, 'timezone') && data.timezone !== null) {
            if (validTimeZone(data.timezone)) changes.timezone = data.timezone;
            else errors.timezone = 'That time zone is not recognised.';
        }
        if (Object.keys(errors).length) throw new ValidationError(errors);
        res.json(await settingsPayload(req.user.id, await savePrefs(req.user.id, changes)));
    }),
);

/** The app tells us the device's time zone when it opens. Used only while the choice is on automatic. */
router.post(
    '/notification-preferences/timezone',
    needTables,
    wrap(async (req, res) => {
        const prefs = await noteDeviceTimeZone(req.user.id, req.body?.timezone);
        if (!prefs) throw new ValidationError({ timezone: 'That time zone is not recognised.' });
        res.json({ timezone: prefs.timezone, timezone_auto: !!Number(prefs.timezone_auto) });
    }),
);

// ---- History ----------------------------------------------------------------

/** The little the top bar needs. Works (as "nothing") even before the tables exist. */
router.get(
    '/notifications/summary',
    wrap(async (req, res) => {
        if (!schema.notifications) return res.json({ available: false, unread: 0 });
        const prefs = await getPrefs(req.user.id);
        res.json({
            available: true,
            unread: await unreadCount(req.user.id),
            timezone: prefs.timezone,
            timezone_auto: !!Number(prefs.timezone_auto),
            sound: prefs.sound,
            push_configured: pushReady(),
        });
    }),
);

router.get(
    '/notifications',
    needTables,
    wrap(async (req, res) => {
        const category = CATEGORIES.includes(req.query.category) ? req.query.category : null;
        const before = Number(req.query.before);
        const list = await listNotifications(req.user.id, {
            category,
            unreadOnly: req.query.unread === '1',
            before: Number.isInteger(before) && before > 0 ? before : null,
            limit: 20,
        });
        res.json({ ...list, unread: await unreadCount(req.user.id), unread_by_category: await unreadByCategory(req.user.id) });
    }),
);

const counts = async (userId) => ({ unread: await unreadCount(userId), unread_by_category: await unreadByCategory(userId) });

router.post(
    '/notifications/read-all',
    needTables,
    wrap(async (req, res) => {
        const category = CATEGORIES.includes(req.body?.category) ? req.body.category : null;
        await markAllRead(req.user.id, category);
        res.json({ ok: true, ...(await counts(req.user.id)) });
    }),
);

router.post(
    '/notifications/:id/read',
    needTables,
    wrap(async (req, res) => {
        if (!(await markRead(req.user.id, idParam(req), req.body?.read !== false))) throw new HttpError(404, 'Not found.');
        res.json({ ok: true, ...(await counts(req.user.id)) });
    }),
);

router.delete(
    '/notifications/:id',
    needTables,
    wrap(async (req, res) => {
        if (!(await removeNotification(req.user.id, idParam(req)))) throw new HttpError(404, 'Not found.');
        res.json({ ok: true, ...(await counts(req.user.id)) });
    }),
);

// ---- Announcements (super admins) ---------------------------------------------

router.post(
    '/send-notification',
    requireRole(ROLE_SUPER_ADMIN),
    needTables,
    wrap(async (req, res) => {
        const data = validate(req.body, { title: { required: true, string: true, max: 120 }, body: { required: true, string: true, max: 500 } });
        const ids = Array.isArray(req.body?.user_ids) ? req.body.user_ids.map(Number).filter(Number.isInteger) : [];
        const users = ids.length ? await query('SELECT id FROM users WHERE is_disabled = 0 AND id IN (?)', [ids]) : await query('SELECT id FROM users WHERE is_disabled = 0');
        let created = 0;
        let pushed = 0;
        for (const u of users) {
            const result = await notify(u.id, 'announcement', { title: data.title, message: data.body, url: '/notifications', wait: true });
            if (result) created += 1;
            if (result?.push === 'sent') pushed += 1;
        }
        res.json({ sent: pushed, created, push_configured: pushReady() });
    }),
);

export default router;
