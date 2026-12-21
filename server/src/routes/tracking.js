import { Router } from 'express';
import { one, query, insert, update } from '../db.js';
import { today, sqlDateTime, parse, iso, isFuture, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subDays, round } from '../time.js';
import { wrap, validate, has, HttpError } from '../http.js';
import { buildDashboardPayload, buildDashboardPage } from '../services/dashboard.js';
import { getSettings, saveSettings } from '../services/settings.js';
import * as stats from '../services/stats.js';
import * as behavior from '../services/behavior.js';
import * as habit from '../services/habit.js';
import * as delay from '../services/delay.js';
import * as xp from '../services/xp.js';
import { syncAfterSmoke } from '../services/achievements.js';
import { savePersonalGoal } from '../services/nextgen.js';
import { afterCigarette } from '../services/alerts.js';
import { schema } from '../migrate.js';
import { weekSummary, journalFields, MOODS } from '../services/extras.js';

const router = Router();
const payload = (req) => buildDashboardPayload(req.user.id);

// ---- Pages ------------------------------------------------------------------

router.get('/pages/dashboard', wrap(async (req, res) => res.json(await buildDashboardPage(req.user))));

router.get(
    '/pages/history',
    wrap(async (req, res) => {
        const id = req.user.id;
        const settings = await getSettings(id);
        const price = Number(settings.price_per_cigarette ?? 15);
        const weekTotal = await stats.totalForRange(id, startOfWeek(), endOfWeek());
        const monthTotal = await stats.totalForRange(id, startOfMonth(), endOfMonth());
        res.json({
            lineChart: await stats.lastSevenDaysSeries(id),
            barChart: await stats.weeklyComparison(id),
            hourly: await behavior.hourlyDistribution(id),
            weekTotal,
            monthTotal,
            lifeWeek: stats.lifeLostBreakdown(weekTotal),
            lifeMonth: stats.lifeLostBreakdown(monthTotal),
            moneyWeek: stats.moneyForCount(weekTotal, price),
            moneyMonth: stats.moneyForCount(monthTotal, price),
            weekSummary: await weekSummary(id),
        });
    }),
);

router.get(
    '/pages/leaderboard',
    wrap(async (req, res) => {
        const users = await query("SELECT id, name FROM users WHERE role = 'user' AND is_disabled = 0");
        const rows = [];
        for (const u of users) {
            const week = await stats.totalForRange(u.id, startOfWeek(), endOfWeek());
            const prev = await stats.totalForRange(u.id, subDays(today(), 13), subDays(today(), 7));
            rows.push({ id: u.id, name: u.name, score: week, improvement: round(prev / 7 - week / 7, 2) });
        }
        res.json({
            least: [...rows].sort((a, b) => a.score - b.score).slice(0, 15).map(({ id, name, score }) => ({ id, name, score })),
            improved: rows
                .filter((r) => r.improvement > 0)
                .sort((a, b) => b.improvement - a.improvement)
                .slice(0, 15)
                .map(({ id, name, improvement }) => ({ id, name, improvement })),
        });
    }),
);

// ---- Logging and settings ---------------------------------------------------

router.get('/dashboard', wrap(async (req, res) => res.json(await payload(req))));

// A cigarette can arrive late (it was logged with no connection) or twice (the phone and the
// service worker both retried). `client_id` is made once per tap on the device and makes a
// repeat harmless; `occurred_at` is when the tap really happened.
const OFFLINE_AFTER_MS = 90 * 1000;
const OLDEST_OFFLINE_MS = 7 * 86400000;

