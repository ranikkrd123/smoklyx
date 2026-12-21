import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { value } from './db.js';
import { HttpError, wrap } from './http.js';
import { loadUser, requireAuth, requireAjax } from './auth.js';
import authRoutes from './routes/auth.js';
import trackingRoutes from './routes/tracking.js';
import accountRoutes from './routes/account.js';
import { admin, superAdmin } from './routes/admin.js';
import notificationRoutes from './routes/notifications.js';
import extrasRoutes from './routes/extras.js';
import { ensureSchema, schema, migrationErrors } from './migrate.js';
import { startScheduler, tick } from './services/scheduler.js';
import { pushReady } from './services/push.js';
import { googleReady } from './services/google.js';
import { mailReady } from './mail.js';
import { validUnsubscribe, stopEmails } from './services/email.js';

// In production the built React app is served from here too, so one process runs the whole site.
// Hosts differ in where they leave the build, so look in each place it can end up.
const here = path.dirname(fileURLToPath(import.meta.url));
const siteDir = [
    path.resolve(here, '../public'), // copy kept in the repository
    path.resolve(here, '../../client/dist'),
    path.resolve(here, '../../dist'),
    path.resolve(process.cwd(), 'client/dist'),
    path.resolve(process.cwd(), 'dist'),
].find((dir) => fs.existsSync(path.join(dir, 'index.html')));

const app = express();
if (config.isProd) app.set('trust proxy', 1);

// One address for the site: www.<site> goes to <site>. Sign-in cookies belong to a single host, so
// a visitor who stays on the other one would be signed out, and Google sign-in would fail.
const siteUrl = new URL(config.appUrl);
app.use((req, res, next) => {
    if (req.hostname !== `www.${siteUrl.hostname}`) return next();
    res.redirect(req.method === 'GET' || req.method === 'HEAD' ? 301 : 308, `${siteUrl.origin}${req.originalUrl}`);
});

app.use(
    helmet({
        // The page loads its fonts from Google and plays its own audio; everything else is same-origin.
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.bunny.net'],
                fontSrc: ["'self'", 'https://fonts.bunny.net', 'data:'],
                // Profile pictures of people who signed in with Google.
                imgSrc: ["'self'", 'data:', 'blob:', 'https://*.googleusercontent.com'],
                mediaSrc: ["'self'", 'blob:'],
                connectSrc: ["'self'"],
                workerSrc: ["'self'"],
                manifestSrc: ["'self'"],
            },
        },
    }),
);
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

const api = express.Router();
api.use(loadUser);
api.use(requireAjax);
// A quick look at what is working. Only an error code is shown, never connection details.
api.get('/health', async (req, res) => {
    let db = 'ok';
    try {
        await value('SELECT COUNT(*) FROM users');
    } catch (err) {
        db = err.code || 'error';
    }
    // Which newer parts of the database are in place, and why an update was refused (an error code and
    // the statement's first words, never connection details).
    const missing = Object.entries(schema).filter(([, ok]) => !ok).map(([name]) => name);
    res.json({
        ok: true,
        db,
        site: siteDir ? 'ok' : 'missing',
        notifications: schema.notifications ? 'ok' : 'missing',
        push: pushReady() ? 'ok' : 'not configured',
        scheduler: config.push.scheduler ? 'on' : 'off',
        mail: mailReady() ? 'ok' : 'not configured',
        google: !googleReady() ? 'not configured' : process.env.APP_URL ? 'ok' : 'APP_URL not set',
        ...(missing.length ? { database_missing: missing } : {}),
        ...(migrationErrors.length ? { database_errors: migrationErrors.slice(0, 12) } : {}),
    });
});
// For hosts that put the app to sleep: an outside timer opens this once a minute to send what is due.
// It answers only to the secret from the server's settings, compared in constant time.
api.get(
    '/cron/tick',
    wrap(async (req, res) => {
        const expected = config.push.cronSecret;
        const given = String(req.get('x-cron-key') || req.query.key || '');
        const same = expected.length >= 16 && given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
        if (!same) return res.status(404).json({ message: 'Not found.' });
        res.json({ ok: true, ...(await tick()) });
    }),
);
api.use('/auth', authRoutes);
api.use(requireAuth);
api.use('/admin', admin);
api.use('/super', superAdmin);
api.use(trackingRoutes);
api.use(accountRoutes);
api.use(notificationRoutes);
api.use(extrasRoutes);
api.use((req, res) => res.status(404).json({ message: 'Not found.' }));

