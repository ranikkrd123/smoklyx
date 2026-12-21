// The newer, smaller features: the week summary, the craving journal, other nicotine
// products, buddies and the data export.
import crypto from 'node:crypto';
import { query, one, value, insert, pool } from '../db.js';
import { today, startOfWeek, addDays, subDays, sqlDateTime, parse, iso, round, dayLong } from '../time.js';
import { totalForRange, logsBetween, streakUnderLimitWithFreezes, moneyForCount } from './stats.js';
import { getSettings } from './settings.js';
import { localParts } from './tz.js';
import { formatDurationLabel } from './format.js';
import { schema } from '../migrate.js';
import { timeZoneOf } from './behavior.js';

const TRIGGER_LABELS = { stress: 'Stress', boredom: 'Boredom', after_food: 'After food', social: 'Social', habit: 'Habit' };

const hourLabel = (h) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;

// ---- Week summary -----------------------------------------------------------

async function weekNumbers(userId, start, limit, price, tz) {
    const end = addDays(start, 6);
    const logs = await logsBetween(userId, start, end);
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i)).filter((d) => d <= today());
    const total = days.reduce((sum, d) => sum + (logs[d] ?? 0), 0);
    const events = await query('SELECT logged_at, trigger_type, gap_seconds FROM cigarette_events WHERE user_id = ? AND logged_at BETWEEN ? AND ?', [userId, `${start} 00:00:00`, `${end} 23:59:59`]);

    const hours = new Array(24).fill(0);
    const triggers = {};
    let longestGap = null;
    for (const e of events) {
        hours[Math.floor(localParts(parse(e.logged_at), tz).minutes / 60)] += 1;
        triggers[e.trigger_type] = (triggers[e.trigger_type] ?? 0) + 1;
        if (e.gap_seconds !== null && (longestGap === null || Number(e.gap_seconds) > longestGap)) longestGap = Number(e.gap_seconds);
    }
    const peak = hours.reduce((best, c, h) => (c > hours[best] ? h : best), 0);
    const topTrigger = Object.keys(triggers).sort((a, b) => triggers[b] - triggers[a])[0] ?? null;
    const best = days.length ? days.reduce((a, b) => ((logs[b] ?? 0) < (logs[a] ?? 0) ? b : a)) : null;

    return {
        total,
        days_counted: days.length,
        days_within_limit: limit > 0 ? days.filter((d) => (logs[d] ?? 0) <= limit).length : null,
        money: moneyForCount(total, price),
        longest_gap_seconds: longestGap,
        longest_gap_label: formatDurationLabel(longestGap),
        peak_hour_label: events.length ? hourLabel(peak) : null,
        top_trigger: topTrigger ? (TRIGGER_LABELS[topTrigger] ?? topTrigger) : null,
        best_day: best ? { date: best, label: dayLong(best), count: logs[best] ?? 0 } : null,
    };
}

/** This week so far against the same days of last week, so a Wednesday is not compared with a full week. */
export async function weekSummary(userId) {
    const settings = await getSettings(userId);
    const limit = Number(settings.daily_limit ?? 20);
    const price = Number(settings.price_per_cigarette ?? 15);
    const tz = await timeZoneOf(userId);
    const start = startOfWeek();
    const thisWeek = await weekNumbers(userId, start, limit, price, tz);
    const lastWeek = await weekNumbers(userId, subDays(start, 7), limit, price, tz);
    const lastSameDays = await totalForRange(userId, subDays(start, 7), subDays(today(), 7));

    const delta = thisWeek.total - lastSameDays;
    const pct = lastSameDays > 0 ? round((Math.abs(delta) / lastSameDays) * 100) : null;
    let headline = 'Your first week of numbers is taking shape.';
    if (lastSameDays > 0 && delta < 0) headline = `${Math.abs(delta)} fewer than this point last week${pct ? ` (down ${pct}%)` : ''}.`;
    else if (lastSameDays > 0 && delta > 0) headline = `${delta} more than this point last week${pct ? ` (up ${pct}%)` : ''}.`;
    else if (lastSameDays > 0) headline = 'Level with this point last week.';

    return {
        week_start: start,
        this_week: thisWeek,
        last_week: lastWeek,
        last_week_same_days: lastSameDays,
        delta,
        delta_pct: pct,
        money_delta: round((thisWeek.total - lastSameDays) * price, 2),
        headline,
        time_zone: tz,
    };
}

