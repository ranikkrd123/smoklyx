import { one } from '../db.js';
import { today, startOfMonth, endOfMonth, iso, isFuture, round } from '../time.js';
import * as stats from './stats.js';
import * as behavior from './behavior.js';
import * as achievements from './achievements.js';
import * as xp from './xp.js';
import * as delay from './delay.js';
import * as nextgen from './nextgen.js';
import { gapDashboardPayload } from './gap.js';
import { habitDashboardPayload } from './habit.js';
import { getSettings } from './settings.js';
import { nicotinePayload } from './extras.js';

function buildAiInsights(todayN, limit, consecutiveOver, streakUnder, avg7, prevAvg) {
    const insights = [];
    if (consecutiveOver >= 3) insights.push({ type: 'warn', text: '⚠️ Your habit is increasing. Try reducing gradually.' });
    if (streakUnder >= 3 && limit > 0 && todayN <= limit) insights.push({ type: 'good', text: '🔥 Great control! Keep going.' });
    if (avg7 > 0 && prevAvg > 0 && avg7 < prevAvg * 0.98) insights.push({ type: 'good', text: "👏 You're improving" });
    return insights;
}

function pickMotivation(todayN, limit, consecutiveOver) {
    if (consecutiveOver >= 3) return '⚠️ Your habit is increasing. Try reducing gradually.';
    if (todayN < limit && todayN > 0) return "You're improving 👏";
    if (todayN === 0) return 'Every cigarette avoided saves your life ❤️';
    if (todayN > limit) return 'Try reducing tomorrow 💪';
    return "Stay mindful — you've got this 💪";
}

