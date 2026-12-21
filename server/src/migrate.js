// Brings an existing database up to date when the API starts. Every step checks first,
// so running it again changes nothing. The same changes are written out as plain SQL in
// db/migrations/ for databases whose user may not alter tables.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pool, value } from './db.js';

/** What the running code may rely on. Filled in by ensureSchema(). */
export const schema = { notifications: false, clientUuid: false, journal: false, nicotine: false, buddies: false, avatar: false, emailPrefs: false, welcome: false };

const migrationDir = fileURLToPath(new URL('../db/migrations/', import.meta.url));

const columnExists = async (table, column) =>
    !!(await value('SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ? LIMIT 1', [table, column]));
const indexExists = async (table, index) =>
    !!(await value('SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ? LIMIT 1', [table, index]));
const tableExists = async (table) =>
    !!(await value('SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ? LIMIT 1', [table]));

/** Every migration file, oldest first, split into statements with comment lines skipped. */
function statements() {
    const files = fs.readdirSync(migrationDir).filter((f) => f.endsWith('.sql')).sort();
    const sql = files
        .map((f) => fs.readFileSync(migrationDir + f, 'utf8'))
        .join('\n')
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n');
    return sql.split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean);
}

async function apply(sql) {
    const addColumn = sql.match(/^ALTER TABLE `(\w+)` ADD COLUMN `(\w+)`/i);
    if (addColumn && (await columnExists(addColumn[1], addColumn[2]))) return;
    const addKey = sql.match(/^ALTER TABLE `(\w+)` ADD (?:UNIQUE )?KEY `(\w+)`/i);
    if (addKey && (await indexExists(addKey[1], addKey[2]))) return;
    await pool.query(sql);
}

export async function ensureSchema() {
    try {
        // Nothing to extend on a database that has not been set up yet.
        if (!(await tableExists('users'))) {
            console.warn('Database tables are missing: import server/db/schema.sql first.');
            return schema;
        }
        for (const sql of statements()) {
            try {
                await apply(sql);
            } catch (err) {
                console.error(`Database update skipped (${err.code || err.message}): ${sql.split('\n')[0].slice(0, 90)}`);
            }
        }
        schema.notifications =
            (await tableExists('notifications')) && (await tableExists('notification_preferences')) && (await tableExists('push_deliveries')) && (await columnExists('push_subscriptions', 'device_name'));
        schema.clientUuid = await columnExists('cigarette_events', 'client_uuid');
        schema.journal = (await columnExists('cigarette_events', 'mood')) && (await columnExists('cigarette_events', 'note'));
        schema.nicotine = await tableExists('nicotine_logs');
        schema.buddies = (await tableExists('buddies')) && (await tableExists('buddy_invites'));
        schema.avatar = await columnExists('users', 'avatar_url');
        schema.welcome = await columnExists('users', 'welcome_sent_at');
        schema.emailPrefs = (await columnExists('notification_preferences', 'email_weekly_report')) && (await columnExists('notification_preferences', 'email_reminders')) && (await columnExists('notification_preferences', 'email_alerts'));
        if (!schema.journal || !schema.nicotine || !schema.buddies) console.error('Some newer tables are missing: run server/db/migrations/2026_12_21_extras.sql by hand.');
        if (!schema.notifications) console.error('Notification tables are missing: run server/db/migrations/2026_12_18_notifications.sql by hand.');
    } catch (err) {
        console.error(`Could not check the database (${err.code || err.message}). Notifications stay off until it is reachable.`);
    }
    return schema;
}