// ---- Craving journal --------------------------------------------------------

export const MOODS = ['calm', 'stressed', 'anxious', 'bored', 'tired', 'happy', 'sad', 'angry'];
const MOOD_LABELS = { calm: 'Calm', stressed: 'Stressed', anxious: 'Anxious', bored: 'Bored', tired: 'Tired', happy: 'Happy', sad: 'Sad', angry: 'Angry' };

const cleanNote = (note) => {
    const text = String(note ?? '').replace(/\s+/g, ' ').trim().slice(0, 280);
    return text || null;
};

export const journalFields = (data) => (schema.journal ? { mood: MOODS.includes(data.mood) ? data.mood : null, note: cleanNote(data.note) } : {});

function publicEntry(e) {
    return {
        id: e.id,
        logged_at: iso(e.logged_at),
        trigger: e.trigger_type,
        trigger_label: TRIGGER_LABELS[e.trigger_type] ?? e.trigger_type,
        gap_label: formatDurationLabel(e.gap_seconds === null ? null : Number(e.gap_seconds)),
        mood: e.mood ?? null,
        mood_label: e.mood ? (MOOD_LABELS[e.mood] ?? e.mood) : null,
        note: e.note ?? null,
    };
}

/** The latest entries, newest first, plus what the moods and triggers of the last 30 days say. */
export async function journal(userId, { before = null, limit = 30 } = {}) {
    if (!schema.journal) return { available: false, entries: [], next_before: null, moods: [], insight: null };
    const size = Math.min(60, Math.max(1, limit));
    const rows = await query(
        `SELECT id, logged_at, trigger_type, gap_seconds, mood, note FROM cigarette_events
         WHERE user_id = ? ${before ? 'AND id < ?' : ''} ORDER BY logged_at DESC, id DESC LIMIT ?`,
        before ? [userId, before, size + 1] : [userId, size + 1],
    );
    const more = rows.length > size;
    const entries = rows.slice(0, size).map(publicEntry);

    const since = `${subDays(today(), 29)} 00:00:00`;
    const moodRows = await query(
        'SELECT mood, trigger_type, COUNT(*) AS c FROM cigarette_events WHERE user_id = ? AND logged_at >= ? AND mood IS NOT NULL GROUP BY mood, trigger_type',
        [userId, since],
    );
    const byMood = {};
    for (const r of moodRows) {
        const m = (byMood[r.mood] ??= { key: r.mood, label: MOOD_LABELS[r.mood] ?? r.mood, count: 0, triggers: {} });
        m.count += Number(r.c);
        m.triggers[r.trigger_type] = Number(r.c);
    }
    const moods = Object.values(byMood)
        .sort((a, b) => b.count - a.count)
        .map(({ triggers, ...m }) => {
            const top = Object.keys(triggers).sort((a, b) => triggers[b] - triggers[a])[0];
            return { ...m, top_trigger: TRIGGER_LABELS[top] ?? top };
        });
    const tagged = moods.reduce((sum, m) => sum + m.count, 0);
    const top = moods[0];
    const insight =
        top && tagged >= 5
            ? `${round((top.count / tagged) * 100)}% of the cigarettes you tagged with a mood in the last 30 days were smoked feeling ${top.label.toLowerCase()}, most often with the trigger “${top.top_trigger}”.`
            : null;

    return { available: true, entries, next_before: more ? entries[entries.length - 1].id : null, moods, insight, mood_options: MOODS.map((key) => ({ key, label: MOOD_LABELS[key] })) };
}

export async function updateJournalEntry(userId, id, data) {
    if (!schema.journal) return null;
    const fields = journalFields(data);
    const [res] = await pool.query('UPDATE cigarette_events SET mood = ?, note = ?, updated_at = ? WHERE id = ? AND user_id = ?', [fields.mood, fields.note, sqlDateTime(), id, userId]);
    if (!res.affectedRows) return null;
    return publicEntry(await one('SELECT id, logged_at, trigger_type, gap_seconds, mood, note FROM cigarette_events WHERE id = ?', [id]));
}

// ---- Other nicotine: vapes and replacement products -------------------------