app.use('/api', api);

// The "stop these e-mails" link in every notification e-mail. It works without signing in: the
// link itself proves who it is for. Opening it only asks; the button (or a mail program's own
// one-click unsubscribe, which posts here) makes the change, so a link scanner cannot.
const unsubscribePage = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} — ${config.appName}</title></head>
<body style="margin:0;background:#F1F2FF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#17153B;">
<main style="max-width:460px;margin:12vh auto 0;padding:28px 26px;background:#fff;border:1px solid #E3E4F7;border-radius:18px;">
<p style="margin:0 0 10px;font-weight:700;">${config.appName}</p><h1 style="margin:0 0 12px;font-size:22px;">${title}</h1>${body}</main></body></html>`;
const unsubscribeUser = (req) => {
    const id = Number(req.query.u);
    return Number.isInteger(id) && id > 0 && validUnsubscribe(id, req.query.t) ? id : null;
};
const para = (text) => `<p style="margin:0 0 14px;line-height:1.6;color:#3A3A5C;">${text}</p>`;
const homeLink = `<p style="margin:0;"><a href="${siteUrl.origin}/" style="color:#5046E5;">Back to ${config.appName}</a></p>`;
app.get('/email/unsubscribe', (req, res) => {
    if (!unsubscribeUser(req)) return res.status(400).send(unsubscribePage('This link is not valid', para('Sign in and open notification settings to change your e-mails.') + homeLink));
    const action = `/email/unsubscribe?u=${encodeURIComponent(req.query.u)}&t=${encodeURIComponent(req.query.t)}`;
    res.send(unsubscribePage('Stop notification e-mails?', `${para('You will no longer get weekly reports, reminders or alerts by e-mail. Account e-mails, such as a password reset you ask for, still arrive.')}<form method="post" action="${action}"><button type="submit" style="padding:12px 24px;border:0;border-radius:999px;background:#5046E5;color:#fff;font-size:15px;font-weight:600;cursor:pointer;">Stop these e-mails</button></form>`));
});
app.post(
    '/email/unsubscribe',
    wrap(async (req, res) => {
        const id = unsubscribeUser(req);
        if (!id) return res.status(400).send(unsubscribePage('This link is not valid', para('Sign in and open notification settings to change your e-mails.') + homeLink));
        await stopEmails(id);
        res.send(unsubscribePage('Done', para('Notification e-mails are switched off. You can turn them back on in notification settings at any time.') + homeLink));
    }),
);

if (siteDir) {
    app.use(
        express.static(siteDir, {
            index: false,
            maxAge: config.isProd ? '1h' : 0,
            setHeaders(res, file) {
                const name = file.replace(/\\/g, '/');
                // The service worker and the manifest must always be the current ones; built files carry a hash in their name.
                if (/\/(smoklyx-sw\.js|manifest\.json|offline\.html)$/.test(name)) res.setHeader('Cache-Control', 'no-cache');
                else if (config.isProd && name.includes('/assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            },
        }),
    );
    app.get(/^(?!\/api\/).*/, (req, res) => res.sendFile(path.join(siteDir, 'index.html')));
}

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ message: err.message, ...err.extra });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ message: 'The request could not be read.' });
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on our side. Please try again.' });
});

app.listen(config.port, () => {
    console.log(`${config.appName} API listening on http://localhost:${config.port}`);
    console.log(siteDir ? `Serving the site from ${siteDir}` : 'No built site found: only the API is being served.');
    // Bring the tables up to date, then start sending what is due.
    ensureSchema().then(() => {
        console.log(`Push notifications: ${pushReady() ? 'on' : 'off (VAPID keys are not set)'}.`);
        startScheduler();
    });
});
