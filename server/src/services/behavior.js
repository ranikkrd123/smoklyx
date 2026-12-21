import { query, value } from '../db.js';
import { today, subDays, startOfMonth, endOfMonth, daysInMonth, dateRange, parse, round } from '../time.js';
import { logsBetween, lastSevenDaysSeries, totalForRange } from './stats.js';
import { getPrefs } from './notify.js';
import { localParts } from './tz.js';
import { schema } from '../migrate.js';

/** The person's time zone if we know it, so "8 PM" means their evening. The app's days stay on UTC. */
export async function timeZoneOf(userId) {
    if (!schema.notifications) return 'UTC';
    try {
        return (await getPrefs(userId))?.timezone || 'UTC';
    } catch {
        return 'UTC';
    }
}

const TRIGGER_LABELS = { stress: 'Stress', boredom: 'Boredom', after_food: 'After food', social: 'Social', habit: 'Habit' };
export const TRIGGER_KEYS = Object.keys(TRIGGER_LABELS);

const sinceDays = (days) => `${subDays(today(), days)} 00:00:00`;

/** 0 -> '12 AM', 13 -> '1 PM' */
function formatHourLabel(hour) {
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${h12} ${hour < 12 ? 'AM' : 'PM'}`;
}

export async function hourlyDistribution(userId, days = 30) {
    const rows = await query('SELECT logged_at FROM cigarette_events WHERE user_id = ? AND logged_at >= ?', [userId, sinceDays(days)]);
    const tz = await timeZoneOf(userId);
    const hours = new Array(24).fill(0);
    for (const row of rows) hours[Math.floor(localParts(parse(row.logged_at), tz).minutes / 60)]++;

    let peakHour = null;
    let max = 0;
    hours.forEach((c, h) => {
        if (c > max) {
            max = c;
            peakHour = h;
        }
    });
    return {
        hours,
        peak_hour: peakHour,
        peak_label: max === 0 ? 'Not enough timed data yet' : `Most cigarettes around ${formatHourLabel(peakHour)}`,
    };
}

export async function triggerBreakdown(userId, days = 30) {
    const rows = await query(
        'SELECT trigger_type, COUNT(*) AS c FROM cigarette_events WHERE user_id = ? AND logged_at >= ? GROUP BY trigger_type',
        [userId, sinceDays(days)],
    );
    const counts = {};
    for (const r of rows) counts[r.trigger_type] = Number(r.c);
    const total = Math.max(1, Object.values(counts).reduce((a, b) => a + b, 0));

    const items = TRIGGER_KEYS.map((key) => {
        const n = counts[key] ?? 0;
        return { key, label: TRIGGER_LABELS[key], pct: round((n / total) * 100, 1), count: n };
    });

    let topKey = null;
    for (const [k, c] of Object.entries(counts)) {
        if (topKey === null || c > counts[topKey]) topKey = k;
    }
    return {
        items,
        top_label: topKey ? `Most common trigger: ${TRIGGER_LABELS[topKey] ?? topKey}` : 'Log smokes with triggers to see patterns',
    };
}

/** One entry per day of the month, coloured by how the day went against the limit. */
export async function calendarMonth(userId, monthDate, dailyLimit) {
    const start = startOfMonth(monthDate);
    const end = endOfMonth(monthDate);
    const logs = await logsBetween(userId, start, end);
    return dateRange(start, end).map((key) => {
        const count = logs[key] ?? 0;
        let status = 'green';
        if (dailyLimit > 0) {
            if (count > dailyLimit) status = 'red';
            else if (count >= Math.ceil(dailyLimit * 0.7)) status = 'yellow';
        }
        return { date: key, day: Number(key.slice(8)), count, status, is_today: key === today() };
    });
}

export async function minutesSinceLastSmoke(userId) {
    const last = await value('SELECT MAX(logged_at) FROM cigarette_events WHERE user_id = ?', [userId]);
    if (!last) return null;
    return Math.trunc((Date.now() - parse(last).getTime()) / 60000);
}

// What is commonly reported after the last cigarette. Rough guides, not promises: bodies differ.
const MILESTONES = [
    { min: 20, when: '20 minutes', label: 'Heart rate and blood pressure begin to settle' },
    { min: 8 * 60, when: '8 hours', label: 'Carbon monoxide in the blood has roughly halved' },
    { min: 12 * 60, when: '12 hours', label: 'Carbon monoxide is back to a normal level' },
    { min: 24 * 60, when: '24 hours', label: 'The risk of a heart attack starts to fall' },
    { min: 48 * 60, when: '2 days', label: 'Taste and smell begin to sharpen' },
    { min: 72 * 60, when: '3 days', label: 'Breathing feels easier as the airways relax' },
    { min: 14 * 24 * 60, when: '2 weeks', label: 'Circulation and lung function improve' },
    { min: 30 * 24 * 60, when: '1 month', label: 'Coughing and shortness of breath ease' },
    { min: 365 * 24 * 60, when: '1 year', label: 'The added risk of heart disease is about half a smoker\u2019s' },
];

/** The whole timeline, for a screen that counts towards each step from the last cigarette. */
export const recoverySteps = () => MILESTONES.map((m) => ({ minutes: m.min, when: m.when, label: m.label }));

export function recoveryProgress(minutesSince) {
    if (minutesSince === null) {
        return {
            milestone: 'Start your recovery — every minute counts 💚',
            next_label: MILESTONES[0].label,
            progress_pct: 0,
            body_line: 'Your body is recovering 💚',
        };
    }
    let achieved = null;
    let next = null;
    for (const m of MILESTONES) {
        if (minutesSince >= m.min) achieved = m;
        else {
            next = m;
            break;
        }
    }
    let progressPct = 100;
    if (next) {
        const prevMin = achieved?.min ?? 0;
        const span = Math.max(1, next.min - prevMin);
        progressPct = Math.min(100, ((minutesSince - prevMin) / span) * 100);
    }
    return {
        milestone: achieved ? `Reached: ${achieved.label}` : 'Early recovery phase 💚',
        next_label: next?.label ?? null,
        progress_pct: round(progressPct, 1),
        body_line: 'Your body is recovering 💚',
    };
}

export async function averageLast7Days(userId) {
    const series = await lastSevenDaysSeries(userId);
    return series.reduce((a, r) => a + r.count, 0) / series.length;
}

export async function averagePrev7Days(userId) {
    return round((await totalForRange(userId, subDays(today(), 13), subDays(today(), 7))) / 7, 2);
}

export async function predictions(userId) {
    const monthTotal = await totalForRange(userId, startOfMonth(), endOfMonth());
    const dayOfMonth = Math.max(1, Number(today().slice(8)));
    const projection = Math.round((monthTotal / dayOfMonth) * daysInMonth());

    const avg7 = await averageLast7Days(userId);
    const prevAvg = (await totalForRange(userId, subDays(today(), 13), subDays(today(), 7))) / 7;

    let reduceHint = 'Track more days to see reduction tips';
    if (avg7 > 0 && prevAvg > 0) {
        if (avg7 < prevAvg * 0.95) {
            reduceHint = '👏 You are smoking less than the week before — keep the trend.';
        } else {
            const target = Math.max(0, Math.round(avg7 * 0.85));
            reduceHint = `At this pace you could aim near ${target} / day in two weeks with small steps.`;
        }
    }
    return {
        month_projection: projection,
        reduce_hint: reduceHint,
        month_projection_line: `At this rate, you may reach about ${projection} cigarettes this month.`,
    };
}

export function activeReductionPayload(plan, todayCount) {
    if (!Number(plan.is_active)) return { active: false, completed: false };

    const startDay = parse(String(plan.started_on).slice(0, 10));
    const todayDay = parse(today());
    const dayNum = Math.max(1, Math.trunc((todayDay.getTime() - startDay.getTime()) / 86400000) + 1);
    const targetDays = Number(plan.target_days);

    if (dayNum > targetDays) {
        return { active: false, completed: true, message: 'Plan finished — set a new goal if you like.' };
    }
    const baseline = Math.max(1, Number(plan.baseline_count));
    const target = Math.max(0, round((baseline * (targetDays - dayNum + 1)) / targetDays));
    return {
        active: true,
        day: dayNum,
        target_days: targetDays,
        today_target: target,
        today_actual: todayCount,
        on_track: todayCount <= target,
        compare_line: `Target today: ${target} — you logged ${todayCount}`,
    };
}

export const yearlySavingsIfQuit = (pricePerCig, cigsPerDay) => round(pricePerCig * cigsPerDay * 365, 2);

const GOAL_ICONS = { headphones: '🎧', phone: '📱', bike: '🏍️', trip: '✈️' };
const GOAL_LABELS = { headphones: 'Headphones', phone: 'Phone', bike: 'Bike', trip: 'Trip' };

export function savingsGoalProgress(savedAmount, key, goalAmount) {
    if (!key || !goalAmount || goalAmount <= 0) {
        return { active: false, label: null, icon: null, progress_pct: 0 };
    }
    return {
        active: true,
        label: GOAL_LABELS[key] ?? key,
        icon: GOAL_ICONS[key] ?? '⭐',
        progress_pct: Math.min(100, round((savedAmount / goalAmount) * 100, 1)),
        amount: Number(goalAmount),
        saved: savedAmount,
    };
}
