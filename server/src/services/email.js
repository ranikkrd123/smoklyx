// Notifications by e-mail. Only a few kinds are worth an e-mail, each behind its own switch,
// and every message carries a link that stops them without signing in.
import crypto from 'node:crypto';
import { config } from '../config.js';
import { pool, one, update } from '../db.js';
import { sqlDateTime } from '../time.js';
import { schema } from '../migrate.js';
import { sendMail, mailReady, emailHtml, emailLink } from '../mail.js';

/** The kinds that can go out by e-mail, and the preference that allows each. */
export const EMAIL_TYPES = {
    weekly_report: 'email_weekly_report',
    morning: 'email_reminders',
    afternoon: 'email_reminders',
    evening: 'email_reminders',
    quit_goal: 'email_reminders',
    limit_reached: 'email_alerts',
    limit_exceeded: 'email_alerts',
};
export const EMAIL_TOGGLES = ['email_weekly_report', 'email_reminders', 'email_alerts'];

export const emailReady = () => mailReady() && schema.emailPrefs;

/** Does this person want this kind by e-mail? */
export function wantsEmail(type, prefs) {
    const pref = EMAIL_TYPES[type];
    return !!pref && emailReady() && !!Number(prefs?.notification_enabled) && !!Number(prefs?.[pref]);
}

// ---- Stopping e-mails without signing in --------------------------------------

const sign = (userId) => crypto.createHmac('sha256', config.jwtSecret).update(`email-off:${userId}`).digest('base64url');

export const unsubscribeUrl = (userId) => `${config.appUrl}/email/unsubscribe?u=${userId}&t=${sign(userId)}`;

export function validUnsubscribe(userId, token) {
    const expected = sign(userId);
    const given = String(token || '');
    return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** Switch every notification e-mail off for one person. Account e-mails (password reset) are not affected. */
export async function stopEmails(userId) {
    if (!schema.emailPrefs) return;
    await update('notification_preferences', { email_weekly_report: 0, email_reminders: 0, email_alerts: 0, updated_at: sqlDateTime() }, 'user_id = ?', [userId]);
}

// ---- Sending ------------------------------------------------------------------

const BUTTONS = { weekly_report: 'See your week', limit_reached: 'Open your dashboard', limit_exceeded: 'Open your dashboard' };
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';
const absolute = (url) => `${config.appUrl}${String(url || '/dashboard').startsWith('/') ? url : '/dashboard'}`;

function footerFor(userId) {
    const settings = `${config.appUrl}/notifications/settings`;
    const off = unsubscribeUrl(userId);
    return {
        html: `You are receiving this because e-mail notifications are on in your ${config.appName} account. ${emailLink(settings, 'Change what you get')} or ${emailLink(off, 'stop these e-mails')}.`,
        text: `Change what you get: ${settings}\nStop these e-mails: ${off}`,
        headers: { 'List-Unsubscribe': `<${off}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    };
}

/** E-mail one notification that has just been recorded. Returns true when it was handed to the mail server. */
export async function emailNotification(userId, row) {
    const user = await one('SELECT id, name, email, is_disabled FROM users WHERE id = ? LIMIT 1', [userId]);
    if (!user?.email || Number(user.is_disabled)) return false;
    const url = absolute(row.url);
    const button = BUTTONS[row.type] || `Open ${config.appName}`;
    const foot = footerFor(userId);
    return sendMail({
        to: user.email,
        subject: row.title,
        text: `${row.message}\n\n${button}: ${url}\n\n--\n${foot.text}`,
        html: emailHtml({ title: row.title, message: row.message, button, url, footer: foot.html }),
        headers: foot.headers,
    });
}

/** The "send me a test" button in settings. */
export async function sendTestEmail(user) {
    const foot = footerFor(user.id);
    const title = 'E-mail notifications are working';
    const message = `Hi ${firstName(user.name)}, this is how ${config.appName} will reach you by e-mail.\n\nYou choose which messages arrive here in your notification settings.`;
    const url = `${config.appUrl}/notifications/settings`;
    return sendMail({ to: user.email, subject: title, text: `${message}\n\n${url}\n\n--\n${foot.text}`, html: emailHtml({ title, message, button: 'Notification settings', url, footer: foot.html }), headers: foot.headers });
}

/**
 * Welcome each person once: when the account is made, or, for an account that is older than
 * this e-mail, the next time they sign in or open the app. The database marks it as sent
 * before it goes out, so two requests at the same moment cannot send it twice.
 * Never gets in the way of signing in.
 */
export async function welcomeOnce(user) {
    try {
        if (!mailReady() || !schema.welcome || !user?.email || user.welcome_sent_at || Number(user.is_disabled)) return false;
        const [res] = await pool.query('UPDATE users SET welcome_sent_at = ? WHERE id = ? AND welcome_sent_at IS NULL', [sqlDateTime(), user.id]);
        if (!res.affectedRows) return false;
        sendWelcomeEmail(user);
        return true;
    } catch (err) {
        console.error('Welcome e-mail was not sent:', err.code || err.message);
        return false;
    }
}

function sendWelcomeEmail(user) {
    if (!mailReady() || !user?.email) return;
    const title = `Welcome to ${config.appName}, ${firstName(user.name)}`;
    const message = `Your account is ready.\n\nStart by logging today\u2019s cigarettes honestly. You do not have to quit today; you only have to notice. The app will show you where you stand and help you stretch the gaps at your own pace.\n\n${config.appName} is a tracking tool, not medical advice. If you want help quitting, talk to a doctor.`;
    const url = `${config.appUrl}/dashboard`;
    const footer = `You are receiving this because an account was created with this address at ${emailLink(config.appUrl, config.appUrl.replace(/^https?:\/\//, ''))}. If that was not you, reply to this e-mail.`;
    sendMail({ to: user.email, subject: title, text: `${message}\n\n${url}`, html: emailHtml({ title, message, button: 'Open your dashboard', url, footer }) }).catch((err) => console.error('Welcome e-mail failed:', err.code || err.message));
}
