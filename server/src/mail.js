import nodemailer from 'nodemailer';
import { config } from './config.js';

let transport = null;
if (config.mail.host) {
    transport = nodemailer.createTransport({
        host: config.mail.host,
        port: config.mail.port,
        secure: config.mail.port === 465,
        auth: config.mail.user ? { user: config.mail.user, pass: config.mail.password } : undefined,
        // A mail server that does not answer must not hold a request or the scheduler up.
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 30000,
    });
}

export const mailReady = () => !!transport;

/** The one place a message leaves from. Tests replace `deliver` to look at what would be sent. */
export const outbox = {
    deliver: (message) => transport.sendMail(message),
};

const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * The look every e-mail shares: the name, a heading, the text, one button and a small footer.
 * Tables and inline styles, because that is what mail programs understand.
 */
export function emailHtml({ title, message, button = null, url = null, footer = '' }) {
    const paragraphs = String(message ?? '').split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:#3A3A5C;">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('');
    const action = button && url
        ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:10px 0 6px;"><tr><td style="border-radius:999px;background:#5046E5;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px;">${escapeHtml(button)}</a></td></tr></table>`
        : '';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#F1F2FF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F2FF;padding:28px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
<tr><td style="padding:0 6px 16px;font-size:18px;font-weight:700;color:#17153B;">${escapeHtml(config.appName)}</td></tr>
<tr><td style="background:#ffffff;border-radius:18px;padding:28px 26px;border:1px solid #E3E4F7;">
<h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#17153B;">${escapeHtml(title)}</h1>
${paragraphs}${action}
</td></tr>
<tr><td style="padding:16px 6px 0;font-size:12px;line-height:1.6;color:#7C7C9A;">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

export const emailLink = (href, label) => `<a href="${escapeHtml(href)}" style="color:#5046E5;">${escapeHtml(label)}</a>`;

/**
 * Send an e-mail. With no mail server configured the message is printed to the server log instead.
 * `html` is optional; `text` is always sent so plain mail programs can read it.
 */
export async function sendMail({ to, subject, text, html = null, headers = null }) {
    if (!transport) {
        console.log(`[mail not configured] To: ${to}\nSubject: ${subject}\n\n${text}\n`);
        return false;
    }
    await outbox.deliver({
        from: `"${config.mail.fromName}" <${config.mail.from}>`,
        to,
        subject,
        text,
        ...(html ? { html } : {}),
        ...(headers ? { headers } : {}),
    });
    return true;
}
