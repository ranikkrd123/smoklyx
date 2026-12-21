// The background job. Once a minute it looks for anything that is due (a reminder at a
// person's local time, a gap or delay that has just been reached, a delivery to try again)
// and sends it. It runs inside the API, so it works with every browser tab closed.
//
// Nothing here remembers what it sent: each notification carries a key for its event
// ("morning:2026-12-18"), and the database refuses a second one. A restart, a second copy of
// the app or an extra cron call can therefore never send the same thing twice.
import { pool, query, one, value } from '../db.js';
import { config } from '../config.js';
import { sqlDateTime, parse, today, addDays, subDays, startOfWeek, dayOfWeek, dayShort, round } from '../time.js';
import { schema, ensureSchema } from '../migrate.js';
import { notify, prune } from './notify.js';
import { processRetries, pushReady } from './push.js';
import { emailReady } from './email.js';
import { riskProfile } from './smart.js';
import { localParts, clockMinutes, inWindow } from './tz.js';
import { logsBetween, totalForRange, countForDate } from './stats.js';
import { formatDurationLabel, numberFormat } from './format.js';

// A reminder is sent in the first 45 minutes after its time. If the server was down for
// longer than that, it is skipped: a morning message at lunch helps nobody.
const REMINDER_WINDOW = 45;
// Gap and delay alerts are about a moment; they are only sent within 15 minutes of it.
const MOMENT_WINDOW_MS = 15 * 60 * 1000;

const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const money = (n) => `\u20B9${numberFormat(n, 0)}`;
const alreadySent = async (userId, key) => !!(await value('SELECT 1 FROM notifications WHERE user_id = ? AND dedupe_key = ? LIMIT 1', [userId, key]));

const MORNING_LINES = [
    'Make the first gap of the day a long one.',
    'One delayed cigarette today is a win.',
    'Small gaps add up. Start with the first.',
    'You set the pace today, not the habit.',
    'Try a delay timer on the first craving.',
    'Notice the urge, wait ten minutes, then decide.',
    'Every hour without one is recovery time.',
];

// ---- Daily reminders and the weekly report -----------------------------------

async function morning(u, local) {
    const yesterday = await countForDate(u.id, subDays(today(), 1));
    const limit = Number(u.daily_limit ?? 20);
    const line = MORNING_LINES[Number(local.date.slice(8)) % MORNING_LINES.length];
    const recap = yesterday > 0 ? `Yesterday: ${yesterday}${limit > 0 ? ` of ${limit}` : ''}. ` : 'Nothing logged yesterday. ';
    return { title: `Good morning, ${firstName(u.name)}`, message: `${recap}${line}`, url: '/dashboard' };
}

async function afternoon(u) {
    const count = await countForDate(u.id, today());
    const limit = Number(u.daily_limit ?? 20);
    let message;
    if (count === 0) message = 'Nothing logged yet today. Keep the gap going.';
    else if (limit > 0 && count < limit) message = `${count} of ${limit} so far, ${limit - count} left. Stretch the next gap a little.`;
    else if (limit > 0 && count === limit) message = `You are at your limit of ${limit}. A delay timer can carry you through the evening.`;
    else if (limit > 0) message = `${count} so far, ${count - limit} over your limit. Slow the rest of the day down.`;
    else message = `${plural(count, 'cigarette')} so far today.`;
    return { title: 'Afternoon check-in', message, url: '/dashboard' };
}

async function evening(u) {
    const count = await countForDate(u.id, today());
    const limit = Number(u.daily_limit ?? 20);
    const price = Number(u.price_per_cigarette ?? 15);
    const longest = Number((await value('SELECT MAX(gap_seconds) FROM cigarette_events WHERE user_id = ? AND logged_at >= ?', [u.id, `${today()} 00:00:00`])) ?? 0);
    const parts = [];
    if (count === 0) parts.push('A smoke-free day so far.');
    else if (limit > 0 && count <= limit) parts.push(`${count} of ${limit} today: within your limit.`);
    else if (limit > 0) parts.push(`${count} today, ${count - limit} over your limit of ${limit}.`);
    else parts.push(`${plural(count, 'cigarette')} today.`);
    if (longest >= 60) parts.push(`Longest gap: ${formatDurationLabel(longest).trim()}.`);
    if (count > 0 && price > 0) parts.push(`Spent ${money(count * price)}.`);
    return { title: 'Your day so far', message: parts.join(' '), url: '/dashboard' };
}

