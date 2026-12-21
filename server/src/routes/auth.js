import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { one, query, insert, update } from '../db.js';
import { sqlDateTime, parse } from '../time.js';
import { wrap, validate, ValidationError, passwordRule } from '../http.js';
import { setSession, clearSession, publicUser, requireAuth } from '../auth.js';
import { createUser, checkPassword, hashPassword, assertEmailFree } from '../users.js';
import { getSettings } from '../services/settings.js';
import { sendMail } from '../mail.js';

const router = Router();

// Five wrong passwords for the same e-mail from the same address lock sign-in for a minute.
const attempts = new Map();
const MAX_ATTEMPTS = 5;
const LOCK_MS = 60 * 1000;
function throttle(key) {
    const row = attempts.get(key);
    if (!row) return 0;
    if (row.until && row.until > Date.now()) return Math.ceil((row.until - Date.now()) / 1000);
    if (row.until && row.until <= Date.now()) attempts.delete(key);
    return 0;
}
function hit(key) {
    const row = attempts.get(key) ?? { count: 0, until: 0 };
    row.count += 1;
    if (row.count >= MAX_ATTEMPTS) row.until = Date.now() + LOCK_MS;
    attempts.set(key, row);
}

router.get('/me', (req, res) => {
    const u = req.user && !Number(req.user.is_disabled) ? req.user : null;
    res.json({ user: publicUser(u), google_enabled: !!(config.google.clientId && config.google.clientSecret) });
});

router.post(
    '/login',
    wrap(async (req, res) => {
        const data = validate(req.body, {
            email: { required: true, email: true },
            password: { required: true, string: true, trim: false },
        });
        const key = `${data.email}|${req.ip}`;
        const wait = throttle(key);
        if (wait > 0) throw new ValidationError({ email: `Too many login attempts. Please try again in ${wait} seconds.` });

        const user = await one('SELECT * FROM users WHERE email = ? LIMIT 1', [data.email]);
        if (!user || !(await checkPassword(data.password, user.password))) {
            hit(key);
            throw new ValidationError({ email: 'These credentials do not match our records.' });
        }
        if (Number(user.is_disabled)) throw new ValidationError({ email: 'This account has been disabled.' });

        attempts.delete(key);
        await getSettings(user.id);
        // Kept signed in unless the person unticks the box (a shared computer).
        setSession(res, user.id, req.body?.remember !== false);
        res.json({ user: publicUser(user) });
    }),
);

router.post(
    '/register',
    wrap(async (req, res) => {
        const data = validate(req.body, {
            name: { required: true, string: true, max: 255 },
            email: { required: true, email: true, max: 255 },
            password: passwordRule,
        });
        await assertEmailFree(data.email);
        const user = await createUser({ name: data.name, email: data.email, password: data.password });
        setSession(res, user.id, true);
        res.status(201).json({ user: publicUser(user) });
    }),
);

router.post('/logout', (req, res) => {
    clearSession(res);
    res.json({ ok: true });
});

router.post(
    '/forgot-password',
    wrap(async (req, res) => {
        const data = validate(req.body, { email: { required: true, email: true } });
        const user = await one('SELECT id, email FROM users WHERE email = ? LIMIT 1', [data.email]);
        if (!user) throw new ValidationError({ email: "We can't find a user with that email address." });

        const token = crypto.randomBytes(32).toString('hex');
        await query('DELETE FROM password_reset_tokens WHERE email = ?', [user.email]);
        await insert('password_reset_tokens', { email: user.email, token: await bcrypt.hash(token, 10), created_at: sqlDateTime() });

        const link = `${config.appUrl}/reset-password/${token}?email=${encodeURIComponent(user.email)}`;
        await sendMail({
            to: user.email,
            subject: `Reset your ${config.appName} password`,
            text: `You asked to reset your ${config.appName} password.\n\nOpen this link to choose a new one (it works for 60 minutes):\n${link}\n\nIf you did not ask for this, you can ignore this e-mail.`,
        });
        res.json({ status: 'We have emailed your password reset link.' });
    }),
);

