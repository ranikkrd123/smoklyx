import { Router } from 'express';
import crypto from 'node:crypto';
import * as webpush from 'web-push';
import { config } from '../config.js';
import { one, query, insert, update } from '../db.js';
import { sqlDateTime } from '../time.js';
import { wrap, validate, ValidationError } from '../http.js';
import { publicUser, clearSession, requireRole, ROLE_SUPER_ADMIN } from '../auth.js';
import { checkPassword, assertEmailFree } from '../users.js';

const router = Router();

// ---- Profile ----------------------------------------------------------------

router.get('/profile', (req, res) => res.json({ user: publicUser(req.user) }));

router.patch(
    '/profile',
    wrap(async (req, res) => {
        const data = validate(req.body, {
            name: { required: true, string: true, max: 255 },
            email: { required: true, email: true, max: 255 },
        });
        await assertEmailFree(data.email, req.user.id);
        const updates = { name: data.name, email: data.email, updated_at: sqlDateTime() };
        // A new address has not been confirmed yet.
        if (data.email !== req.user.email) updates.email_verified_at = null;
        await update('users', updates, 'id = ?', [req.user.id]);
        res.json({ status: 'profile-updated', user: publicUser(await one('SELECT * FROM users WHERE id = ?', [req.user.id])) });
    }),
);

router.delete(
    '/profile',
    wrap(async (req, res) => {
        const data = validate(req.body, { password: { required: true, string: true, trim: false } });
        if (!(await checkPassword(data.password, req.user.password))) throw new ValidationError({ password: 'The password is incorrect.' });
        await query('DELETE FROM users WHERE id = ?', [req.user.id]);
        clearSession(res);
        res.json({ ok: true });
    }),
);

// ---- Push notifications -----------------------------------------------------

const pushReady = () => !!(config.vapid.publicKey && config.vapid.privateKey);
const NOT_CONFIGURED = { message: 'Push is not configured (VAPID keys missing).' };

router.get('/push/public-key', (req, res) => res.json({ key: pushReady() ? config.vapid.publicKey : null }));

router.post(
    '/subscribe',
    wrap(async (req, res) => {
        if (!pushReady()) return res.status(503).json(NOT_CONFIGURED);
        const body = req.body ?? {};
        const data = validate(
            { endpoint: body.endpoint, p256dh: body.keys?.p256dh, auth: body.keys?.auth, contentEncoding: body.contentEncoding },
            {
                endpoint: { required: true, string: true },
                p256dh: { required: true, string: true },
                auth: { required: true, string: true },
                contentEncoding: { sometimes: true, nullable: true, string: true, max: 32 },
            },
        );
        const hash = crypto.createHash('sha256').update(data.endpoint).digest('hex');
        const ts = sqlDateTime();
        const fields = { endpoint: data.endpoint, public_key: data.p256dh, auth_token: data.auth, content_encoding: data.contentEncoding ?? null, updated_at: ts };
        const existing = await one('SELECT id FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ? LIMIT 1', [req.user.id, hash]);
        if (existing) await update('push_subscriptions', fields, 'id = ?', [existing.id]);
        else await insert('push_subscriptions', { user_id: req.user.id, endpoint_hash: hash, ...fields, created_at: ts });
        res.json({ ok: true });
    }),
);

router.post(
    '/send-notification',
    requireRole(ROLE_SUPER_ADMIN),
    wrap(async (req, res) => {
        if (!pushReady()) return res.status(503).json(NOT_CONFIGURED);
        const data = validate(req.body, { title: { required: true, string: true, max: 120 }, body: { required: true, string: true, max: 500 } });
        const ids = Array.isArray(req.body?.user_ids) ? req.body.user_ids.map(Number).filter(Number.isInteger) : [];
        const subs = ids.length
            ? await query('SELECT * FROM push_subscriptions WHERE user_id IN (?)', [ids])
            : await query('SELECT * FROM push_subscriptions');
        if (!subs.length) return res.json({ sent: 0, message: 'No subscriptions.' });

        webpush.setVapidDetails(config.vapid.subject, config.vapid.publicKey, config.vapid.privateKey);
        const message = JSON.stringify({ title: data.title, body: data.body, icon: `${config.appUrl}/icon-192.png`, badge: `${config.appUrl}/icon-192.png` });
        let failures = 0;
        await Promise.all(
            subs.map((s) =>
                webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.public_key, auth: s.auth_token } }, message).catch(() => {
                    failures += 1;
                }),
            ),
        );
        res.json({ sent: subs.length, failures });
    }),
);

export default router;