async function quitGoal(u) {
    const goal = (await one('SELECT body FROM personal_quit_goals WHERE user_id = ? LIMIT 1', [u.id]))?.body;
    // Only for people who have said they are quitting or written down why.
    if (!goal && !Number(u.quit_mode)) return null;
    const limit = Number(u.daily_limit ?? 20);
    const reason = goal ? `Your reason: \u201C${String(goal).trim().slice(0, 140)}\u201D.` : 'You are in quit mode.';
    return { title: 'Remember why', message: `${reason}${limit > 0 ? ` Today\u2019s limit is ${limit}.` : ''}`, url: '/dashboard#dash-delay' };
}

/** Last week (Monday to Sunday) against the week before. */
export async function weeklyReport(u, weekStart) {
    const end = addDays(weekStart, 6);
    const last = await totalForRange(u.id, weekStart, end);
    const before = await totalForRange(u.id, subDays(weekStart, 7), subDays(end, 7));
    if (last === 0 && before === 0) return null;

    const limit = Number(u.daily_limit ?? 20);
    const price = Number(u.price_per_cigarette ?? 15);
    const logs = await logsBetween(u.id, weekStart, end);
    const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    const within = days.filter((d) => (logs[d] ?? 0) <= limit).length;
    const best = days.reduce((a, b) => ((logs[b] ?? 0) < (logs[a] ?? 0) ? b : a));

    const parts = [];
    if (before > 0 && last !== before) {
        const pct = Math.abs(round(((last - before) / before) * 100));
        parts.push(`Last week: ${plural(last, 'cigarette')}, ${last < before ? 'down' : 'up'} ${pct}% from ${before}.`);
    } else if (before > 0) {
        parts.push(`Last week: ${plural(last, 'cigarette')}, the same as the week before.`);
    } else {
        parts.push(`Last week: ${plural(last, 'cigarette')}.`);
    }
    if (limit > 0) parts.push(`${within} of 7 days within your limit.`);
    if (price > 0) {
        const saved = (before - last) * price;
        parts.push(saved > 0 ? `Spent ${money(last * price)}, ${money(saved)} less than the week before.` : `Spent ${money(last * price)}.`);
    }
    parts.push(`Best day: ${dayShort(best)} (${logs[best] ?? 0}).`);
    return { title: last < before ? 'Weekly report: you smoked less' : 'Your weekly report', message: parts.join(' '), url: '/history' };
}

const REMINDERS = [
    { type: 'morning', pref: 'morning_reminder', time: 'morning_time', build: morning },
    { type: 'afternoon', pref: 'afternoon_reminder', time: 'afternoon_time', build: afternoon },
    { type: 'evening', pref: 'evening_reminder', time: 'evening_time', build: evening },
    { type: 'quit_goal', pref: 'quit_reminders', time: 'quit_goal_time', build: quitGoal },
];

