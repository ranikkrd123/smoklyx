import { query, value } from '../db.js';
import { today, addDays, subDays, startOfWeek, endOfWeek, dateRange, dayShort, round } from '../time.js';

export const MINUTES_PER_CIGARETTE = 11;

/** { 'YYYY-MM-DD': count } for a user between two days (inclusive). */
export async function logsBetween(userId, from, to) {
    const rows = await query(
        'SELECT `date`, `count` FROM cigarette_logs WHERE user_id = ? AND `date` BETWEEN ? AND ?',
        [userId, from, to],
    );
    const out = {};
    for (const r of rows) out[String(r.date).slice(0, 10)] = Number(r.count);
    return out;
}

export async function logForDate(userId, date) {
    const rows = await query('SELECT * FROM cigarette_logs WHERE user_id = ? AND `date` = ? LIMIT 1', [userId, date]);
    return rows[0] ?? null;
}

export async function countForDate(userId, date) {
    return Number((await logForDate(userId, date))?.count ?? 0);
}

export const todayCount = (userId) => countForDate(userId, today());

export async function lastSevenDaysSeries(userId) {
    const start = subDays(today(), 6);
    const logs = await logsBetween(userId, start, today());
    return dateRange(start, today()).map((date) => ({ date, count: logs[date] ?? 0 }));
}

export async function weeklyComparison(userId) {
    const start = startOfWeek();
    const end = endOfWeek();
    const logs = await logsBetween(userId, start, end);
    const days = dateRange(start, end);
    return { labels: days.map(dayShort), data: days.map((d) => logs[d] ?? 0) };
}

export async function totalForRange(userId, from, to) {
    return Number(
        (await value('SELECT COALESCE(SUM(`count`), 0) FROM cigarette_logs WHERE user_id = ? AND `date` BETWEEN ? AND ?', [userId, from, to])) ?? 0,
    );
}

export function lifeLostBreakdown(cigarettes) {
    const minutes = cigarettes * MINUTES_PER_CIGARETTE;
    const hours = minutes / 60;
    const days = hours / 24;
    return { minutes, hours: round(hours, 2), days: round(days, 4) };
}

/** Counts for the last 365 days, read once instead of day by day. */
async function yearOfCounts(userId) {
    return logsBetween(userId, subDays(today(), 364), today());
}

export async function consecutiveOverLimitDays(userId, dailyLimit) {
    if (dailyLimit < 1) return 0;
    const logs = await yearOfCounts(userId);
    let streak = 0;
    for (let i = 0; i < 365; i++) {
        if ((logs[subDays(today(), i)] ?? 0) > dailyLimit) streak++;
        else break;
    }
    return streak;
}

/**
 * Days in a row at or under the limit, counting back from today.
 * A day with nothing logged counts as under the limit, as it always has.
 */
export async function streakUnderLimit(userId, dailyLimit) {
    const logs = await yearOfCounts(userId);
    let streak = 0;
    for (let i = 0; i < 365; i++) {
        if ((logs[subDays(today(), i)] ?? 0) <= dailyLimit) streak++;
        else break;
    }
    return streak;
}

export async function streakUnderLimitWithFreezes(userId, dailyLimit) {
    const frozen = new Set(
        (await query('SELECT frozen_date FROM streak_freeze_days WHERE user_id = ?', [userId])).map((r) => String(r.frozen_date).slice(0, 10)),
    );
    const logs = await yearOfCounts(userId);
    let streak = 0;
    for (let i = 0; i < 365; i++) {
        const key = subDays(today(), i);
        if (frozen.has(key)) {
            streak++;
            continue;
        }
        if ((logs[key] ?? 0) <= dailyLimit) streak++;
        else break;
    }
    return streak;
}

export const moneyForCount = (count, pricePer) => round(count * pricePer, 2);

export { addDays };
