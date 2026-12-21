// Craving SOS: what someone did when a craving hit, and how strong it was before and after.
import { insert, query, value } from '../db.js';
import { sqlDateTime, today, round } from '../time.js';
import { ValidationError } from '../http.js';
import { addXp } from './xp.js';

export const SOS_TOOLS = ['breathing', 'game', 'water', 'walk', 'sound'];
export const SOS_OUTCOMES = ['passed', 'held', 'smoked'];
const TOOL_LABELS = { breathing: 'Breathing', game: 'Distraction game', water: 'Water', walk: 'Walk', sound: 'Calm sounds' };

const REASON = 'craving_sos';
const XP_EACH = 10;
const XP_PER_DAY = 3;

const level = (v, field) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 10) throw new ValidationError({ [field]: 'Choose a number from 1 to 10.' });
    return n;
};

/** Record one finished session. Getting through it without smoking earns a little XP, a few times a day. */
export async function saveCraving(userId, body) {
    const src = body && typeof body === 'object' ? body : {};
    const before = level(src.intensity_before, 'intensity_before');
    const after = level(src.intensity_after, 'intensity_after');
    if (!SOS_OUTCOMES.includes(src.outcome)) throw new ValidationError({ outcome: 'Choose how it ended.' });
    const tools = [...new Set(Array.isArray(src.tools) ? src.tools : [])].filter((t) => SOS_TOOLS.includes(t));
    const seconds = Math.max(0, Math.min(3600, Math.round(Number(src.duration_seconds) || 0)));

    await insert('craving_sessions', {
        user_id: userId,
        intensity_before: before,
        intensity_after: after,
        tools: tools.join(','),
        outcome: src.outcome,
        duration_seconds: seconds,
        created_at: sqlDateTime(),
    });

    let xp = 0;
    if (src.outcome !== 'smoked') {
        const already = Number((await value('SELECT COUNT(*) FROM xp_logs WHERE user_id = ? AND reason = ? AND DATE(created_at) = ?', [userId, REASON, today()])) ?? 0);
        if (already < XP_PER_DAY) {
            await addXp(userId, XP_EACH, REASON, { before, after });
            xp = XP_EACH;
        }
    }
    return { xp, drop: before - after, summary: await cravingSummary(userId) };
}

/** The last 30 days at a glance: how many cravings, how many were beaten, the usual drop and what helped most. */
export async function cravingSummary(userId) {
    const since = sqlDateTime(new Date(Date.now() - 30 * 86400000));
    const rows = await query('SELECT intensity_before, intensity_after, tools, outcome FROM craving_sessions WHERE user_id = ? AND created_at >= ? ORDER BY id DESC', [userId, since]);
    if (!rows.length) return { sessions: 0, beaten: 0, average_drop: 0, best_tool: null };

    const beaten = rows.filter((r) => r.outcome !== 'smoked').length;
    const drop = rows.reduce((sum, r) => sum + (Number(r.intensity_before) - Number(r.intensity_after)), 0) / rows.length;
    // The tool with the biggest average drop, among those used at least twice.
    const byTool = {};
    for (const r of rows) {
        for (const t of String(r.tools || '').split(',').filter(Boolean)) {
            byTool[t] ??= { n: 0, drop: 0 };
            byTool[t].n += 1;
            byTool[t].drop += Number(r.intensity_before) - Number(r.intensity_after);
        }
    }
    const best = Object.entries(byTool)
        .filter(([, v]) => v.n >= 2)
        .sort((a, b) => b[1].drop / b[1].n - a[1].drop / a[1].n)[0];
    return {
        sessions: rows.length,
        beaten,
        average_drop: round(drop, 1),
        best_tool: best && best[1].drop > 0 ? { key: best[0], label: TOOL_LABELS[best[0]], average_drop: round(best[1].drop / best[1].n, 1) } : null,
    };
}
