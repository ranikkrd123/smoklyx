import { insert, value } from '../db.js';
import { today, sqlDateTime, round, intdiv } from '../time.js';

export const REASON_DAILY_UNDER = 'daily_under_limit';
export const REASON_GOOD_GAP = 'good_gap';
export const REASON_DELAY_SUCCESS = 'delay_success';
export const REASON_DELAY_STREAK_BONUS = 'delay_streak_3';
export const REASON_CHALLENGE = 'challenge_complete';

const XP_PER_LEVEL = 450;

export async function totalXp(userId) {
    return Number((await value('SELECT COALESCE(SUM(amount), 0) FROM xp_logs WHERE user_id = ?', [userId])) ?? 0);
}

function levelTitle(level) {
    if (level >= 50) return 'Master';
    if (level >= 25) return 'Strong Mind';
    if (level >= 10) return 'Controlled';
    return 'Beginner';
}

export async function levelPayload(userId) {
    const total = await totalXp(userId);
    const level = Math.min(50, intdiv(total, XP_PER_LEVEL) + 1);
    const xpInto = total % XP_PER_LEVEL;
    return {
        level,
        title: levelTitle(level),
        total_xp: total,
        xp_into_level: xpInto,
        xp_for_next: XP_PER_LEVEL,
        progress_pct: round((xpInto / XP_PER_LEVEL) * 100, 1),
    };
}

export async function addXp(userId, amount, reason, meta = null) {
    if (amount <= 0) return;
    const ts = sqlDateTime();
    await insert('xp_logs', {
        user_id: userId,
        amount,
        reason,
        meta: meta === null ? null : JSON.stringify(meta),
        created_at: ts,
        updated_at: ts,
    });
}

async function awardedToday(userId, reason) {
    return !!(await value('SELECT 1 FROM xp_logs WHERE user_id = ? AND reason = ? AND DATE(created_at) = ? LIMIT 1', [userId, reason, today()]));
}

export async function syncDailyUnderLimit(userId, todayCount, limit) {
    if (limit <= 0 || todayCount > limit) return;
    if (await awardedToday(userId, REASON_DAILY_UNDER)) return;
    await addXp(userId, 20, REASON_DAILY_UNDER, { date: today() });
}

export async function maybeAwardGoodGap(userId, gapSeconds) {
    if (gapSeconds === null || gapSeconds === undefined || gapSeconds < 30 * 60) return;
    if (await awardedToday(userId, REASON_GOOD_GAP)) return;
    await addXp(userId, 10, REASON_GOOD_GAP, { date: today() });
}

export const awardChallengeComplete = (userId, goalId) => addXp(userId, 30, REASON_CHALLENGE, { habit_goal_id: goalId });
