// The unread count in the top bar, kept fresh while the app is open.
// (Sending is the server's job; this only reads what has arrived.)
import { useEffect } from 'react';
import { api } from './api.js';
import { createStore } from './store.js';

export const notifState = createStore({ available: false, unread: 0, sound: 'default', pushConfigured: false, bump: 0 });
const patch = (p) => notifState.set((s) => ({ ...s, ...p }));

export const CATEGORIES = [
    { key: 'limit', label: 'Daily limit' },
    { key: 'gap', label: 'Gaps' },
    { key: 'reminder', label: 'Reminders' },
    { key: 'quit', label: 'Quit & delay' },
    { key: 'report', label: 'Reports' },
    { key: 'system', label: 'System' },
];

const deviceTimeZone = () => {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
    } catch {
        return null;
    }
};

/** The number on the app's icon, where the system supports one (installed apps). */
function setBadge(n) {
    try {
        if (n > 0) navigator.setAppBadge?.(n);
        else navigator.clearAppBadge?.();
    } catch {
        /* not supported */
    }
}

/** A soft two-note chime for a notification that arrives while the app is open. */
function chime() {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const now = ctx.currentTime;
        [[880, 0], [1174.7, 0.12]].forEach(([freq, at]) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0.0001, now + at);
            gain.gain.exponentialRampToValueAtTime(0.08, now + at + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.35);
            osc.connect(gain).connect(ctx.destination);
            osc.start(now + at);
            osc.stop(now + at + 0.4);
        });
        setTimeout(() => ctx.close().catch(() => {}), 900);
    } catch {
        /* sound is a nicety */
    }
}

let known = null;
let timezoneSent = false;

/** Take a fresh count from any answer that carries one. */
export function applyCounts(data) {
    if (typeof data?.unread !== 'number') return;
    known = data.unread;
    patch({ unread: data.unread });
    setBadge(data.unread);
}

export async function refreshSummary() {
    let data;
    try {
        data = await api.get('/api/notifications/summary');
    } catch {
        return;
    }
    if (!data.available) {
        patch({ available: false, unread: 0 });
        return;
    }
    const arrived = known !== null && data.unread > known;
    known = data.unread;
    const s = notifState.get();
    patch({ available: true, unread: data.unread, sound: data.sound, pushConfigured: !!data.push_configured, bump: arrived ? s.bump + 1 : s.bump });
    setBadge(data.unread);
    if (arrived && data.sound !== 'silent' && document.visibilityState === 'visible') chime();

    // Reminders follow the device's clock unless the person picked a zone themselves.
    const tz = deviceTimeZone();
    if (data.timezone_auto && tz && tz !== data.timezone && !timezoneSent) {
        timezoneSent = true;
        api.post('/api/notification-preferences/timezone', { timezone: tz }).catch(() => {});
    }
}

export function resetNotifications() {
    known = null;
    timezoneSent = false;
    patch({ available: false, unread: 0, bump: 0 });
    setBadge(0);
}

/** Mounted once in the signed-in frame. */
export function useNotificationSync(userId) {
    useEffect(() => {
        if (!userId) return undefined;
        refreshSummary();
        const onVisible = () => document.visibilityState === 'visible' && refreshSummary();
        // A light check once a minute while the app is on screen, and at once when a push lands.
        const timer = setInterval(onVisible, 60000);
        window.addEventListener('focus', onVisible);
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('smoklyx:push', refreshSummary);
        return () => {
            clearInterval(timer);
            window.removeEventListener('focus', onVisible);
            document.removeEventListener('visibilitychange', onVisible);
            window.removeEventListener('smoklyx:push', refreshSummary);
        };
    }, [userId]);
}

/** '5 min ago', 'Yesterday, 8:05 pm', '12 Dec, 9:00 am' */
export function timeAgo(iso) {
    if (!iso) return '';
    const then = new Date(iso);
    const diff = Math.max(0, Date.now() - then.getTime());
    const min = Math.floor(diff / 60000);
    if (min < 1) return 'Just now';
    if (min < 60) return `${min} min ago`;
    const hours = Math.floor(min / 60);
    const clock = then.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (then >= startOfToday) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
    if (then >= new Date(startOfToday.getTime() - 86400000)) return `Yesterday, ${clock}`;
    return `${then.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${clock}`;
}

/** 'Today', 'Yesterday' or a date: the headings in the history. */
export function dayLabel(iso) {
    const then = new Date(iso);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (then >= startOfToday) return 'Today';
    if (then >= new Date(startOfToday.getTime() - 86400000)) return 'Yesterday';
    return then.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
}
