import { query, one } from '../db.js';
import { today, parse, iso, round, intdiv } from '../time.js';
import { formatDurationLabel, pick } from './format.js';

function formatRemaining(seconds) {
    const m = intdiv(seconds, 60);
    const s = seconds % 60;
    if (m > 0) return `${m}m ${s > 0 ? `${s}s` : ''}`;
    return `${s}s`;
}

const funkyEarly = (remainingSec) => {
    const t = formatRemaining(remainingSec);
    return pick([
        `⏳ Chill... wait ${t} more before your next one!`,
        '⏳ Easy there... your lungs need a break!',
        '🚫 Too soon bro... give it a little time!',
        `😏 Patience = power. Wait ${t}!`,
    ]);
};
const funkyClose = () => pick(['👀 Almost there... just a bit more!', '🔥 You’re doing great... hold it!', '⏳ So close — ride the wave!']);
const funkyAchieved = () =>
    pick([
        '🔥 Boom! You made it. Strong control!',
        '💪 Discipline level up!',
        "😎 You're in control, not the habit.",
        "🔥 You're good to go... but maybe wait a bit longer? 😏",
    ]);

export async function gapDashboardPayload(userId, settings) {
    const targetMin = settings.target_gap_minutes !== null && settings.target_gap_minutes !== undefined ? Number(settings.target_gap_minutes) : null;
    const targetSeconds = targetMin !== null && targetMin > 0 ? targetMin * 60 : null;

    const lastEvent = await one('SELECT * FROM cigarette_events WHERE user_id = ? ORDER BY logged_at DESC LIMIT 1', [userId]);
    const lastSmokedAt = lastEvent ? parse(lastEvent.logged_at) : null;

    const todayEvents = await query('SELECT * FROM cigarette_events WHERE user_id = ? AND logged_at >= ? ORDER BY logged_at', [userId, `${today()} 00:00:00`]);
    const gapsToday = todayEvents.map((e) => e.gap_seconds).filter((g) => g !== null && g !== undefined).map(Number);

    const lastGapSeconds = lastEvent && lastEvent.gap_seconds !== null ? Number(lastEvent.gap_seconds) : null;
    const avgGapToday = gapsToday.length ? round(gapsToday.reduce((a, b) => a + b, 0) / gapsToday.length, 1) : null;
    const longestGapToday = gapsToday.length ? Math.max(...gapsToday) : null;

    let trend = 'unknown';
    let trendMessage = '';
    if (gapsToday.length >= 2) {
        const lastG = gapsToday[gapsToday.length - 1];
        const prevG = gapsToday[gapsToday.length - 2];
        if (lastG > prevG) {
            trend = 'up';
            trendMessage = '🔥 You’re improving your control';
        } else if (lastG < prevG) {
            trend = 'down';
            trendMessage = '⚠️ Try to increase gap between cigarettes';
        } else {
            trend = 'flat';
            trendMessage = 'Steady rhythm — aim for longer pauses when you can.';
        }
    } else if (gapsToday.length === 1) {
        trendMessage = 'Log another smoke to see gap trends.';
    }

    const elapsedSince = lastSmokedAt ? Math.max(0, Math.floor((Date.now() - lastSmokedAt.getTime()) / 1000)) : null;

    let controlPhase = 'none';
    let remainingToTarget = null;
    let controlProgressPct = 0;
    let funkyMessage = '';
    let barClass = 'safe';

    if (lastSmokedAt === null) {
        funkyMessage = 'Log a cigarette to start your gap timer — we’ll cheer you on between puffs!';
    } else if (targetSeconds === null || targetSeconds < 1) {
        funkyMessage = 'Set a cooldown target below — optional, but it makes the game way more fun.';
        controlPhase = 'no_target';
    } else {
        const elapsed = elapsedSince;
        controlProgressPct = round(Math.min(100, (elapsed / targetSeconds) * 100), 1);
        if (elapsed < targetSeconds) {
            remainingToTarget = targetSeconds - elapsed;
            if (controlProgressPct >= 70) {
                controlPhase = 'close';
                funkyMessage = funkyClose();
                barClass = 'warning';
            } else {
                controlPhase = 'early';
                funkyMessage = funkyEarly(remainingToTarget);
                barClass = 'danger';
            }
        } else {
            controlPhase = 'achieved';
            funkyMessage = funkyAchieved();
            barClass = 'safe';
            controlProgressPct = 100;
        }
    }

    const chartLabels = [];
    const chartGapsMinutes = [];
    for (const ev of todayEvents) {
        if (ev.gap_seconds === null || ev.gap_seconds === undefined) continue;
        chartLabels.push(String(ev.logged_at).slice(11, 16));
        chartGapsMinutes.push(round(Number(ev.gap_seconds) / 60, 2));
    }

    return {
        last_smoked_at: lastSmokedAt ? iso(lastSmokedAt) : null,
        last_gap_seconds: lastGapSeconds,
        last_gap_label: formatDurationLabel(lastGapSeconds),
        avg_gap_seconds_today: avgGapToday,
        avg_gap_label: formatDurationLabel(avgGapToday !== null ? Math.round(avgGapToday) : null),
        longest_gap_seconds_today: longestGapToday,
        longest_gap_label: formatDurationLabel(longestGapToday),
        target_gap_minutes: targetMin,
        elapsed_since_last_seconds: elapsedSince,
        target_seconds: targetSeconds,
        remaining_to_target_seconds: remainingToTarget,
        control_phase: controlPhase,
        control_progress_pct: controlProgressPct,
        control_bar_class: barClass,
        funky_message: funkyMessage,
        trend,
        trend_message: trendMessage,
        chart_labels: chartLabels,
        chart_gaps_minutes: chartGapsMinutes,
    };
}