router.post(
    '/cigarettes',
    wrap(async (req, res) => {
        const data = validate(req.body, {
            trigger_type: { required: true, string: true, in: behavior.TRIGGER_KEYS },
            client_id: { sometimes: true, nullable: true, string: true, max: 64 },
            occurred_at: { sometimes: true, nullable: true, string: true, max: 40 },
            queued_for: { sometimes: true, nullable: true, integer: true },
            mood: { sometimes: true, nullable: true, string: true, in: MOODS },
            note: { sometimes: true, nullable: true, string: true, max: 280 },
        });
        const id = req.user.id;

        // Saved on this device while somebody else was signed in: not this person's cigarette.
        if (data.queued_for && data.queued_for !== id) {
            return res.status(409).json({ rejected: true, message: 'This entry was saved for a different account.' });
        }

        const clientId = schema.clientUuid && data.client_id && /^[A-Za-z0-9-]{8,64}$/.test(data.client_id) ? data.client_id : null;
        const already = async () => !!clientId && !!(await one('SELECT id FROM cigarette_events WHERE user_id = ? AND client_uuid = ? LIMIT 1', [id, clientId]));
        if (await already()) return res.json({ ...(await payload(req)), duplicate: true });

        // When it happened: the device's time if it is believable, otherwise now.
        const now = new Date();
        let at = now;
        const claimed = data.occurred_at ? new Date(data.occurred_at) : null;
        if (claimed && !Number.isNaN(claimed.getTime()) && claimed.getTime() <= now.getTime() && now.getTime() - claimed.getTime() <= OLDEST_OFFLINE_MS) at = claimed;
        const offline = now.getTime() - at.getTime() > OFFLINE_AFTER_MS;

        const settings = await getSettings(id);
        // A pause stops a new cigarette being logged. One that was already smoked while offline is simply recorded.
        if (!offline) {
            if (isFuture(settings.panic_locked_until)) {
                return res.status(423).json({ locked: true, message: 'Take a breath — wait for the timer before logging.', panic_locked_until: iso(settings.panic_locked_until) });
            }
            if (isFuture(settings.focus_locked_until)) {
                return res.status(423).json({ locked: true, message: 'Focus mode is on — wait for the timer before logging.', focus_locked_until: iso(settings.focus_locked_until) });
            }
            if (isFuture(settings.delay_locked_until)) {
                return res.status(423).json({
                    locked: true,
                    delay_interrupt: true,
                    message: 'You are in delay mode — finish the timer or break the delay to log.',
                    delay_locked_until: iso(settings.delay_locked_until),
                });
            }
        }

        const nowTs = sqlDateTime(now);
        const atTs = sqlDateTime(at);
        const dateKey = atTs.slice(0, 10);
        const prev = await one('SELECT logged_at FROM cigarette_events WHERE user_id = ? AND logged_at <= ? ORDER BY logged_at DESC, id DESC LIMIT 1', [id, atTs]);
        const gapSeconds = prev ? Math.max(0, Math.floor((parse(atTs).getTime() - parse(prev.logged_at).getTime()) / 1000)) : null;

        const event = { user_id: id, logged_at: atTs, trigger_type: data.trigger_type, gap_seconds: gapSeconds, created_at: nowTs, updated_at: nowTs };
        if (clientId) event.client_uuid = clientId;
        Object.assign(event, journalFields(data));
        let eventId;
        try {
            eventId = await insert('cigarette_events', event);
        } catch (err) {
            // The same tap arrived twice at the same moment; the other request has saved it.
            if (err.code === 'ER_DUP_ENTRY' && (await already())) return res.json({ ...(await payload(req)), duplicate: true });
            throw err;
        }

        // A late entry sits between two existing ones: the later one's gap now starts here.
        if (offline) {
            const next = await one('SELECT id, logged_at FROM cigarette_events WHERE user_id = ? AND logged_at > ? AND id <> ? ORDER BY logged_at ASC, id ASC LIMIT 1', [id, atTs, eventId]);
            if (next) {
                const nextGap = Math.max(0, Math.floor((parse(next.logged_at).getTime() - parse(atTs).getTime()) / 1000));
                await update('cigarette_events', { gap_seconds: nextGap, updated_at: nowTs }, 'id = ?', [next.id]);
            }
        }

        // One statement, so two logs at the same instant both count. "Last logged" only moves forward.
        await query(
            `INSERT INTO cigarette_logs (user_id, \`date\`, \`count\`, last_logged_at, smoked_at, trigger_type, created_at, updated_at)
             VALUES (?, ?, 1, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                \`count\` = \`count\` + 1,
                trigger_type = IF(last_logged_at IS NULL OR VALUES(last_logged_at) >= last_logged_at, VALUES(trigger_type), trigger_type),
                smoked_at = IF(last_logged_at IS NULL OR VALUES(last_logged_at) >= last_logged_at, VALUES(smoked_at), smoked_at),
                last_logged_at = IF(last_logged_at IS NULL OR VALUES(last_logged_at) >= last_logged_at, VALUES(last_logged_at), last_logged_at),
                updated_at = VALUES(updated_at)`,
            [id, dateKey, atTs, atTs, data.trigger_type, nowTs, nowTs],
        );

        await xp.maybeAwardGoodGap(id, gapSeconds);
        const limit = Number(settings.daily_limit ?? 20);
        await syncAfterSmoke(id, await stats.streakUnderLimitWithFreezes(id, limit));

        const notified = await afterCigarette(id, {
            eventId,
            count: await stats.countForDate(id, dateKey),
            limit,
            dateKey,
            gapSeconds,
            targetGapMinutes: settings.target_gap_minutes,
            loggedAt: at,
            offline,
        });

        const out = await payload(req);
        // Going over always sounds the alert; reaching the limit only does in quit mode.
        out.sound_alert = out.alert === 'over' || (out.alert === 'limit' && !!Number(settings.quit_mode));
        // True when this limit alert is already on its way to the person's devices as a push.
        out.limit_pushed = ['queued', 'sent'].includes(notified.limit?.push);
        if (offline) out.synced_offline = true;
        res.json(out);
    }),
);