router.post(
    '/reset-password',
    wrap(async (req, res) => {
        const data = validate(req.body, {
            token: { required: true, string: true },
            email: { required: true, email: true },
            password: passwordRule,
        });
        const row = await one('SELECT * FROM password_reset_tokens WHERE email = ? LIMIT 1', [data.email]);
        const fresh = row && Date.now() - parse(row.created_at).getTime() < 60 * 60 * 1000;
        if (!row || !fresh || !(await bcrypt.compare(data.token, row.token))) {
            throw new ValidationError({ email: 'This password reset link is invalid or has expired.' });
        }
        await update('users', { password: await hashPassword(data.password), updated_at: sqlDateTime() }, 'email = ?', [data.email]);
        await query('DELETE FROM password_reset_tokens WHERE email = ?', [data.email]);
        res.json({ status: 'Your password has been reset.' });
    }),
);

router.put(
    '/password',
    requireAuth,
    wrap(async (req, res) => {
        const data = validate(req.body, {
            current_password: { required: true, string: true, trim: false },
            password: passwordRule,
        });
        if (!(await checkPassword(data.current_password, req.user.password))) {
            throw new ValidationError({ current_password: 'The password is incorrect.' });
        }
        await update('users', { password: await hashPassword(data.password), updated_at: sqlDateTime() }, 'id = ?', [req.user.id]);
        res.json({ status: 'password-updated' });
    }),
);

// ---- Google sign-in ---------------------------------------------------------

const googleReady = () => !!(config.google.clientId && config.google.clientSecret);
const googleCallbackUrl = () => `${config.appUrl}/api/auth/google/callback`;
const failToLogin = (res, message) => res.redirect(`${config.appUrl}/login?error=${encodeURIComponent(message)}`);

router.get('/google', (req, res) => {
    if (!googleReady()) return failToLogin(res, 'Google sign-in is not configured.');
    const state = crypto.randomBytes(16).toString('hex');
    res.cookie('smoklyx_oauth', state, { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, maxAge: 10 * 60 * 1000, path: '/' });
    const params = new URLSearchParams({
        client_id: config.google.clientId,
        redirect_uri: googleCallbackUrl(),
        response_type: 'code',
        scope: 'openid email profile',
        state,
    });
    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

router.get(
    '/google/callback',
    wrap(async (req, res) => {
        if (!googleReady()) return failToLogin(res, 'Google sign-in is not configured.');
        const expected = req.cookies?.smoklyx_oauth;
        res.clearCookie('smoklyx_oauth', { path: '/' });
        if (!req.query.code || !expected || req.query.state !== expected) return failToLogin(res, 'Google sign-in failed. Please try again.');

        let profile;
        try {
            const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    code: String(req.query.code),
                    client_id: config.google.clientId,
                    client_secret: config.google.clientSecret,
                    redirect_uri: googleCallbackUrl(),
                    grant_type: 'authorization_code',
                }),
            });
            const tokens = await tokenRes.json();
            if (!tokens.access_token) throw new Error('no token');
            profile = await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${tokens.access_token}` } })).json();
        } catch {
            return failToLogin(res, 'Google sign-in failed. Please try again.');
        }
        if (!profile?.sub) return failToLogin(res, 'Google sign-in failed. Please try again.');
        if (!profile.email) return failToLogin(res, 'Your Google account has no email on file.');

        const email = String(profile.email).toLowerCase();
        let user = await one('SELECT * FROM users WHERE google_id = ? LIMIT 1', [profile.sub]);
        if (!user) {
            user = await one('SELECT * FROM users WHERE email = ? LIMIT 1', [email]);
            if (user) await update('users', { google_id: profile.sub, updated_at: sqlDateTime() }, 'id = ?', [user.id]);
        }
        if (!user) {
            user = await createUser({
                name: profile.name || profile.given_name || email.split('@')[0],
                email,
                password: crypto.randomBytes(30).toString('hex'),
                googleId: profile.sub,
                verified: true,
            });
        } else {
            await getSettings(user.id);
        }
        if (Number(user.is_disabled)) return failToLogin(res, 'This account has been disabled.');

        setSession(res, user.id, true);
        res.redirect(`${config.appUrl}/dashboard`);
    }),
);

export default router;