async function runReminders(now) {
    const users = await query(
        `SELECT u.id, u.name, p.*, s.daily_limit, s.price_per_cigarette, s.quit_mode,
                (SELECT COUNT(*) FROM push_subscriptions ps WHERE ps.user_id = u.id) AS devices,
                (SELECT MAX(l.date) FROM cigarette_logs l WHERE l.user_id = u.id) AS last_log
           FROM users u
           JOIN notification_preferences p ON p.user_id = u.id
           LEFT JOIN user_settings s ON s.user_id = u.id
          WHERE u.is_disabled = 0 AND p.notification_enabled = 1`,
    );
    let created = 0;
    const utcToday = today();
    for (const u of users) {
        const local = localParts(now, u.timezone);
        const hasDevice = Number(u.devices) > 0;

        // Timed nudges are only worth writing for someone who can receive them: on a device, or by e-mail.
        if (hasDevice || (emailReady() && Number(u.email_reminders))) {
            for (const r of REMINDERS) {
                if (!Number(u[r.pref]) || !inWindow(local.minutes, clockMinutes(u[r.time]), REMINDER_WINDOW)) continue;
                const key = `${r.type}:${local.date}`;
                if (await alreadySent(u.id, key)) continue;
                const text = await r.build(u, local);
                if (text && (await notify(u.id, r.type, { ...text, dedupeKey: key, prefs: u, wait: true, now }))) created += 1;
            }
        }

        // Monday morning, the person's time, once the week has also turned over in UTC (the app counts days in UTC).
        // People without a device still get it in the app if they have logged anything lately.
        const active = hasDevice || (u.last_log && String(u.last_log).slice(0, 10) >= subDays(utcToday, 14));
        if (Number(u.weekly_report) && active && local.weekday === 1 && dayOfWeek(utcToday) === 1 && local.minutes >= (clockMinutes(u.morning_time) ?? 480)) {
            const weekStart = subDays(startOfWeek(utcToday), 7);
            const key = `weekly:${weekStart}`;
            if (!(await alreadySent(u.id, key))) {
                const text = await weeklyReport(u, weekStart);
                if (text && (await notify(u.id, 'weekly_report', { ...text, dedupeKey: key, prefs: u, wait: true, now }))) created += 1;
            }
        }
    }
    return created;
}

// ---- High-risk times --------------------------------------------------------------

// The warning goes out a quarter of an hour before the risky hour begins, and only in the
// first twenty minutes of that window: late, it would arrive in the middle of the hour it is about.
const RISK_LEAD = 15;
const RISK_WINDOW = 20;
const RISK_PER_DAY = 2;
const RISK_TIPS = [
    'Open Craving SOS before the urge builds.',
    'Start a delay timer now and see how far it carries you.',
    'Have a glass of water ready and step away for five minutes.',
    'Decide now what you will do instead when it hits.',
];

export async function runRiskAlerts(now, onlyUserId = null) {
    if (!schema.smart) return 0;
    const users = await query(
        `SELECT u.id, p.*
           FROM users u
           JOIN notification_preferences p ON p.user_id = u.id
          WHERE u.is_disabled = 0 AND p.notification_enabled = 1 AND p.risk_alerts = 1
            AND EXISTS (SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = u.id)`,
    );
    let created = 0;
    for (const u of users) {
        if (onlyUserId && u.id !== onlyUserId) continue;
        const local = localParts(now, u.timezone);
        const profile = await riskProfile(u.id, u.timezone, { now });
        if (!profile.enough) continue;
        // The strongest hours of the day get the day's warnings.
        const chosen = [...profile.risk_hours].sort((a, b) => b.count - a.count).slice(0, RISK_PER_DAY);
        for (const h of chosen) {
            if (!inWindow(local.minutes, (h.hour * 60 - RISK_LEAD + 1440) % 1440, RISK_WINDOW)) continue;
            // Named for the day the hour falls on, so a warning sent at 23:45 for midnight is not repeated.
            const key = `risk:${localParts(new Date(now.getTime() + RISK_LEAD * 60000), u.timezone).date}:${h.hour}`;
            if (await alreadySent(u.id, key)) continue;
            // Someone who has just smoked does not need to be told a craving is coming.
            const recent = await value('SELECT 1 FROM cigarette_events WHERE user_id = ? AND logged_at >= ? LIMIT 1', [u.id, sqlDateTime(new Date(now.getTime() - 30 * 60000))]);
            if (recent) continue;
            const tip = RISK_TIPS[(Number(local.date.slice(8)) + h.hour) % RISK_TIPS.length];
            const sent = await notify(u.id, 'risk_time', {
                wait: true,
                now,
                prefs: u,
                url: '/dashboard?sos=1',
                dedupeKey: key,
                title: `${h.label} is usually a tough hour`,
                message: `About ${h.share}% of your cigarettes happen around ${h.label}. ${tip}`,
            });
            if (sent) created += 1;
        }
    }
    return created;
}