export const NICOTINE_KINDS = [
    { key: 'vape', label: 'Vape session', short: 'Vape' },
    { key: 'gum', label: 'Nicotine gum', short: 'Gum' },
    { key: 'lozenge', label: 'Lozenge', short: 'Lozenge' },
    { key: 'pouch', label: 'Pouch', short: 'Pouch' },
    { key: 'patch', label: 'Patch', short: 'Patch' },
];
export const NICOTINE_KEYS = NICOTINE_KINDS.map((k) => k.key);

async function nicotineCounts(userId, from) {
    const rows = await query('SELECT kind, COUNT(*) AS c FROM nicotine_logs WHERE user_id = ? AND logged_at >= ? GROUP BY kind', [userId, `${from} 00:00:00`]);
    return Object.fromEntries(rows.map((r) => [r.kind, Number(r.c)]));
}

/** Today's and this week's counts per product. These never count towards the cigarette limit. */
export async function nicotinePayload(userId) {
    if (!schema.nicotine) return { available: false, kinds: [] };
    const day = await nicotineCounts(userId, today());
    const week = await nicotineCounts(userId, startOfWeek());
    const kinds = NICOTINE_KINDS.map((k) => ({ ...k, today: day[k.key] ?? 0, week: week[k.key] ?? 0 }));
    return { available: true, kinds, today_total: kinds.reduce((s, k) => s + k.today, 0), week_total: kinds.reduce((s, k) => s + k.week, 0) };
}

export async function logNicotine(userId, kind) {
    const ts = sqlDateTime();
    await insert('nicotine_logs', { user_id: userId, kind, logged_at: ts, created_at: ts });
}

/** Take back the most recent entry of a kind made today (a mis-tap). */
export async function undoNicotine(userId, kind) {
    const last = await one('SELECT id FROM nicotine_logs WHERE user_id = ? AND kind = ? AND logged_at >= ? ORDER BY id DESC LIMIT 1', [userId, kind, `${today()} 00:00:00`]);
    if (!last) return false;
    await query('DELETE FROM nicotine_logs WHERE id = ?', [last.id]);
    return true;
}

// ---- Buddies ----------------------------------------------------------------

export const MAX_BUDDIES = 20;

const newCode = () => crypto.randomBytes(9).toString('base64url');

/** The person's invite code, made the first time it is asked for. `fresh` replaces it, which cancels old links. */
export async function inviteCode(userId, fresh = false) {
    const existing = await value('SELECT code FROM buddy_invites WHERE user_id = ? LIMIT 1', [userId]);
    if (existing && !fresh) return existing;
    const code = newCode();
    await query('INSERT INTO buddy_invites (user_id, code, created_at) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE code = VALUES(code), created_at = VALUES(created_at)', [userId, code, sqlDateTime()]);
    return code;
}

const buddyCount = async (userId) => Number((await value('SELECT COUNT(*) FROM buddies WHERE user_id = ?', [userId])) ?? 0);

/** Link two people, both ways. Returns { ok, message, name }. */
export async function acceptInvite(userId, code) {
    const owner = await one(
        "SELECT u.id, u.name FROM buddy_invites i JOIN users u ON u.id = i.user_id WHERE i.code = ? AND u.is_disabled = 0 LIMIT 1",
        [String(code || '')],
    );
    if (!owner) return { ok: false, message: 'That invite link is no longer valid. Ask your friend for a new one.' };
    if (owner.id === userId) return { ok: false, message: 'That is your own invite link. Send it to a friend.' };
    if (await value('SELECT 1 FROM buddies WHERE user_id = ? AND buddy_id = ? LIMIT 1', [userId, owner.id])) return { ok: true, already: true, name: owner.name, message: `You and ${owner.name} are already buddies.` };
    if ((await buddyCount(userId)) >= MAX_BUDDIES) return { ok: false, message: `You can have up to ${MAX_BUDDIES} buddies.` };
    if ((await buddyCount(owner.id)) >= MAX_BUDDIES) return { ok: false, message: `${owner.name} already has the most buddies allowed.` };
    const ts = sqlDateTime();
    await query('INSERT IGNORE INTO buddies (user_id, buddy_id, created_at) VALUES (?, ?, ?), (?, ?, ?)', [userId, owner.id, ts, owner.id, userId, ts]);
    return { ok: true, name: owner.name, message: `You and ${owner.name} are now buddies.` };
}

