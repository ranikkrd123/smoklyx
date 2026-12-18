import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

// server/.env, wherever the app is started from. On a host that sets the variables itself the file is simply absent.
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });

const env = process.env;
const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));

export const config = {
    env: env.NODE_ENV || 'development',
    isProd: env.NODE_ENV === 'production',
    port: Number(env.PORT || 5000),
    appName: env.APP_NAME || 'Smokly X',
    // Public address of the site, used in e-mail links and Google sign-in.
    appUrl: (env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''),
    clientOrigin: (env.CLIENT_ORIGIN || env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''),
    jwtSecret: env.JWT_SECRET || '',
    cookieName: 'smoklyx_session',
    cookieSecure: bool(env.COOKIE_SECURE, env.NODE_ENV === 'production'),
    db: {
        host: env.DB_HOST || env.MYSQL_HOST || '127.0.0.1',
        port: Number(env.DB_PORT || env.MYSQL_PORT || 3306),
        name: env.DB_NAME || env.DB_DATABASE || env.MYSQL_DATABASE || 'cigragrate_db',
        user: env.DB_USER || env.DB_USERNAME || env.MYSQL_USER || 'root',
        password: env.DB_PASSWORD || env.DB_PASS || env.MYSQL_PASSWORD || '',
    },
    mail: {
        host: env.MAIL_HOST || '',
        port: Number(env.MAIL_PORT || 587),
        user: env.MAIL_USERNAME || '',
        password: env.MAIL_PASSWORD || '',
        from: env.MAIL_FROM_ADDRESS || 'hello@example.com',
        fromName: env.MAIL_FROM_NAME || env.APP_NAME || 'Smokly X',
    },
    google: {
        clientId: env.GOOGLE_CLIENT_ID || '',
        clientSecret: env.GOOGLE_CLIENT_SECRET || '',
    },
    vapid: {
        publicKey: env.VAPID_PUBLIC_KEY || '',
        privateKey: env.VAPID_PRIVATE_KEY || '',
        subject: env.VAPID_SUBJECT || 'mailto:hello@example.com',
    },
    push: {
        // The background job that sends reminders. Switch it off on all but one copy of the app if you run several.
        scheduler: bool(env.SCHEDULER_ENABLED, true),
        // Lets an outside timer (a host's cron job) run the reminders: GET /api/cron/tick with this key.
        cronSecret: env.CRON_SECRET || '',
        // Extra push-service hosts to accept besides the browsers' own, comma separated. Normally empty.
        extraHosts: (env.PUSH_EXTRA_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean),
    },
};

if (!config.jwtSecret) {
    throw new Error('JWT_SECRET is not set. Copy server/.env.example to server/.env and fill it in.');
}