// ---- Target gap ---------------------------------------------------------------

async function runGapAlerts(now) {
    // The latest cigarette of everyone who set a target gap and has a device to tell.
    const rows = await query(
        `SELECT s.user_id, s.target_gap_minutes, e.id AS event_id, e.logged_at
           FROM user_settings s
           JOIN users u ON u.id = s.user_id AND u.is_disabled = 0
           JOIN notification_preferences p ON p.user_id = s.user_id AND p.notification_enabled = 1 AND p.target_gap_alerts = 1
           JOIN cigarette_events e ON e.id = (SELECT e2.id FROM cigarette_events e2 WHERE e2.user_id = s.user_id ORDER BY e2.logged_at DESC, e2.id DESC LIMIT 1)
          WHERE s.target_gap_minutes > 0 AND e.logged_at >= ?
            AND EXISTS (SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = s.user_id)`,
        [sqlDateTime(new Date(now.getTime() - 8 * 86400000))],
    );
    let created = 0;
    for (const r of rows) {
        const target = Number(r.target_gap_minutes) * 60 * 1000;
        const elapsed = now.getTime() - parse(r.logged_at).getTime();
        const label = formatDurationLabel(target / 1000).trim();
        if (elapsed >= target && elapsed < target + MOMENT_WINDOW_MS) {
            const sent = await notify(r.user_id, 'gap_achieved', {
                wait: true,
                now,
                url: '/dashboard',
                dedupeKey: `gap_achieved:${r.event_id}`,
                title: 'Target gap reached',
                message: `${label} since your last cigarette. You hit your target \u2014 every minute from here is a bonus.`,
            });
            if (sent) created += 1;
        } else if (target >= 20 * 60 * 1000 && elapsed >= target * 0.8 && elapsed < target) {
            // Skipped for short targets, where "almost" and "reached" would arrive together.
            const left = Math.max(1, Math.round((target - elapsed) / 60000));
            const sent = await notify(r.user_id, 'gap_almost', {
                wait: true,
                now,
                url: '/dashboard',
                dedupeKey: `gap_almost:${r.event_id}`,
                title: 'Almost at your target gap',
                message: `${plural(left, 'minute')} to go to your ${label} gap. Hold on a little longer.`,
            });
            if (sent) created += 1;
        }
    }
    return created;
}

// ---- Delay timer ----------------------------------------------------------------

async function runDelayAlerts(now) {
    const rows = await query(
        `SELECT s.user_id, s.delay_started_at, s.delay_planned_minutes
           FROM user_settings s
           JOIN users u ON u.id = s.user_id AND u.is_disabled = 0
           JOIN notification_preferences p ON p.user_id = s.user_id AND p.notification_enabled = 1 AND p.quit_reminders = 1
          WHERE s.delay_started_at IS NOT NULL AND s.delay_locked_until <= ? AND s.delay_locked_until > ?
            AND EXISTS (SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = s.user_id)`,
        [sqlDateTime(now), sqlDateTime(new Date(now.getTime() - MOMENT_WINDOW_MS))],
    );
    let created = 0;
    for (const r of rows) {
        const minutes = Number(r.delay_planned_minutes ?? 0);
        const sent = await notify(r.user_id, 'delay_completed', {
            wait: true,
            now,
            url: '/dashboard#dash-delay',
            dedupeKey: `delay_done:${r.delay_started_at}`,
            title: 'Delay complete',
            message: `Your ${plural(minutes, 'minute')} delay is over and you outlasted the craving. Open the app to collect your XP.`,
        });
        if (sent) created += 1;
    }
    return created;
}

// ---- The tick --------------------------------------------------------------------

let running = false;
let lastPrune = '';
let lastSchemaCheck = 0;

