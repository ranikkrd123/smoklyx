import { query, one, value, insert, update } from '../db.js';
import { today, subDays, dateRange, sqlDateTime, round } from '../time.js';
import { todayCount, countForDate, logsBetween, streakUnderLimit, streakUnderLimitWithFreezes } from './stats.js';
import { averageLast7Days, averagePrev7Days } from './behavior.js';
import { saveSettings } from './settings.js';

export const KEY_WEEK_CONTROL = 'week_control';
export const KEY_MONTH_QUIT = 'month_quit';

const CHALLENGE_DEFS = {
    [KEY_WEEK_CONTROL]: { label: '7-day control challenge', target_days: 7, description: 'Stay at or under your limit for 7 days in a row.' },
    [KEY_MONTH_QUIT]: { label: '30-day quit challenge', target_days: 30, description: 'Zero cigarettes for 30 days — you can do this.' },
};

/** Today's control score: yesterday's score carried forward, nudged by how today is going. */
export async function syncTodayScore(userId, settings) {
    const limit = Number(settings.daily_limit ?? 20);
    const todayN = await todayCount(userId);
    const avgGapToday = Number(
        (await value('SELECT AVG(gap_seconds) FROM cigarette_events WHERE user_id = ? AND DATE(logged_at) = ? AND gap_seconds IS NOT NULL', [userId, today()])) ?? 0,
    );
    const eventsToday = Number((await value('SELECT COUNT(*) FROM cigarette_events WHERE user_id = ? AND DATE(logged_at) = ?', [userId, today()])) ?? 0);

    const underPts = limit > 0 && todayN <= limit ? 10 : 0;
    const overPts = limit > 0 && todayN > limit ? -5 : 0;
    const gapPts = eventsToday >= 2 && avgGapToday >= 30 * 60 ? 5 : 0;

    const yesterdayScore = await value('SELECT score FROM habit_daily_scores WHERE user_id = ? AND score_date = ? LIMIT 1', [userId, subDays(today(), 1)]);
    const base = yesterdayScore !== null && yesterdayScore !== undefined ? Number(yesterdayScore) : 72;
    const score = Math.max(0, Math.min(100, base + underPts + overPts + gapPts));
    const breakdown = { under_limit_pts: underPts, over_limit_pts: overPts, good_gap_pts: gapPts, carried: base };

    const ts = sqlDateTime();
    const existing = await one('SELECT id FROM habit_daily_scores WHERE user_id = ? AND score_date = ? LIMIT 1', [userId, today()]);
    if (existing) {
        await update('habit_daily_scores', { score, breakdown: JSON.stringify(breakdown), updated_at: ts }, 'id = ?', [existing.id]);
    } else {
        await insert('habit_daily_scores', { user_id: userId, score_date: today(), score, breakdown: JSON.stringify(breakdown), created_at: ts, updated_at: ts });
    }

    let barClass = 'safe';
    if (score < 45) barClass = 'danger';
    else if (score < 70) barClass = 'warning';
    return { score, bar_class: barClass, breakdown };
}

export async function scoreHistory(userId, days) {
    const start = subDays(today(), days - 1);
    const rows = await query('SELECT score_date, score FROM habit_daily_scores WHERE user_id = ? AND score_date BETWEEN ? AND ? ORDER BY score_date', [userId, start, today()]);
    const byDate = {};
    for (const r of rows) byDate[String(r.score_date).slice(0, 10)] = Number(r.score);
    return dateRange(start, today()).map((date) => ({ date, score: byDate[date] ?? 0 }));
}

export async function relapseWarning(userId, todayN) {
    const counts = [];
    for (let i = 1; i <= 3; i++) counts.push(await countForDate(userId, subDays(today(), i)));
    const avg = counts.reduce((a, b) => a + b, 0) / Math.max(1, counts.length);
    if (avg < 0.5) return { show: false, message: null };
    if (todayN > avg && todayN > avg * 1.1 && todayN > avg + 0.5) {
        return { show: true, message: "⚠️ You're slipping back — today is above your recent average. Pause and reset." };
    }
    return { show: false, message: null };
}

