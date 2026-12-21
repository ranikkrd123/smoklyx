// Google sign-in: what we accept from Google and what we turn away.
// No database and no network: Google's two answers are played back from here.
// Run with: node --test test/google.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET ||= 'test-secret';
process.env.GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'test-secret';
process.env.APP_URL = 'https://example.test';

const { googleIdentity, googleAuthUrl, googleCallbackUrl, safePicture, GoogleError } = await import('../src/services/google.js');

const google = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const stranger = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const KID = 'test-key';
const NONCE = 'nonce-1';

const claims = (over = {}) => ({
    iss: 'https://accounts.google.com',
    aud: process.env.GOOGLE_CLIENT_ID,
    sub: '1234567890',
    email: 'Person@Example.test',
    email_verified: true,
    name: 'Test Person',
    picture: 'https://lh3.googleusercontent.com/a/photo=s96-c',
    nonce: NONCE,
    ...over,
});
const sign = (payload, { key = google.privateKey, expiresIn = 600, kid = KID } = {}) => jwt.sign(payload, key, { algorithm: 'RS256', keyid: kid, expiresIn });

/** Play back Google's token answer and its public keys. */
function answerWith(tokenBody, status = 200) {
    globalThis.fetch = async (url) => {
        const body = String(url).includes('/certs') ? { keys: [{ ...google.publicKey.export({ format: 'jwk' }), kid: KID, alg: 'RS256', use: 'sig' }] } : tokenBody;
        return { ok: String(url).includes('/certs') ? true : status === 200, status, json: async () => body };
    };
}
const rejects = (promise, code) => assert.rejects(promise, (err) => err instanceof GoogleError && err.code === code);

test('the callback address comes from APP_URL', () => {
    assert.equal(googleCallbackUrl(), 'https://example.test/api/auth/google/callback');
    const url = new URL(googleAuthUrl({ state: 's', nonce: 'n' }));
    assert.equal(url.searchParams.get('redirect_uri'), 'https://example.test/api/auth/google/callback');
    assert.equal(url.searchParams.get('state'), 's');
    assert.equal(url.searchParams.get('nonce'), 'n');
    assert.equal(url.searchParams.get('scope'), 'openid email profile');
    assert.ok(!url.href.includes('test-secret'));
});

test('a good token gives the verified identity', async () => {
    answerWith({ id_token: sign(claims()) });
    assert.deepEqual(await googleIdentity('code', NONCE), {
        sub: '1234567890',
        email: 'person@example.test',
        name: 'Test Person',
        picture: 'https://lh3.googleusercontent.com/a/photo=s96-c',
    });
});

test('a token signed by someone else is refused', async () => {
    answerWith({ id_token: sign(claims(), { key: stranger.privateKey }) });
    await rejects(googleIdentity('code', NONCE), 'google_invalid');
});

test('a token for another app is refused', async () => {
    answerWith({ id_token: sign(claims({ aud: 'someone-else.apps.googleusercontent.com' })) });
    await rejects(googleIdentity('code', NONCE), 'google_invalid');
});

test('a token from another issuer is refused', async () => {
    answerWith({ id_token: sign(claims({ iss: 'https://accounts.example.test' })) });
    await rejects(googleIdentity('code', NONCE), 'google_invalid');
});

test('an expired token is refused', async () => {
    answerWith({ id_token: sign(claims(), { expiresIn: -60 }) });
    await rejects(googleIdentity('code', NONCE), 'google_invalid');
});

test('a token from a different sign-in attempt is refused', async () => {
    answerWith({ id_token: sign(claims({ nonce: 'another' })) });
    await rejects(googleIdentity('code', NONCE), 'google_invalid');
});

test('an unsigned token is refused', async () => {
    const unsigned = `${Buffer.from(JSON.stringify({ alg: 'none', kid: KID })).toString('base64url')}.${Buffer.from(JSON.stringify(claims())).toString('base64url')}.`;
    answerWith({ id_token: unsigned });
    await rejects(googleIdentity('code', NONCE), 'google_invalid');
});

test('an unverified e-mail is refused', async () => {
    answerWith({ id_token: sign(claims({ email_verified: false })) });
    await rejects(googleIdentity('code', NONCE), 'google_unverified');
});

test('a missing e-mail is refused', async () => {
    answerWith({ id_token: sign(claims({ email: undefined })) });
    await rejects(googleIdentity('code', NONCE), 'google_no_email');
});

test('setup mistakes and used codes are told apart', async () => {
    answerWith({ error: 'invalid_client' }, 401);
    await rejects(googleIdentity('code', NONCE), 'google_setup');
    answerWith({ error: 'redirect_uri_mismatch' }, 400);
    await rejects(googleIdentity('code', NONCE), 'google_setup');
    answerWith({ error: 'invalid_grant' }, 400);
    await rejects(googleIdentity('code', NONCE), 'google_failed');
});

test('Google being unreachable is reported as such', async () => {
    globalThis.fetch = async () => {
        throw new Error('network down');
    };
    await rejects(googleIdentity('code', NONCE), 'google_unavailable');
});

test('only pictures served by Google over https are kept', () => {
    assert.equal(safePicture('https://lh3.googleusercontent.com/a/x'), 'https://lh3.googleusercontent.com/a/x');
    assert.equal(safePicture('http://lh3.googleusercontent.com/a/x'), null);
    assert.equal(safePicture('https://evil.example/googleusercontent.com/x'), null);
    assert.equal(safePicture('https://googleusercontent.com.evil.example/x'), null);
    assert.equal(safePicture('javascript:alert(1)'), null);
    assert.equal(safePicture(undefined), null);
});
