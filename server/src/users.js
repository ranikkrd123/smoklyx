import bcrypt from 'bcryptjs';
import { one, insert, value } from './db.js';
import { sqlDateTime } from './time.js';
import { getSettings } from './services/settings.js';
import { ValidationError } from './http.js';

export const hashPassword = (plain) => bcrypt.hash(plain, 12);
export const checkPassword = (plain, hash) => bcrypt.compare(plain, hash || '');

export async function emailTaken(email, exceptId = null) {
    return !!(await value('SELECT 1 FROM users WHERE email = ? AND id <> ? LIMIT 1', [email, exceptId ?? 0]));
}

export async function assertEmailFree(email, exceptId = null) {
    if (await emailTaken(email, exceptId)) throw new ValidationError({ email: 'The email has already been taken.' });
}

/** Create an account together with its default settings. */
export async function createUser({ name, email, password, role = 'user', isOnboarded = false, googleId = null, verified = false }) {
    const ts = sqlDateTime();
    const id = await insert('users', {
        name,
        email,
        password: await hashPassword(password),
        role,
        google_id: googleId,
        is_disabled: 0,
        is_onboarded: isOnboarded ? 1 : 0,
        email_verified_at: verified ? ts : null,
        created_at: ts,
        updated_at: ts,
    });
    await getSettings(id);
    return one('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
}