router.patch(
    '/settings/limit',
    wrap(async (req, res) => {
        const data = validate(req.body, { daily_limit: { required: true, integer: true, min: 0, max: 500 } });
        await saveSettings(req.user.id, { daily_limit: data.daily_limit });
        res.json(await payload(req));
    }),
);

router.patch(
    '/settings',
    wrap(async (req, res) => {
        const data = validate(req.body, {
            daily_limit: { sometimes: true, integer: true, min: 0, max: 500 },
            price_per_cigarette: { sometimes: true, numeric: true, min: 0, max: 99999 },
            quit_mode: { sometimes: true, boolean: true },
            savings_goal_key: { sometimes: true, nullable: true, string: true, in: ['headphones', 'phone', 'bike', 'trip'] },
            savings_goal_amount: { sometimes: true, nullable: true, numeric: true, min: 0 },
            target_gap_minutes: { sometimes: true, nullable: true, integer: true, min: 0, max: 10080 },
        });
        const updates = {};
        if (has(data, 'daily_limit') && data.daily_limit !== null) updates.daily_limit = data.daily_limit;
        if (has(data, 'price_per_cigarette') && data.price_per_cigarette !== null) updates.price_per_cigarette = round(data.price_per_cigarette, 2);
        if (has(data, 'quit_mode') && data.quit_mode !== null) updates.quit_mode = data.quit_mode ? 1 : 0;
        if (has(data, 'savings_goal_key')) updates.savings_goal_key = data.savings_goal_key;
        if (has(data, 'savings_goal_amount')) updates.savings_goal_amount = data.savings_goal_amount !== null ? round(data.savings_goal_amount, 2) : null;
        if (has(data, 'target_gap_minutes')) updates.target_gap_minutes = data.target_gap_minutes > 0 ? data.target_gap_minutes : null;
        if (Object.keys(updates).length) await saveSettings(req.user.id, updates);
        res.json(await payload(req));
    }),
);

router.post(
    '/reduction-plan',
    wrap(async (req, res) => {
        const data = validate(req.body, { target_days: { required: true, integer: true, min: 7, max: 730 } });
        const id = req.user.id;
        const settings = await getSettings(id);
        const avg = await behavior.averageLast7Days(id);
        const baseline = Math.max(1, round(avg > 0 ? avg : Number(settings.daily_limit ?? 20)));
        const ts = sqlDateTime();
        await update('reduction_plans', { is_active: 0, updated_at: ts }, 'user_id = ?', [id]);
        await insert('reduction_plans', { user_id: id, target_days: data.target_days, started_on: today(), baseline_count: baseline, is_active: 1, created_at: ts, updated_at: ts });
        res.json(await payload(req));
    }),
);

router.delete(
    '/reduction-plan',
    wrap(async (req, res) => {
        await update('reduction_plans', { is_active: 0, updated_at: sqlDateTime() }, 'user_id = ?', [req.user.id]);
        res.json(await payload(req));
    }),
);

router.post(
    '/panic',
    wrap(async (req, res) => {
        await saveSettings(req.user.id, { panic_locked_until: sqlDateTime(new Date(Date.now() + 10 * 60000)) });
        const out = await payload(req);
        out.panic_message = 'Breathe slowly. The urge will pass.';
        res.json(out);
    }),
);

// ---- Habit coach ------------------------------------------------------------