/**
 * One pass. Safe to call from several places at once: a database lock lets one through
 * and the others return straight away.
 */
/**
 * One welcome notification per account, ever: for everyone already here the first time this runs,
 * and for each new account within a minute of signing up. The date on the account is set first,
 * so a second server or a restart cannot send it twice.
 */
export async function runWelcome(now = new Date(), onlyUserId = null) {
    if (!schema.welcomeNote) return 0;
    const users = await query(
        `SELECT id, name FROM users WHERE welcome_notified_at IS NULL AND is_disabled = 0 ${onlyUserId ? 'AND id = ?' : ''} ORDER BY id LIMIT 200`,
        onlyUserId ? [onlyUserId] : [],
    );
    let sent = 0;
    for (const u of users) {
        const [res] = await pool.query('UPDATE users SET welcome_notified_at = ? WHERE id = ? AND welcome_notified_at IS NULL', [sqlDateTime(now), u.id]);
        if (!res.affectedRows) continue;
        const first = String(u.name || '').trim().split(/\s+/)[0];
        const made = await notify(u.id, 'announcement', {
            title: first ? `Welcome to ${config.appName}, ${first}` : `Welcome to ${config.appName}`,
            message: 'Log each cigarette in a tap and watch the gaps between them grow. When a craving hits, press Craving SOS. We are glad you are here.',
            url: '/dashboard',
            dedupeKey: 'welcome',
            now,
        });
        if (made) sent += 1;
    }
    return sent;
}

export async function tick(now = new Date()) {
    if (running) return { skipped: 'busy' };
    running = true;
    let conn = null;
    try {
        if (!schema.notifications) {
            // The database may not have been reachable when the app started.
            if (Date.now() - lastSchemaCheck < 5 * 60 * 1000) return { skipped: 'no tables' };
            lastSchemaCheck = Date.now();
            await ensureSchema();
            if (!schema.notifications) return { skipped: 'no tables' };
        }
        conn = await pool.getConnection();
        const [[lock]] = await conn.query("SELECT GET_LOCK('smoklyx_notify_tick', 0) AS ok");
        if (Number(lock.ok) !== 1) return { skipped: 'locked' };

        const out = { welcome: 0, reminders: 0, risk: 0, gaps: 0, delays: 0, retries: 0 };
        const step = async (name, fn) => {
            try {
                out[name] = await fn();
            } catch (err) {
                console.error(`Scheduler step "${name}" failed:`, err.code || err.message);
            }
        };
        // Everyone gets a preferences row, so the defaults apply without a visit to the settings page.
        await step('prefs', async () => {
            const ts = sqlDateTime(now);
            await pool.query('INSERT IGNORE INTO notification_preferences (user_id, created_at, updated_at) SELECT id, ?, ? FROM users', [ts, ts]);
        });
        await step('welcome', () => runWelcome(now));
        await step('reminders', () => runReminders(now));
        await step('risk', () => runRiskAlerts(now));
        await step('gaps', () => runGapAlerts(now));
        await step('delays', () => runDelayAlerts(now));
        if (pushReady()) await step('retries', async () => (await processRetries(now)).sent);
        if (lastPrune !== today()) {
            lastPrune = today();
            await step('prune', () => prune(now));
        }
        delete out.prefs;
        delete out.prune;
        return out;
    } catch (err) {
        console.error('Scheduler tick failed:', err.code || err.message);
        return { error: true };
    } finally {
        if (conn) {
            await conn.query("SELECT RELEASE_LOCK('smoklyx_notify_tick')").catch(() => {});
            conn.release();
        }
        running = false;
    }
}

let timer = null;
export function startScheduler() {
    if (timer || !config.push.scheduler) return;
    // Start on the minute so reminders land close to the time people chose.
    const wait = 60000 - (Date.now() % 60000) + 2000;
    setTimeout(() => {
        tick();
        timer = setInterval(tick, 60000);
    }, wait);
    console.log('Notification scheduler: on (checks every minute).');
}
