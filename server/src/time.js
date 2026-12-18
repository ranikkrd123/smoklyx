// Date helpers. The app runs on UTC days, the same as the data it reads.
const pad = (n) => String(n).padStart(2, '0');

export const now = () => new Date();

/** 'YYYY-MM-DD' for a Date (UTC). */
export const ymd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** 'YYYY-MM-DD HH:MM:SS' for a Date (UTC), the form MySQL stores. */
export const sqlDateTime = (d = new Date()) =>
    `${ymd(d)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;

export const today = () => ymd(new Date());

/** Parse 'YYYY-MM-DD' or 'YYYY-MM-DD HH:MM:SS' (UTC) into a Date. Null stays null. */
export function parse(s) {
    if (s === null || s === undefined || s === '') return null;
    if (s instanceof Date) return s;
    const str = String(s);
    const iso = str.length <= 10 ? `${str}T00:00:00Z` : `${str.replace(' ', 'T').replace(/Z$/, '')}Z`;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
}

export function addDays(dateStr, n) {
    const d = parse(dateStr);
    d.setUTCDate(d.getUTCDate() + n);
    return ymd(d);
}

export const subDays = (dateStr, n) => addDays(dateStr, -n);

/** Day of week, 0 = Sunday. */
export const dayOfWeek = (dateStr) => parse(dateStr).getUTCDay();

/** Weeks start on Monday. */
export function startOfWeek(dateStr = today()) {
    const dow = dayOfWeek(dateStr);
    return subDays(dateStr, (dow + 6) % 7);
}
export const endOfWeek = (dateStr = today()) => addDays(startOfWeek(dateStr), 6);

export const startOfMonth = (dateStr = today()) => `${dateStr.slice(0, 7)}-01`;
export function endOfMonth(dateStr = today()) {
    const d = parse(startOfMonth(dateStr));
    d.setUTCMonth(d.getUTCMonth() + 1);
    d.setUTCDate(0);
    return ymd(d);
}
export const daysInMonth = (dateStr = today()) => Number(endOfMonth(dateStr).slice(8));

/** Inclusive list of days from a to b. */
export function dateRange(from, to) {
    const out = [];
    for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
    return out;
}

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const dayShort = (dateStr) => DAYS_SHORT[dayOfWeek(dateStr)];
export const dayLong = (dateStr) => DAYS_LONG[dayOfWeek(dateStr)];
export const monthShort = (dateStr) => MONTHS_SHORT[Number(dateStr.slice(5, 7)) - 1];
export const monthLong = (dateStr) => MONTHS_LONG[Number(dateStr.slice(5, 7)) - 1];
/** 'Dec 18' */
export const monthDay = (dateStr) => `${monthShort(dateStr)} ${Number(dateStr.slice(8, 10))}`;

/** ISO 8601 string in UTC, e.g. 2026-12-18T10:00:00+00:00 — the form the old API sent. */
export function iso(value) {
    const d = parse(value);
    return d ? `${ymd(d)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}+00:00` : null;
}

/** Whole seconds from a to b (b - a). */
export const diffSeconds = (a, b) => Math.floor((parse(b).getTime() - parse(a).getTime()) / 1000);

/** True when a stored timestamp is still in the future. */
export function isFuture(value) {
    const d = parse(value);
    return !!d && d.getTime() > Date.now();
}

/** Round the way PHP's round() does: halves go away from zero. */
export function round(n, places = 0) {
    const f = 10 ** places;
    const x = Number(n) * f;
    const r = Math.sign(x) * Math.round(Math.abs(x) + 1e-9);
    return r / f;
}

export const intdiv = (a, b) => Math.trunc(a / b);