export async function removeBuddy(userId, buddyId) {
    const [res] = await pool.query('DELETE FROM buddies WHERE (user_id = ? AND buddy_id = ?) OR (user_id = ? AND buddy_id = ?)', [userId, buddyId, buddyId, userId]);
    return res.affectedRows > 0;
}

/** What buddies see of each other: the streak, this week's total and whether today is within the limit. */
async function buddyCard(user) {
    const settings = await getSettings(user.id);
    const limit = Number(settings.daily_limit ?? 20);
    const start = startOfWeek();
    const logs = await logsBetween(user.id, subDays(start, 7), today());
    const sum = (from, to) => Object.entries(logs).reduce((s, [d, c]) => (d >= from && d <= to ? s + c : s), 0);
    const todayN = logs[today()] ?? 0;
    // Days with nothing logged count as within the limit, so a new account is capped at its own age.
    const created = parse(user.created_at);
    const age = created ? Math.floor((Date.now() - created.getTime()) / 86400000) + 1 : 365;
    return {
        id: user.id,
        name: user.name,
        streak: Math.min(await streakUnderLimitWithFreezes(user.id, limit), age),
        week: sum(start, today()),
        last_week_same_days: sum(subDays(start, 7), subDays(today(), 7)),
        today_within_limit: todayN <= limit,
    };
}

export async function buddiesPage(user) {
    if (!schema.buddies) return { available: false, buddies: [], me: null, code: null };
    const rows = await query('SELECT u.id, u.name, u.created_at FROM buddies b JOIN users u ON u.id = b.buddy_id WHERE b.user_id = ? AND u.is_disabled = 0 ORDER BY b.id', [user.id]);
    const buddies = [];
    for (const r of rows) buddies.push(await buddyCard(r));
    return { available: true, me: await buddyCard(user), buddies, code: await inviteCode(user.id), max: MAX_BUDDIES };
}

// ---- Export -----------------------------------------------------------------

const csvCell = (v) => {
    let s = v === null || v === undefined ? '' : String(v);
    // A cell that starts like a formula is opened as text by a spreadsheet.
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n');

/** Everything the person has logged, as one CSV file a spreadsheet can open. Times are UTC. */
export async function exportCsv(userId) {
    const settings = await getSettings(userId);
    const price = Number(settings.price_per_cigarette ?? 15);
    const limit = Number(settings.daily_limit ?? 20);

    const cols = schema.journal ? 'logged_at, trigger_type, gap_seconds, mood, note' : 'logged_at, trigger_type, gap_seconds, NULL AS mood, NULL AS note';
    const events = await query(`SELECT ${cols} FROM cigarette_events WHERE user_id = ? ORDER BY logged_at, id`, [userId]);
    const days = await query('SELECT `date`, `count` FROM cigarette_logs WHERE user_id = ? ORDER BY `date`', [userId]);
    const nicotine = schema.nicotine ? await query('SELECT logged_at, kind FROM nicotine_logs WHERE user_id = ? ORDER BY logged_at, id', [userId]) : [];

    const out = [
        ['Smokly X export'],
        ['Made on (UTC)', sqlDateTime()],
        ['Daily limit', limit],
        ['Price per cigarette', price],
        [],
        ['DAILY TOTALS'],
        ['Date', 'Cigarettes', 'Within limit', 'Spent'],
        ...days.map((d) => [String(d.date).slice(0, 10), Number(d.count), Number(d.count) <= limit ? 'yes' : 'no', moneyForCount(Number(d.count), price)]),
        [],
        ['EVERY CIGARETTE'],
        ['Logged at (UTC)', 'Trigger', 'Minutes since the one before', 'Mood', 'Note'],
        ...events.map((e) => [e.logged_at, TRIGGER_LABELS[e.trigger_type] ?? e.trigger_type, e.gap_seconds === null ? '' : round(Number(e.gap_seconds) / 60), e.mood ? (MOOD_LABELS[e.mood] ?? e.mood) : '', e.note ?? '']),
    ];
    if (nicotine.length) {
        const labels = Object.fromEntries(NICOTINE_KINDS.map((k) => [k.key, k.label]));
        out.push([], ['OTHER NICOTINE'], ['Logged at (UTC)', 'Product'], ...nicotine.map((n) => [n.logged_at, labels[n.kind] ?? n.kind]));
    }
    // The byte-order mark makes Excel read the file as UTF-8.
    return `\uFEFF${csv(out)}\r\n`;
}
