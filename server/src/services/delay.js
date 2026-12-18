import { insert, value } from '../db.js';
import { parse, iso, sqlDateTime, round } from '../time.js';
import { addXp, REASON_DELAY_STREAK_BONUS, REASON_DELAY_SUCCESS } from './xp.js';
import { grant } from './achievements.js';
import { getSettings, saveSettings } from './settings.js';
import { afterDelayWon } from './alerts.js';

const CLEARED = { delay_locked_until: null, delay_started_at: null, delay_planned_minutes: null };

async function logDelay(userId, planned, success, brokeVoluntary) {
    const ts = sqlDateTime();
    await insert('delay_logs', {
        user_id: userId,
        planned_minutes: Math.max(1, planned),
        success: success ? 1 : 0,
        broke_voluntary: brokeVoluntary ? 1 : 0,
        created_at: ts,
        updated_at: ts,
    });
}

async function finalizeSuccess(userId, settings, planned, fromExpiry) {
    await logDelay(userId, planned, true, false);

    const streak = Number(settings.delay_streak_count ?? 0) + 1;
    let xpGain = 5;
    if (streak === 3) {
        await addXp(userId, 15, REASON_DELAY_STREAK_BONUS, { streak: 3 });
        xpGain += 15;
    }
    await addXp(userId, 5, REASON_DELAY_SUCCESS, { streak, auto: fromExpiry });
    if (streak >= 7) await grant(userId, 'delay_streak_7');

    await saveSettings(userId, { ...CLEARED, delay_streak_count: streak });
    await afterDelayWon(userId, { plannedMinutes: Math.max(1, planned), streak, xp: xpGain, startedAt: settings.delay_started_at });
    return { ok: true, xp_gained: xpGain, streak };
}

/** A delay whose timer ran out while the page was closed still counts as a win. */
export async function syncExpiredSession(userId, settings) {
    const until = parse(settings.delay_locked_until);
    if (!until || settings.delay_started_at === null) return;
    if (Date.now() < until.getTime()) return;
    const fresh = await getSettings(userId);
    const freshUntil = parse(fresh.delay_locked_until);
    if (!freshUntil || Date.now() < freshUntil.getTime()) return;
    await finalizeSuccess(userId, fresh, Number(fresh.delay_planned_minutes ?? 0), true);
}

export async function startDelay(userId, settings, minutesIn) {
    const minutes = Math.max(1, Math.min(480, minutesIn));
    const current = parse(settings.delay_locked_until);
    if (current && Date.now() < current.getTime()) {
        return { ok: false, message: 'A delay session is already active.' };
    }
    const until = new Date(Date.now() + minutes * 60000);
    await saveSettings(userId, {
        delay_locked_until: sqlDateTime(until),
        delay_started_at: sqlDateTime(),
        delay_planned_minutes: minutes,
    });
    return { ok: true, delay_locked_until: iso(until), planned_minutes: minutes };
}

export async function completeDelay(userId, settings) {
    const until = parse(settings.delay_locked_until);
    if (!until || settings.delay_started_at === null) return { ok: false, message: 'No active delay session.' };
    // Two seconds of slack for the browser's clock.
    if (Date.now() < until.getTime() - 2000) return { ok: false, message: 'Timer not finished yet.' };
    const fresh = await getSettings(userId);
    const freshUntil = parse(fresh.delay_locked_until);
    if (!freshUntil || Date.now() < freshUntil.getTime() - 2000) return { ok: false, message: 'Timer not finished yet.' };
    return finalizeSuccess(userId, fresh, Number(fresh.delay_planned_minutes ?? 0), false);
}

export async function breakDelay(userId, settings) {
    const until = parse(settings.delay_locked_until);
    if (!until || !(Date.now() < until.getTime())) return { ok: false, message: 'No active delay session.' };
    await logDelay(userId, Number(settings.delay_planned_minutes ?? 0), false, true);
    await saveSettings(userId, { ...CLEARED, delay_streak_count: 0 });
    return { ok: true };
}

function feedbackLine(rate, attempts) {
    if (attempts < 3) return 'Start a few short delays — every win trains your brain.';
    if (rate >= 55) return "🔥 You're gaining control";
    return '⚠️ Try shorter delays first';
}

export async function delayAnalytics(userId) {
    const total = Number((await value('SELECT COUNT(*) FROM delay_logs WHERE user_id = ?', [userId])) ?? 0);
    const success = Number((await value('SELECT COUNT(*) FROM delay_logs WHERE user_id = ? AND success = 1', [userId])) ?? 0);
    const rate = total > 0 ? Math.round((success / total) * 100) : 0;
    const avg = Number((await value('SELECT AVG(planned_minutes) FROM delay_logs WHERE user_id = ?', [userId])) ?? 0);
    return {
        attempts: total,
        success_count: success,
        success_rate_pct: rate,
        avg_planned_minutes: round(avg, 1),
        delay_feedback_line: feedbackLine(rate, total),
    };
}
