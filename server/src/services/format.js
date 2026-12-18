// Small text formatters shared by the services.
import { intdiv } from '../time.js';

/** 1234567.891 -> '1,234,567.89' */
export function numberFormat(n, decimals = 0) {
    return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Seconds as a short label: '2h 14m', '9m', '40s'. Nothing to show gives a dash. */
export function formatDurationLabel(seconds) {
    if (seconds === null || seconds === undefined || seconds < 1) return '—';
    const h = intdiv(seconds, 3600);
    const m = intdiv(seconds % 3600, 60);
    if (h > 0) return `${h}h ${m > 0 ? `${m}m` : ''}`;
    if (m > 0) return `${m}m`;
    return `${seconds}s`;
}

export const pick = (list) => list[Math.floor(Math.random() * list.length)];
