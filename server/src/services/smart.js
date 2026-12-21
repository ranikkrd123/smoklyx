// Smart reminders: what a person's own log says about when they smoke, used to warn them
// shortly before their hardest hours and to suggest reminder times that fit their day.
import { query } from '../db.js';
import { sqlDateTime, parse } from '../time.js';
import { localParts } from './tz.js';

const DAYS = 28;
// Below this there is no pattern to speak of, only noise.
const MIN_EVENTS = 20;
const MIN_DAYS = 7;
const MAX_RISK_HOURS = 3;

const median = (list) => {
    const sorted = [...list].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const clock = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
// Reminders are set to the quarter hour; nobody needs one at 08:13.
const quarter = (minutes) => Math.round(minutes / 15) * 15;

export const hourLabel = (hour) => `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`;

/**
 * Work out the pattern from a list of moments (Date objects) in one time zone.
 * Kept free of the database so it can be tested with made-up days.
 */
export function profileFrom(moments, tz) {
    const hours = Array(24).fill(0);
    const byDay = new Map();
    for (const moment of moments) {
        const local = localParts(moment, tz);
        hours[Math.floor(local.minutes / 60)] += 1;
        const day = byDay.get(local.date) ?? { first: local.minutes, last: local.minutes };
        day.first = Math.min(day.first, local.minutes);
        day.last = Math.max(day.last, local.minutes);
        byDay.set(local.date, day);
    }
    const total = moments.length;
    const days = byDay.size;
    if (total < MIN_EVENTS || days < MIN_DAYS) return { enough: false, total, days, needed_days: MIN_DAYS, risk_hours: [], suggested: null };

    // A risk hour stands clearly above this person's ordinary smoking hour, and has enough
    // cigarettes behind it to be a habit. Someone who smokes evenly through the day has none.
    const active = hours.filter((count) => count > 0).length;
    const floor = Math.max(4, (total / active) * 1.3);
    const ranked = hours.map((count, hour) => ({ hour, count })).filter((h) => h.count >= floor).sort((a, b) => b.count - a.count || a.hour - b.hour);
    // Neighbouring hours are one stretch of the day; one warning covers it.
    const risk = [];
    for (const h of ranked) {
        if (risk.length >= MAX_RISK_HOURS) break;
        if (risk.some((r) => Math.min(Math.abs(r.hour - h.hour), 24 - Math.abs(r.hour - h.hour)) < 2)) continue;
        risk.push(h);
    }
    risk.sort((a, b) => a.hour - b.hour);

    const first = median([...byDay.values()].map((d) => d.first));
    const last = median([...byDay.values()].map((d) => d.last));
    return {
        enough: true,
        total,
        days,
        risk_hours: risk.map((h) => ({ hour: h.hour, label: hourLabel(h.hour), count: h.count, share: Math.round((h.count / total) * 100) })),
        first_time: clock(first),
        last_time: clock(last),
        suggested: {
            // Just before the first one of the day, and once the day's smoking is usually over.
            morning_time: clock(clamp(quarter(first - 30), 5 * 60, 11 * 60)),
            evening_time: clock(clamp(quarter(last + 45), 19 * 60, 23 * 60 + 30)),
        },
    };
}

// The pattern moves slowly; working it out a few times a day is plenty.
const cache = new Map();
const CACHE_MS = 6 * 60 * 60 * 1000;

export async function riskProfile(userId, tz, { fresh = false, now = new Date() } = {}) {
    const key = `${userId}|${tz}`;
    const hit = cache.get(key);
    if (!fresh && hit && now.getTime() - hit.at < CACHE_MS) return hit.profile;
    const rows = await query('SELECT logged_at FROM cigarette_events WHERE user_id = ? AND logged_at >= ? ORDER BY logged_at', [userId, sqlDateTime(new Date(now.getTime() - DAYS * 86400000))]);
    const profile = profileFrom(rows.map((r) => parse(r.logged_at)), tz);
    cache.set(key, { at: now.getTime(), profile });
    if (cache.size > 5000) cache.delete(cache.keys().next().value);
    return profile;
}
