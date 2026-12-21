import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { one } from './db.js';
import { HttpError, wrap } from './http.js';

export const ROLE_USER = 'user';
export const ROLE_ADMIN = 'admin';
export const ROLE_SUPER_ADMIN = 'super_admin';

const DAY = 24 * 60 * 60;

// "Keep me signed in" lasts this long, counted from the last visit: each day the app is opened
// the sign-in is renewed, so someone who uses it regularly is never asked for the password again.
const KEEP_DAYS = 90;
const RENEW_AFTER = DAY;

export function setSession(res, userId, remember = false) {
    const maxAge = (remember ? KEEP_DAYS : 1) * DAY;
    const token = jwt.sign({ sub: userId, keep: remember ? 1 : 0 }, config.jwtSecret, { expiresIn: maxAge });
    res.cookie(config.cookieName, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.cookieSecure,
        path: '/',
        // Kept signed in: the cookie outlives the browser or the installed app being closed.
        // Otherwise it ends with the browser session.
        ...(remember ? { maxAge: maxAge * 1000 } : {}),
    });
}

export function clearSession(res) {
    res.clearCookie(config.cookieName, { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, path: '/' });
}

/** What the browser is allowed to know about a user. */
export function publicUser(u) {
    if (!u) return null;
    return {
        id: u.id,
        name: u.name,
        email: u.email,
        avatar_url: u.avatar_url || null,
        has_google: !!u.google_id,
        role: u.role,
        is_onboarded: !!Number(u.is_onboarded),
        is_disabled: !!Number(u.is_disabled),
        email_verified_at: u.email_verified_at,
        created_at: u.created_at,
    };
}

async function userFromRequest(req, res) {
    const token = req.cookies?.[config.cookieName];
    if (!token) return null;
    try {
        const { sub, keep, iat } = jwt.verify(token, config.jwtSecret);
        const user = await one('SELECT * FROM users WHERE id = ? LIMIT 1', [sub]);
        // A kept sign-in that is more than a day old gets a fresh 90 days.
        if (user && keep && !Number(user.is_disabled) && Date.now() / 1000 - iat > RENEW_AFTER) setSession(res, user.id, true);
        return user;
    } catch {
        return null;
    }
}

/** Attach the signed-in user, if any. Never blocks. */
export const loadUser = wrap(async (req, res, next) => {
    req.user = await userFromRequest(req, res);
    next();
});

/** Signed in and not disabled. A disabled account is signed out on its next request. */
export function requireAuth(req, res, next) {
    if (!req.user) return next(new HttpError(401, 'Please log in to continue.'));
    if (Number(req.user.is_disabled)) {
        clearSession(res);
        return next(new HttpError(401, 'This account has been disabled.', { disabled: true }));
    }
    next();
}

export const requireRole = (...roles) => (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return next(new HttpError(403, 'You do not have access to this page.'));
    next();
};

/**
 * Changes are only accepted from our own pages: browsers will not add this header
 * to a form or link on another site.
 */
export function requireAjax(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.get('X-Requested-With') === 'XMLHttpRequest') return next();
    next(new HttpError(403, 'This request was not sent from the app.'));
}

export const isSuperAdmin = (u) => u.role === ROLE_SUPER_ADMIN;
export const isAdmin = (u) => u.role === ROLE_ADMIN;
