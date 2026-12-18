import { one, insert, update } from '../db.js';
import { today, startOfWeek, addDays, subDays, sqlDateTime, round, dayShort, monthShort } from '../time.js';
import { hourlyDistribution, triggerBreakdown, averageLast7Days } from './behavior.js';
import { todayCount, totalForRange, logsBetween } from './stats.js';
import { numberFormat } from './format.js';

export async function personalGoalLine(userId) {
    return (await one('SELECT body FROM personal_quit_goals WHERE user_id = ? LIMIT 1', [userId]))?.body ?? null;
}

export async function savePersonalGoal(userId, body) {
    const ts = sqlDateTime();
    const existing = await one('SELECT id FROM personal_quit_goals WHERE user_id = ? LIMIT 1', [userId]);
    if (existing) await update('personal_quit_goals', { body, updated_at: ts }, 'id = ?', [existing.id]);
    else await insert('personal_quit_goals', { user_id: userId, body, created_at: ts, updated_at: ts });
}

const SUGGESTIONS = {
    night: 'You smoke more at night. Try reducing after dinner and use a 10-minute delay.',
    stress: 'Stress shows up in your logs. Name the feeling, breathe, then delay before lighting up.',
    social: 'Social settings nudge you. Plan a non-smoke cue or step outside without a cigarette.',
    habit: 'Routine triggers dominate — small delays after meals and breaks stack into control.',
};

/** What kind of smoker the last 30 days of logs describe. */
export async function habitDna(userId) {
    const hourly = await hourlyDistribution(userId, 30);
    const triggers = await triggerBreakdown(userId, 30);
    const peakH = hourly.peak_hour;
    // Highest share wins; on a tie the earlier trigger in the list keeps its place.
    const top = [...triggers.items].sort((a, b) => b.pct - a.pct)[0];

    const nightHeavy = peakH !== null && (peakH >= 22 || peakH <= 5);
    let type = 'habit';
    let label = 'Habit Smoker';
    if (nightHeavy) {
        type = 'night';
        label = 'Night Smoker';
    } else if (top && top.key === 'stress' && top.pct >= 30) {
        type = 'stress';
        label = 'Stress Smoker';
    } else if (top && top.key === 'social' && top.pct >= 28) {
        type = 'social';
        label = 'Social Smoker';
    }
    return { habit_type: type, habit_label: label, suggestion: SUGGESTIONS[type], peak_label: hourly.peak_label ?? '' };
}

export async function futureProjection(userId, settings) {
    const avg7 = await averageLast7Days(userId);
    const todayN = await todayCount(userId);
    const perDay = avg7 > 0 ? avg7 : Math.max(1, todayN);
    const monthly = Math.round(perDay * 30);
    const lifeMin = monthly * 11;
    const money = round(monthly * Number(settings.price_per_cigarette ?? 15), 2);
    return {
        monthly_cigs: monthly,
        life_minutes_lost: lifeMin,
        money_month: money,
        line: `If you continue like this: about ${monthly} cigarettes/month, ~${lifeMin} min life impact, ₹${numberFormat(money, 0)} spent.`,
    };
}

async function bestDayInRange(userId, start, end) {
    const logs = await logsBetween(userId, start, end);
    let bestDate = null;
    let bestCount = Number.MAX_SAFE_INTEGER;
    for (const date of Object.keys(logs).sort()) {
        if (logs[date] < bestCount) {
            bestCount = logs[date];
            bestDate = date;
        }
    }
    if (bestDate === null) return { date: '', label: 'No logs yet', count: 0 };
    return { date: bestDate, label: `${dayShort(bestDate)} ${Number(bestDate.slice(8))} ${monthShort(bestDate)}`, count: bestCount };
}

async function buildWeeklyReviewData(userId, weekStart) {
    const end = addDays(weekStart, 6);
    const thisWeek = await totalForRange(userId, weekStart, end);
    const lastWeek = await totalForRange(userId, subDays(weekStart, 7), subDays(end, 7));
    const delta = thisWeek - lastWeek;
    const arrow = delta < 0 ? '↓' : delta > 0 ? '↑' : '→';
    const improvePct = lastWeek > 0 ? round((1 - thisWeek / Math.max(1, lastWeek)) * 100, 1) : 0;
    const bestDay = await bestDayInRange(userId, weekStart, end);
    const changeWord = delta === 0 ? 'same as last week' : delta < 0 ? 'down from last week' : 'up from last week';
    return {
        week_cigarettes: thisWeek,
        prev_week_cigarettes: lastWeek,
        trend_arrow: arrow,
        improvement_pct: improvePct,
        best_day: bestDay,
        summary_line: `Weekly review: ${thisWeek} cigarettes ${changeWord} (${arrow}). Roughly ${Math.abs(improvePct)}% toward smoking less vs last week. Best day: ${bestDay.label ?? '—'}.`,
    };
}

/** The week's review is worked out once and kept, so it reads the same all week. */
export async function weeklyReview(userId) {
    const weekStart = startOfWeek(today());
    const snap = await one('SELECT summary_json FROM habit_review_snapshots WHERE user_id = ? AND week_start = ? LIMIT 1', [userId, weekStart]);
    if (snap) {
        try {
            const data = JSON.parse(snap.summary_json);
            if (data && typeof data === 'object') return data;
        } catch {
            /* fall through and rebuild */
        }
        return buildWeeklyReviewData(userId, weekStart);
    }
    const data = await buildWeeklyReviewData(userId, weekStart);
    const ts = sqlDateTime();
    await insert('habit_review_snapshots', { user_id: userId, week_start: weekStart, summary_json: JSON.stringify(data), created_at: ts, updated_at: ts });
    return data;
}
