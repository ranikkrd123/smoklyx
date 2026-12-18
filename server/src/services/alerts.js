// Notifications that follow straight from something the person did: logging a cigarette
// or finishing a delay. The timed ones (reminders, gap reached, weekly report) live in scheduler.js.
import { notifyQuietly, getPrefs } from './notify.js';
import { clockLabel } from './tz.js';
import { formatDurationLabel } from './format.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Which limit alert a count has earned, if any. Only the highest one applies. */
export function limitLevel(count, limit) {
    if (!(limit > 0) || !(count > 0)) return null;
    if (count > limit) return 'limit_exceeded';
    if (count === limit) return 'limit_reached';
    const share = count / limit;
    if (share >= 0.9) return 'limit_90';
    if (share >= 0.75) return 'limit_75';
    return null;
}

function limitText(level, count, limit) {
    const left = limit - count;
    switch (level) {
        case 'limit_75':
            return { title: '75% of today\u2019s limit', message: `You have logged ${count} of ${limit}. ${plural(left, 'cigarette')} left for today \u2014 stretch the next gap.` };
        case 'limit_90':
            return { title: 'Almost at your limit', message: `${count} of ${limit} logged. Only ${left} left for today.` };
        case 'limit_reached':
            return { title: 'Daily limit reached', message: `That was number ${count} of ${limit}. Anything more goes over today\u2019s limit.` };
        default:
            return { title: 'Over today\u2019s limit', message: `You are at ${count}, ${count - limit} over your limit of ${limit}. A delay timer can help with the next urge.` };
    }
}

/**
 * Called after a cigarette has been saved. Each limit alert goes out once per day:
 * the key carries the day, so logging more at the same level stays silent.
 */
export async function afterCigarette(userId, { eventId, count, limit, dateKey, gapSeconds, targetGapMinutes, loggedAt, offline }) {
    const out = { limit: null };
    const level = limitLevel(count, limit);
    if (level) {
        out.limit = await notifyQuietly(userId, level, { ...limitText(level, count, limit), url: '/dashboard', dedupeKey: `${level}:${dateKey}` });
        if (out.limit) out.limit.type = level;
    }

    // A note in the app when the cooldown was cut short. No push: the person is holding the phone.
    const targetSeconds = Number(targetGapMinutes) > 0 ? Number(targetGapMinutes) * 60 : 0;
    if (!offline && targetSeconds && gapSeconds !== null && gapSeconds < targetSeconds) {
        const prefs = await getPrefs(userId).catch(() => null);
        if (prefs) {
            const next = new Date(loggedAt.getTime() + targetSeconds * 1000);
            await notifyQuietly(userId, 'gap_reminder', {
                prefs,
                push: false,
                url: '/dashboard',
                dedupeKey: `gap_reminder:${eventId}`,
                title: 'Cooldown cut short',
                message: `That one came ${formatDurationLabel(targetSeconds - gapSeconds).trim()} early. Your target gap is ${formatDurationLabel(targetSeconds).trim()} \u2014 the next aim is ${clockLabel(next, prefs.timezone)}.`,
            });
        }
    }
    return out;
}

/** After a delay was won. Kept in the app's history; the push at the end of the timer comes from the scheduler. */
export async function afterDelayWon(userId, { plannedMinutes, streak, xp, startedAt }) {
    const streakLine = streak >= 2 ? ` That is ${streak} delays in a row.` : '';
    return notifyQuietly(userId, 'delay_encouragement', {
        push: false,
        url: '/dashboard#dash-delay',
        dedupeKey: `delay_won:${startedAt}`,
        title: 'Delay won',
        message: `You waited out a ${plural(plannedMinutes, 'minute')} craving and earned ${xp} XP.${streakLine} The urge passed, and you were still in charge.`,
    });
}