/** Everything the dashboard shows, in the same shape the screens have always read. */
export async function buildDashboardPayload(userId) {
    let settings = await getSettings(userId);
    const limit = Number(settings.daily_limit ?? 20);
    const price = Number(settings.price_per_cigarette ?? 15);

    await delay.syncExpiredSession(userId, settings);
    settings = await getSettings(userId);

    const todayN = await stats.todayCount(userId);
    await xp.syncDailyUnderLimit(userId, todayN, limit);
    const remaining = Math.max(0, limit - todayN);
    const monthTotal = await stats.totalForRange(userId, startOfMonth(), endOfMonth());
    const dailySpend = stats.moneyForCount(todayN, price);
    const monthSpend = stats.moneyForCount(monthTotal, price);

    const progress = limit > 0 ? Math.min(100, (todayN / limit) * 100) : 0;
    let barClass = 'safe';
    if (progress >= 100) barClass = 'danger';
    else if (progress >= 70) barClass = 'warning';

    let alert = null;
    if (todayN >= limit && todayN > 0) alert = todayN === limit ? 'limit' : 'over';

    const consecutiveOver = await stats.consecutiveOverLimitDays(userId, limit);
    const streakUnder = await stats.streakUnderLimitWithFreezes(userId, limit);
    const avg7 = await behavior.averageLast7Days(userId);
    const prevAvg = await behavior.averagePrev7Days(userId);

    const aiInsights = buildAiInsights(todayN, limit, consecutiveOver, streakUnder, avg7, prevAvg);
    const habit = await habitDashboardPayload(userId, settings);
    if (habit.relapse_warning) aiInsights.push({ type: 'warn', text: habit.relapse_warning });

    const plan = await one('SELECT * FROM reduction_plans WHERE user_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1', [userId]);
    const reduction = plan ? behavior.activeReductionPayload(plan, todayN) : { active: false, completed: false };

    const minutesSince = await behavior.minutesSinceLastSmoke(userId);
    const recovery = {
        ...behavior.recoveryProgress(minutesSince),
        steps: behavior.recoverySteps(),
        // The screen counts from this moment, so the timeline moves without asking again.
        last_smoke_at: minutesSince === null ? null : new Date(Date.now() - minutesSince * 60000).toISOString(),
    };
    const cigsPerDayEstimate = avg7 > 0 ? avg7 : Math.max(1, todayN);
    const goalAmount = settings.savings_goal_amount ? Number(settings.savings_goal_amount) : null;

    const panicActive = isFuture(settings.panic_locked_until);
    const focusActive = isFuture(settings.focus_locked_until);
    const delayActive = isFuture(settings.delay_locked_until);

    const achievementGrid = await achievements.achievementGrid(userId, avg7, prevAvg);
    const achievementTotal = achievementGrid.length;
    const achievementUnlocked = achievementGrid.filter((r) => r.unlocked).length;

    const habitDna = await nextgen.habitDna(userId);
    if (habitDna.suggestion) aiInsights.push({ type: 'good', text: habitDna.suggestion });

    return {
        today: todayN,
        daily_limit: limit,
        remaining,
        price_per_cigarette: price,
        quit_mode: !!Number(settings.quit_mode),
        progress: round(progress, 1),
        bar_class: barClass,
        alert,
        life: stats.lifeLostBreakdown(todayN),
        daily_spend: dailySpend,
        monthly_spend: monthSpend,
        streak_under_limit: streakUnder,
        consecutive_over_limit: consecutiveOver,
        ai_insight: consecutiveOver >= 3,
        ai_insights: aiInsights,
        motivation: pickMotivation(todayN, limit, consecutiveOver),
        predictions: await behavior.predictions(userId),
        reduction,
        recovery,
        yearly_if_quit: behavior.yearlySavingsIfQuit(price, cigsPerDayEstimate),
        savings_goal: behavior.savingsGoalProgress(monthSpend, settings.savings_goal_key, goalAmount),
        panic_locked_until: panicActive ? iso(settings.panic_locked_until) : null,
        focus_locked_until: focusActive ? iso(settings.focus_locked_until) : null,
        delay_locked_until: delayActive ? iso(settings.delay_locked_until) : null,
        delay_started_at: delayActive && settings.delay_started_at ? iso(settings.delay_started_at) : null,
        delay_planned_minutes: delayActive ? Number(settings.delay_planned_minutes ?? 0) : null,
        delay_streak_count: Number(settings.delay_streak_count ?? 0),
        habit,
        achievements: await achievements.badgesFor(userId),
        achievement_grid: achievementGrid,
        achievement_unlocked: achievementUnlocked,
        achievement_total: achievementTotal,
        achievement_progress_pct: achievementTotal > 0 ? round((achievementUnlocked / achievementTotal) * 100, 1) : 0,
        achievement_motivation: achievements.achievementMotivation(achievementUnlocked, achievementTotal),
        reminder_hint: todayN > 0 ? `You have logged ${todayN} today — try to delay the next one.` : 'Stay strong — log honestly when you slip.',
        savings_goal_key: settings.savings_goal_key,
        savings_goal_amount: goalAmount,
        gap_tracker: await gapDashboardPayload(userId, settings),
        xp_level: await xp.levelPayload(userId),
        delay_analytics: await delay.delayAnalytics(userId),
        habit_dna: habitDna,
        future_projection: await nextgen.futureProjection(userId, settings),
        weekly_review: await nextgen.weeklyReview(userId),
        personal_goal: await nextgen.personalGoalLine(userId),
        nicotine: await nicotinePayload(userId),
        nextgen_options: { community_coming_soon: true, voice_coming_soon: true, location_coming_soon: true },
    };
}

/** The dashboard page needs a little more than the live payload: triggers and this month's calendar. */
export async function buildDashboardPage(user) {
    const settings = await getSettings(user.id);
    const limit = Number(settings.daily_limit ?? 20);
    await achievements.syncOnDashboard(user);
    return {
        dashboard: await buildDashboardPayload(user.id),
        triggers: await behavior.triggerBreakdown(user.id),
        calendarDays: await behavior.calendarMonth(user.id, startOfMonth(), limit),
        calendarPad: new Date(`${startOfMonth()}T00:00:00Z`).getUTCDay(),
        calendarTitle: new Date(`${today()}T00:00:00Z`).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
        needsTour: !Number(user.is_onboarded),
    };
}