router.post(
    '/habit/reflection',
    wrap(async (req, res) => {
        const data = validate(req.body, { feeling: { nullable: true, string: true, max: 64 }, note: { nullable: true, string: true, max: 2000 } });
        await habit.storeReflection(req.user.id, data.feeling ?? null, data.note ?? null);
        res.json(await payload(req));
    }),
);

router.post(
    '/habit/streak-freeze',
    wrap(async (req, res) => {
        const settings = await getSettings(req.user.id);
        const result = await habit.useStreakFreeze(req.user.id, settings, Number(settings.daily_limit ?? 20));
        if (!result.ok) return res.status(422).json(result);
        res.json({ ...result, ...(await payload(req)) });
    }),
);

router.post(
    '/habit/focus',
    wrap(async (req, res) => {
        const data = validate(req.body, { minutes: { required: true, integer: true, min: 5, max: 180 } });
        await getSettings(req.user.id);
        await habit.engageFocus(req.user.id, data.minutes);
        res.json(await payload(req));
    }),
);

router.post(
    '/habit/challenge',
    wrap(async (req, res) => {
        const data = validate(req.body, { challenge_key: { required: true, string: true, in: [habit.KEY_WEEK_CONTROL, habit.KEY_MONTH_QUIT] } });
        const result = await habit.startChallenge(req.user.id, data.challenge_key);
        if (!result.ok) return res.status(422).json(result);
        res.json({ ...result, ...(await payload(req)) });
    }),
);

router.post(
    '/habit/goal',
    wrap(async (req, res) => {
        const data = validate(req.body, { goal: { required: true, string: true, max: 512 } });
        await habit.adoptMicroGoal(req.user.id, data.goal);
        res.json(await payload(req));
    }),
);

router.post(
    '/habit/goal/:goal/complete',
    wrap(async (req, res) => {
        const goalId = Number(req.params.goal);
        if (!Number.isInteger(goalId) || !(await habit.completeGoal(req.user.id, goalId))) {
            return res.status(404).json({ ok: false, message: 'Goal not found.' });
        }
        await xp.awardChallengeComplete(req.user.id, goalId);
        res.json(await payload(req));
    }),
);

router.post('/habit/coach', (req, res) => {
    const data = validate(req.body, { message: { required: true, string: true, max: 2000 } });
    res.json(habit.coachReply(data.message));
});

// ---- Delay game and personal reason -----------------------------------------

router.post(
    '/nextgen/delay/start',
    wrap(async (req, res) => {
        const data = validate(req.body, { minutes: { required: true, integer: true, min: 1, max: 480 } });
        const result = await delay.startDelay(req.user.id, await getSettings(req.user.id), data.minutes);
        if (!result.ok) return res.status(422).json(result);
        res.json({ ...(await payload(req)), delay_started: true });
    }),
);

router.post(
    '/nextgen/delay/complete',
    wrap(async (req, res) => {
        const result = await delay.completeDelay(req.user.id, await getSettings(req.user.id));
        if (!result.ok) return res.status(422).json(result);
        res.json({ ...(await payload(req)), delay_completed: true, delay_xp_gained: result.xp_gained ?? 0, delay_streak: result.streak ?? 0 });
    }),
);

router.post(
    '/nextgen/delay/break',
    wrap(async (req, res) => {
        const result = await delay.breakDelay(req.user.id, await getSettings(req.user.id));
        if (!result.ok) return res.status(422).json(result);
        res.json({ ...(await payload(req)), delay_broke: true });
    }),
);

router.post(
    '/nextgen/personal-goal',
    wrap(async (req, res) => {
        const data = validate(req.body, { body: { required: true, string: true, max: 2000 } });
        await savePersonalGoal(req.user.id, data.body);
        res.json(await payload(req));
    }),
);

// ---- Guided tour ------------------------------------------------------------

router.post(
    '/onboarding/complete',
    wrap(async (req, res) => {
        await update('users', { is_onboarded: 1, updated_at: sqlDateTime() }, 'id = ?', [req.user.id]);
        res.json({ ok: true });
    }),
);

router.post(
    '/onboarding/restart',
    wrap(async (req, res) => {
        await update('users', { is_onboarded: 0, updated_at: sqlDateTime() }, 'id = ?', [req.user.id]);
        res.json({ ok: true, status: 'Welcome back! The tour will start on your dashboard.' });
    }),
);

export default router;
export { HttpError };