export async function healthRiskMeter(userId, todayN, limit) {
    const avg7 = await averageLast7Days(userId);
    const prev7 = await averagePrev7Days(userId);
    const ratio = limit > 0 ? todayN / limit : 0;
    const trendUp = prev7 > 0 && avg7 > prev7 * 1.08;
    const pct = Math.min(100, ratio * 55 + (trendUp ? 25 : 0) + Math.min(30, avg7 * 3));
    let level = 'low';
    let label = 'Low';
    if (pct >= 72 || (limit > 0 && todayN > limit)) {
        level = 'high';
        label = 'High';
    } else if (pct >= 42) {
        level = 'medium';
        label = 'Medium';
    }
    return { level, label, pct: round(pct, 1) };
}

export async function suggestedMicroGoal(userId, settings) {
    const yesterday = await countForDate(userId, subDays(today(), 1));
    if (yesterday > 0) {
        return { text: `Smoke 1 less than yesterday (${yesterday} → aim ${Math.max(0, yesterday - 1)})`, kind: 'reduce_one' };
    }
    const tg = Number(settings.target_gap_minutes ?? 0);
    if (tg > 0) return { text: `Wait ${tg + 30} min more between cigarettes today`, kind: 'gap_wait' };
    return { text: 'Log honestly and take one mindful pause before the next urge', kind: 'mindful' };
}

/** Days in a row, from the start day, that pass the test. Stops at the first miss. */
async function runFrom(userId, startedOn, passes) {
    const start = String(startedOn).slice(0, 10);
    if (start > today()) return 0;
    const logs = await logsBetween(userId, start, today());
    let days = 0;
    for (const d of dateRange(start, today())) {
        if (passes(logs[d] ?? 0)) days++;
        else break;
    }
    return days;
}

export async function challengesPayload(userId, limit) {
    const active = await query("SELECT * FROM habit_challenges WHERE user_id = ? AND status = 'active'", [userId]);
    const out = [];
    for (const [key, meta] of Object.entries(CHALLENGE_DEFS)) {
        const row = active.find((r) => r.challenge_key === key);
        let progress = 0;
        if (row) {
            progress =
                key === KEY_MONTH_QUIT
                    ? await runFrom(userId, row.started_on, (c) => c === 0)
                    : limit <= 0
                      ? 0
                      : await runFrom(userId, row.started_on, (c) => c <= limit);
        }
        const target = meta.target_days;
        out.push({
            key,
            label: meta.label,
            description: meta.description,
            started: !!row,
            progress,
            target,
            pct: target > 0 ? round(Math.min(100, (progress / target) * 100), 1) : 0,
        });
    }
    return out;
}

export function rewardTierHints(pricePerCig, todayN) {
    const savedToday = round(todayN * pricePerCig, 2);
    return [
        { icon: '🎧', label: 'Headphones', price: 2500 },
        { icon: '📱', label: 'Phone', price: 15000 },
        { icon: '✈️', label: 'Trip', price: 50000 },
    ].map((t) => ({ ...t, progress_pct: round(Math.min(100, (savedToday / t.price) * 100), 1) }));
}

const frozenToday = async (userId) => !!(await value('SELECT 1 FROM streak_freeze_days WHERE user_id = ? AND frozen_date = ? LIMIT 1', [userId, today()]));

export async function habitDashboardPayload(userId, settings) {
    const limit = Number(settings.daily_limit ?? 20);
    const todayN = await todayCount(userId);
    const streakRaw = await streakUnderLimit(userId, limit);
    const streakFrozen = await streakUnderLimitWithFreezes(userId, limit);
    const scoreData = await syncTodayScore(userId, settings);
    const history = await scoreHistory(userId, 7);
    const relapse = await relapseWarning(userId, todayN);
    const risk = await healthRiskMeter(userId, todayN, limit);
    const microGoal = await suggestedMicroGoal(userId, settings);
    const challenges = await challengesPayload(userId, limit);
    const goals = await query("SELECT id, goal, status FROM habit_goals WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 3", [userId]);
    const reflectionToday = !!(await value('SELECT 1 FROM reflections WHERE user_id = ? AND reflection_date = ? LIMIT 1', [userId, today()]));
    const balance = Number(settings.streak_freezes_balance ?? 0);
    const freezeEligible = limit > 0 && todayN > limit && balance > 0 && !(await frozenToday(userId));

    return {
        control_score: scoreData.score,
        control_score_max: 100,
        control_score_bar_class: scoreData.bar_class,
        control_score_breakdown: scoreData.breakdown,
        score_history: history,
        relapse_warning: relapse.show ? relapse.message : null,
        health_risk: risk,
        micro_goal: microGoal,
        streak_display: streakFrozen,
        streak_raw: streakRaw,
        streak_freezes_balance: balance,
        streak_freeze_eligible: freezeEligible,
        reflection_submitted_today: reflectionToday,
        goals_active: goals.map((g) => ({ id: g.id, goal: g.goal, status: g.status })),
        challenges,
        reward_tiers: rewardTierHints(Number(settings.price_per_cigarette ?? 15), todayN),
    };
}

