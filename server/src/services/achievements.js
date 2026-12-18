import { query, value, insert } from '../db.js';
import { today, subDays, sqlDateTime, parse } from '../time.js';
import { countForDate } from './stats.js';

export async function grant(userId, badgeName) {
    const exists = await value('SELECT 1 FROM achievements WHERE user_id = ? AND badge_name = ? LIMIT 1', [userId, badgeName]);
    if (exists) return;
    const ts = sqlDateTime();
    await insert('achievements', { user_id: userId, badge_name: badgeName, created_at: ts, updated_at: ts });
}

export async function syncAfterSmoke(userId, streakUnderLimit) {
    if (streakUnderLimit >= 1) await grant(userId, 'one_day_under');
    if (streakUnderLimit >= 7) await grant(userId, 'seven_streak');
    if (streakUnderLimit >= 30) await grant(userId, 'thirty_streak');
}

/** A smoke-free yesterday only counts for someone who had already been logging before it. */
export async function syncOnDashboard(user) {
    const yesterday = subDays(today(), 1);
    const yCount = await countForDate(user.id, yesterday);
    const created = parse(user.created_at);
    const endOfYesterday = parse(`${yesterday} 23:59:59`);
    if (yCount === 0 && created && created.getTime() < endOfYesterday.getTime()) {
        const ever = Number((await value('SELECT COALESCE(SUM(`count`), 0) FROM cigarette_logs WHERE user_id = ? AND `date` < ?', [user.id, yesterday])) ?? 0);
        if (ever > 0) await grant(user.id, 'smoke_free_day');
    }
}

const BADGE_META = {
    one_day_under: { label: '1 day under limit', lucide: 'target' },
    seven_streak: { label: '7 day streak', lucide: 'calendar-check' },
    thirty_streak: { label: '30 day streak', lucide: 'brain' },
    smoke_free_day: { label: 'Smoke-free day', lucide: 'flame' },
    delay_streak_7: { label: '7 delay streak', lucide: 'shield-check' },
};

export async function earnedBadgeNames(userId) {
    return (await query('SELECT badge_name FROM achievements WHERE user_id = ? ORDER BY created_at, id', [userId])).map((r) => r.badge_name);
}

export async function badgesFor(userId) {
    return (await earnedBadgeNames(userId)).map((name) => {
        const meta = BADGE_META[name] ?? { label: name, lucide: 'award' };
        return { name, label: meta.label, lucide: meta.lucide };
    });
}

export async function achievementGrid(userId, avg7, prevAvg) {
    const earned = new Set(await earnedBadgeNames(userId));
    const totalLogs = Number((await value('SELECT COALESCE(SUM(`count`), 0) FROM cigarette_logs WHERE user_id = ?', [userId])) ?? 0);
    const comeback = prevAvg >= 0.25 && avg7 < prevAvg - 0.001;
    return [
        { id: 'first_step', lucide: 'flag', title: 'First Step', description: 'Logged your first cigarette', unlocked: totalLogs > 0 },
        { id: 'one_day_under', lucide: 'target', title: 'Control Beginner', description: '1 day under limit', unlocked: earned.has('one_day_under') },
        { id: 'seven_streak', lucide: 'calendar-check', title: 'Consistent', description: '7 days under limit', unlocked: earned.has('seven_streak') },
        { id: 'thirty_streak', lucide: 'brain', title: 'Strong Mind', description: '30 days streak', unlocked: earned.has('thirty_streak') },
        { id: 'smoke_free_day', lucide: 'flame', title: 'Smoke-Free Day', description: '0 cigarettes in a day', unlocked: earned.has('smoke_free_day') },
        { id: 'comeback', lucide: 'trending-up', title: 'Comeback', description: 'Reduced from previous week', unlocked: comeback },
        { id: 'delay_streak_7', lucide: 'shield-check', title: 'Delay champion', description: '7 successful delays in a row', unlocked: earned.has('delay_streak_7') },
    ];
}

export function achievementMotivation(unlocked, total = 7) {
    if (unlocked <= 0) return 'Keep going';
    if (unlocked <= 2) return "You're improving";
    if (unlocked < total) return 'Almost there';
    return 'Incredible — all badges unlocked!';
}
