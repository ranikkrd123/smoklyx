import nodemailer from 'nodemailer';
import { config } from './config.js';

let transport = null;
if (config.mail.host) {
    transport = nodemailer.createTransport({
        host: config.mail.host,
        port: config.mail.port,
        secure: config.mail.port === 465,
        auth: config.mail.user ? { user: config.mail.user, pass: config.mail.password } : undefined,
    });
}

/** Send an e-mail. With no mail server configured the message is printed to the server log instead. */
export async function sendMail({ to, subject, text }) {
    if (!transport) {
        console.log(`[mail not configured] To: ${to}\nSubject: ${subject}\n\n${text}\n`);
        return;
    }
    await transport.sendMail({ from: `"${config.mail.fromName}" <${config.mail.from}>`, to, subject, text });
}