export async function storeReflection(userId, feeling, note) {
    const count = await todayCount(userId);
    const ts = sqlDateTime();
    const existing = await one('SELECT id FROM reflections WHERE user_id = ? AND reflection_date = ? LIMIT 1', [userId, today()]);
    if (existing) {
        await update('reflections', { feeling, note, cigarettes_count: count, updated_at: ts }, 'id = ?', [existing.id]);
    } else {
        await insert('reflections', { user_id: userId, reflection_date: today(), feeling, note, cigarettes_count: count, created_at: ts, updated_at: ts });
    }
    if (feeling) {
        await insert('moods', { user_id: userId, type: `reflection:${feeling}`, for_date: today(), created_at: ts, updated_at: ts });
    }
}

export async function useStreakFreeze(userId, settings, limit) {
    const todayN = await todayCount(userId);
    if (limit <= 0 || todayN <= limit) return { ok: false, message: 'Streak freeze is only needed after going over your limit.' };
    if (Number(settings.streak_freezes_balance ?? 0) < 1) return { ok: false, message: 'No streak freezes left.' };
    if (await frozenToday(userId)) return { ok: false, message: 'You already used a freeze today.' };
    const ts = sqlDateTime();
    await insert('streak_freeze_days', { user_id: userId, frozen_date: today(), created_at: ts, updated_at: ts });
    await saveSettings(userId, { streak_freezes_balance: Number(settings.streak_freezes_balance) - 1 });
    return { ok: true, message: 'Freeze applied — your streak is protected for today ❄️' };
}

export async function engageFocus(userId, minutes) {
    const until = new Date(Date.now() + Math.max(5, Math.min(180, minutes)) * 60000);
    await saveSettings(userId, { focus_locked_until: sqlDateTime(until) });
}

export async function startChallenge(userId, key) {
    if (![KEY_WEEK_CONTROL, KEY_MONTH_QUIT].includes(key)) return { ok: false, message: 'Unknown challenge.' };
    const exists = await value("SELECT 1 FROM habit_challenges WHERE user_id = ? AND challenge_key = ? AND status = 'active' LIMIT 1", [userId, key]);
    if (exists) return { ok: false, message: 'Challenge already active.' };
    const ts = sqlDateTime();
    await insert('habit_challenges', { user_id: userId, challenge_key: key, started_on: today(), status: 'active', created_at: ts, updated_at: ts });
    return { ok: true, message: 'Challenge started!' };
}

export async function adoptMicroGoal(userId, text) {
    const ts = sqlDateTime();
    return insert('habit_goals', { user_id: userId, goal: text, status: 'active', target_date: today(), created_at: ts, updated_at: ts });
}

export async function completeGoal(userId, goalId) {
    const g = await one('SELECT id FROM habit_goals WHERE user_id = ? AND id = ? LIMIT 1', [userId, goalId]);
    if (!g) return false;
    await update('habit_goals', { status: 'completed', updated_at: sqlDateTime() }, 'id = ?', [g.id]);
    return true;
}

export function coachReply(message) {
    const m = String(message).toLowerCase();
    if (m.includes('quit') || m.includes('stop')) {
        return { reply: 'Every urge is temporary. Try craving mode, breathe for 60 seconds, and delay by 10 minutes — you are rewiring your habit.' };
    }
    if (m.includes('stress')) {
        return { reply: 'Stress triggers are common. Name the feeling, take four slow breaths, and move your body for 2 minutes before deciding.' };
    }
    if (m.includes('fail') || m.includes('slip')) {
        return { reply: 'A slip is data, not defeat. Log it honestly, use a streak freeze if you need protection, and make the next gap a little longer.' };
    }
    return { reply: 'You are building awareness — that is the real win. Use the control score, micro goals, and reflection to stay on track.' };
}
