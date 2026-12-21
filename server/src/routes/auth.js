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
import { sendMail, emailHtml } from '../mail.js';
import { welcomeOnce } from '../services/email.js';
import { schema } from '../migrate.js';
import { GoogleError, googleReady, googleAuthUrl, googleIdentity } from '../services/google.js';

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
    // People who were already signed in when the welcome e-mail was added get it the next time the app opens.
    if (u) welcomeOnce(u);
    res.json({ user: publicUser(u), google_enabled: googleReady() });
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
        welcomeOnce(user);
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
        welcomeOnce(user);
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
            html: emailHtml({
                title: 'Reset your password',
                message: `You asked to reset your ${config.appName} password. The button below works for 60 minutes.\n\nIf you did not ask for this, you can ignore this e-mail and nothing will change.`,
                button: 'Choose a new password',
                url: link,
            }),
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
// Sign-up and sign-in are the same journey: Google tells us who the person is, and we either
// find their account or make one. The login page turns the short codes below into messages.

const OAUTH_COOKIE = 'smoklyx_oauth';
const oauthCookie = { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, path: '/' };
const failToLogin = (res, code) => res.redirect(`${config.appUrl}/login?error=${encodeURIComponent(code)}`);
const sameText = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

router.get('/google', (req, res) => {
    if (!googleReady()) return failToLogin(res, 'google_off');
    const state = crypto.randomBytes(24).toString('hex');
    const nonce = crypto.randomBytes(24).toString('hex');
    res.cookie(OAUTH_COOKIE, `${state}.${nonce}`, { ...oauthCookie, maxAge: 10 * 60 * 1000 });
    res.redirect(googleAuthUrl({ state, nonce }));
});

/** Find the account for a Google identity, or make one. Never makes a second account for an e-mail. */
async function accountForGoogle(identity) {
    const ts = sqlDateTime();
    let user = await one('SELECT * FROM users WHERE google_id = ? LIMIT 1', [identity.sub]);
    if (!user) {
        user = await one('SELECT * FROM users WHERE email = ? LIMIT 1', [identity.email]);
        if (user?.google_id) throw new GoogleError('google_other_account');
        // Google has confirmed this address belongs to the person, so the existing account is theirs.
        if (user) await update('users', { google_id: identity.sub, email_verified_at: user.email_verified_at || ts, updated_at: ts }, 'id = ?', [user.id]);
    }
    if (!user) {
        try {
            user = await createUser({
                name: identity.name || identity.email.split('@')[0],
                email: identity.email,
                password: crypto.randomBytes(30).toString('hex'),
                googleId: identity.sub,
                verified: true,
            });
        } catch (err) {
            // Two sign-ins at the same moment: the other one made the account first.
            if (err.code !== 'ER_DUP_ENTRY') throw err;
            user = await one('SELECT * FROM users WHERE google_id = ? LIMIT 1', [identity.sub]);
            if (!user) throw err;
        }
    } else {
        await getSettings(user.id);
    }
    if (schema.avatar && identity.picture && identity.picture !== user.avatar_url) {
        await update('users', { avatar_url: identity.picture }, 'id = ?', [user.id]);
    }
    return user;
}

router.get('/google/callback', async (req, res) => {
    try {
        if (!googleReady()) return failToLogin(res, 'google_off');
        const [state = '', nonce = ''] = String(req.cookies?.[OAUTH_COOKIE] || '').split('.');
        res.clearCookie(OAUTH_COOKIE, oauthCookie);

        // The person pressed Cancel on Google's page, or Google refused the request.
        if (req.query.error) return failToLogin(res, req.query.error === 'access_denied' ? 'google_cancelled' : 'google_failed');
        // The answer must belong to a sign-in this browser started a moment ago.
        if (!req.query.code || !state || !nonce || !sameText(String(req.query.state || ''), state)) return failToLogin(res, 'google_expired');

        const identity = await googleIdentity(req.query.code, nonce);
        const user = await accountForGoogle(identity);
        if (Number(user.is_disabled)) return failToLogin(res, 'account_disabled');

        welcomeOnce(user);
        setSession(res, user.id, true);
        res.redirect(`${config.appUrl}/dashboard`);
    } catch (err) {
        const code = err instanceof GoogleError ? err.code : 'signin_failed';
        console.error(`Google sign-in failed [${code}]: ${err.code && !(err instanceof GoogleError) ? err.code : err.message}`);
        if (!res.headersSent) failToLogin(res, code);
    }
});

export default router;
