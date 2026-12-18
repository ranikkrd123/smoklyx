// A person's local clock, worked out from their time zone name (e.g. "Asia/Kolkata").

const formatters = new Map();

function formatter(tz) {
    let f = formatters.get(tz);
    if (!f) {
        f = new Intl.DateTimeFormat('en-US', {
            timeZone: tz,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            weekday: 'short',
            hourCycle: 'h23',
        });
        formatters.set(tz, f);
    }
    return f;
}

export function validTimeZone(tz) {
    if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
    try {
        formatter(tz);
        return true;
    } catch {
        return false;
    }
}

const WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** { date: 'YYYY-MM-DD', minutes: since local midnight, weekday: 0 = Sunday, time: 'HH:MM' } */
export function localParts(date, tz) {
    const zone = validTimeZone(tz) ? tz : 'UTC';
    const parts = Object.fromEntries(formatter(zone).formatToParts(date).map((p) => [p.type, p.value]));
    const hour = Number(parts.hour) % 24;
    const minute = Number(parts.minute);
    return {
        date: `${parts.year}-${parts.month}-${parts.day}`,
        minutes: hour * 60 + minute,
        weekday: WEEKDAYS[parts.weekday] ?? 0,
        time: `${String(hour).padStart(2, '0')}:${parts.minute}`,
    };
}

export const validClock = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** 'HH:MM' as minutes since midnight. */
export function clockMinutes(s) {
    if (!validClock(s)) return null;
    return Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
}

/** Is `minutes` inside the window that starts at `start` and lasts `length` minutes? The window may run past midnight. */
export function inWindow(minutes, start, length) {
    if (start === null) return false;
    const since = (minutes - start + 1440) % 1440;
    return since < length;
}

/** Quiet hours may run overnight (22:00 to 07:00). The same start and end means "never". */
export function inQuietHours(prefs, minutes) {
    if (!Number(prefs.quiet_hours_enabled)) return false;
    const start = clockMinutes(prefs.quiet_hours_start);
    const end = clockMinutes(prefs.quiet_hours_end);
    if (start === null || end === null || start === end) return false;
    return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
}

/** '3:40 pm' in the person's zone. */
export function clockLabel(date, tz) {
    const zone = validTimeZone(tz) ? tz : 'UTC';
    return new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(date).toLowerCase();
}
