// Google sign-in: the two requests to Google and the check of what comes back.
// The client secret is only ever used here, on the server.
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const KEYS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const KEYS_TTL = 60 * 60 * 1000;
const TIMEOUT = 10 * 1000;

/** A failure with a short code the login page turns into a message. Details go to the server log only. */
export class GoogleError extends Error {
    constructor(code, detail = '') {
        super(detail || code);
        this.code = code;
    }
}

export const googleReady = () => !!(config.google.clientId && config.google.clientSecret);

/** The address Google sends people back to. It must be listed, exactly, on the OAuth client in Google Cloud. */
export const googleCallbackUrl = () => `${config.appUrl}/api/auth/google/callback`;

export function googleAuthUrl({ state, nonce }) {
    const params = new URLSearchParams({
        client_id: config.google.clientId,
        redirect_uri: googleCallbackUrl(),
        response_type: 'code',
        scope: 'openid email profile',
        state,
        nonce,
        prompt: 'select_account',
    });
    return `${AUTH_URL}?${params}`;
}

let keys = { at: 0, list: [] };
async function signingKey(kid) {
    const fresh = Date.now() - keys.at < KEYS_TTL;
    if (!fresh || !keys.list.some((k) => k.kid === kid)) {
        const res = await fetch(KEYS_URL, { signal: AbortSignal.timeout(TIMEOUT) });
        if (!res.ok) throw new GoogleError('google_unavailable', `keys ${res.status}`);
        keys = { at: Date.now(), list: (await res.json()).keys || [] };
    }
    const jwk = keys.list.find((k) => k.kid === kid);
    if (!jwk) throw new GoogleError('google_invalid', 'unknown signing key');
    return crypto.createPublicKey({ key: jwk, format: 'jwk' });
}

/** Check an ID token: Google's signature, who issued it, that it is for this app, and that it has not expired. */
export async function verifyIdToken(idToken, nonce) {
    const header = jwt.decode(String(idToken || ''), { complete: true })?.header;
    if (!header?.kid || header.alg !== 'RS256') throw new GoogleError('google_invalid', 'unreadable token');
    const key = await signingKey(header.kid);
    let claims;
    try {
        claims = jwt.verify(idToken, key, { algorithms: ['RS256'], audience: config.google.clientId, issuer: ISSUERS });
    } catch (err) {
        throw new GoogleError('google_invalid', err.message);
    }
    if (!nonce || claims.nonce !== nonce) throw new GoogleError('google_invalid', 'nonce mismatch');
    if (!claims.sub) throw new GoogleError('google_invalid', 'no subject');
    return claims;
}

/** Swap the one-time code for the person's verified Google identity. */
export async function googleIdentity(code, nonce) {
    let res;
    let tokens;
    try {
        res = await fetch(TOKEN_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code: String(code),
                client_id: config.google.clientId,
                client_secret: config.google.clientSecret,
                redirect_uri: googleCallbackUrl(),
                grant_type: 'authorization_code',
            }),
            signal: AbortSignal.timeout(TIMEOUT),
        });
        tokens = await res.json();
    } catch (err) {
        throw new GoogleError('google_unavailable', err.message);
    }
    if (!res.ok || !tokens.id_token) {
        // invalid_client: wrong ID or secret. redirect_uri_mismatch: APP_URL differs from Google Cloud.
        // invalid_grant: the code was used already or has expired.
        const reason = String(tokens.error || res.status);
        const setup = ['invalid_client', 'unauthorized_client', 'redirect_uri_mismatch'].includes(reason);
        throw new GoogleError(setup ? 'google_setup' : 'google_failed', `${reason} (callback ${googleCallbackUrl()})`);
    }

    const claims = await verifyIdToken(tokens.id_token, nonce);
    if (!claims.email) throw new GoogleError('google_no_email');
    if (claims.email_verified !== true) throw new GoogleError('google_unverified');
    return {
        sub: String(claims.sub),
        email: String(claims.email).trim().toLowerCase(),
        name: String(claims.name || claims.given_name || '').trim().slice(0, 255),
        picture: safePicture(claims.picture),
    };
}

/** Only a picture served by Google over https is kept. */
export function safePicture(url) {
    try {
        const u = new URL(String(url || ''));
        const ok = u.protocol === 'https:' && u.hostname.endsWith('.googleusercontent.com') && u.href.length <= 512;
        return ok ? u.href : null;
    } catch {
        return null;
    }
}
