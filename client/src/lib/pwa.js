// Install prompt, push notifications and the offline queue for cigarette logs.
import { api, JSON_HEADERS } from './api.js';
import { createStore } from './store.js';

const OUTBOX_DB = 'smoklyx-outbox';
const OUTBOX_STORE = 'requests';
const SYNC_TAG = 'cigarette-sync';
const SW_SCRIPT = 'smoklyx-sw.js';
const BANNER_SNOOZE_KEY = 'smoklyx-pwa-mobile-banner-dismiss-until';
const PUSH_OPT_OUT_KEY = 'smoklyx-push-off';

/**
 * What the interface needs to know.
 *   pending  cigarette logs saved on this device and not yet sent
 *   syncing  they are being sent right now
 */
export const pwaState = createStore({
    canInstall: false,
    online: typeof navigator === 'undefined' ? true : navigator.onLine,
    toast: null,
    swReady: false,
    pending: 0,
    syncing: false,
    justSynced: false,
});
const patch = (p) => pwaState.set((s) => ({ ...s, ...p }));

let deferredInstallPrompt = null;
let vapidKey = null;
let toastTimer = null;

export function showToast(text) {
    patch({ toast: text });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => patch({ toast: null }), 3200);
}

export const isMobileViewport = () => window.matchMedia?.('(max-width: 1023px)').matches ?? false;
export function isStandalone() {
    try {
        if (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches) return true;
    } catch {
        /* older browsers */
    }
    return window.navigator.standalone === true;
}
export const isLikelyIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const hasDeferredInstall = () => !!deferredInstallPrompt;

export const IOS_HINT = 'On iPhone or iPad: tap Share, then “Add to Home Screen”.';

/** Which set of install steps fits this browser. */
export function installMode() {
    if (isStandalone()) return 'installed';
    if (deferredInstallPrompt) return 'prompt';
    if (isLikelyIOS()) return 'ios';
    const ua = navigator.userAgent;
    if (/Android/i.test(ua)) return /Firefox/i.test(ua) ? 'android-firefox' : 'android';
    if (/Firefox/i.test(ua)) return 'unsupported';
    if (/Safari/i.test(ua) && !/Chrome|Chromium|Edg/i.test(ua)) return 'mac-safari';
    return 'desktop';
}

/** Shows the browser's own install dialog. Only ever called from a tap: the app never opens it by itself. */
export async function promptInstall() {
    if (!deferredInstallPrompt) {
        if (isLikelyIOS()) showToast(IOS_HINT);
        return false;
    }
    let accepted = false;
    try {
        deferredInstallPrompt.prompt();
        accepted = (await deferredInstallPrompt.userChoice)?.outcome === 'accepted';
    } catch {
        /* dismissed */
    }
    deferredInstallPrompt = null;
    patch({ canInstall: false });
    return accepted;
}

export function bannerSnoozed() {
    try {
        const until = parseInt(localStorage.getItem(BANNER_SNOOZE_KEY) || '', 10);
        return Number.isFinite(until) && Date.now() < until;
    } catch {
        return false;
    }
}
export function snoozeBanner(days = 10) {
    try {
        localStorage.setItem(BANNER_SNOOZE_KEY, String(Date.now() + days * 86400000));
    } catch {
        /* private mode */
    }
}

// ---- Push -------------------------------------------------------------------

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from([...window.atob(base64)].map((c) => c.charCodeAt(0)));
}

/** The server's public push key, or '' when push is not set up. Asked for once. */
export async function getVapidKey() {
    if (vapidKey) return vapidKey;
    try {
        vapidKey = (await api.get('/api/push/public-key')).key || '';
    } catch {
        return '';
    }
    return vapidKey;
}

/**
 * Can this browser receive push at all?
 *   ok           yes
 *   ios-install  an iPhone or iPad: only after the app is added to the Home Screen
 *   insecure     the page is not on HTTPS
 *   unsupported  the browser has no push
 */
export function pushSupport() {
    if (typeof window === 'undefined') return 'unsupported';
    if (!window.isSecureContext) return 'insecure';
    if (!('serviceWorker' in navigator)) return 'unsupported';
    if (!('PushManager' in window) || !('Notification' in window)) return isLikelyIOS() && !isStandalone() ? 'ios-install' : 'unsupported';
    return 'ok';
}

/** "Chrome on Android (installed app)": how a device is named in the list in settings. */
export function deviceName() {
    const ua = navigator.userAgent;
    const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    const system = /iPhone/.test(ua) ? 'iPhone' : isLikelyIOS() ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'device';
    return `${browser} on ${system}${isStandalone() ? ' (installed app)' : ''}`;
}

const deviceTimeZone = () => {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
    } catch {
        return null;
    }
};

const optedOut = () => {
    try {
        return localStorage.getItem(PUSH_OPT_OUT_KEY) === '1';
    } catch {
        return false;
    }
};
const setOptedOut = (off) => {
    try {
        if (off) localStorage.setItem(PUSH_OPT_OUT_KEY, '1');
        else localStorage.removeItem(PUSH_OPT_OUT_KEY);
    } catch {
        /* private mode */
    }
};

async function currentSubscription() {
    if (pushSupport() !== 'ok') return null;
    try {
        const reg = await navigator.serviceWorker.ready;
        return await reg.pushManager.getSubscription();
    } catch {
        return null;
    }
}

/** Where this device stands: { support, permission, subscribed, endpoint, configured }. */
export async function pushStatus() {
    const support = pushSupport();
    const configured = !!(await getVapidKey());
    if (support !== 'ok') return { support, permission: 'default', subscribed: false, endpoint: null, configured };
    const sub = pwaState.get().swReady ? await currentSubscription() : null;
    return { support, permission: Notification.permission, subscribed: !!sub && !optedOut(), endpoint: sub?.endpoint ?? null, configured };
}

const sameKey = (a, b) => {
    if (!a || !b) return false;
    const x = new Uint8Array(a);
    return x.length === b.length && x.every((v, i) => v === b[i]);
};

/**
 * Turn push on for this device.
 *   ask: true   may show the browser's permission question (call it from a tap)
 *   ask: false  only refreshes a subscription the person already allowed
 * Resolves to { ok, reason } where reason is one of:
 * unsupported, ios-install, insecure, not-configured, denied, dismissed, failed.
 */
export function subscribePush(options) {
    // One at a time: two overlapping calls could each create a subscription and leave a stray one behind.
    const next = pushQueue.then(() => doSubscribe(options));
    pushQueue = next.catch(() => {});
    return next;
}

let pushQueue = Promise.resolve();
async function doSubscribe({ ask = true, quiet = false } = {}) {
    const support = pushSupport();
    if (support !== 'ok') return { ok: false, reason: support };
    const key = await getVapidKey();
    if (!key) return { ok: false, reason: 'not-configured' };
    try {
        let perm = Notification.permission;
        if (perm === 'default' && ask) perm = await Notification.requestPermission();
        if (perm === 'denied') return { ok: false, reason: 'denied' };
        if (perm !== 'granted') return { ok: false, reason: 'dismissed' };

        const reg = await navigator.serviceWorker.ready;
        const serverKey = urlBase64ToUint8Array(key);
        let sub = await reg.pushManager.getSubscription();
        // Made with keys the server no longer uses: it would never receive anything.
        if (sub && sub.options?.applicationServerKey && !sameKey(sub.options.applicationServerKey, serverKey)) {
            await sub.unsubscribe().catch(() => {});
            sub = null;
        }
        if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey });
        await api.post('/api/push/subscribe', { ...sub.toJSON(), device_name: deviceName(), timezone: deviceTimeZone() });
        setOptedOut(false);
        if (!quiet) showToast('Notifications are on for this device');
        return { ok: true, endpoint: sub.endpoint };
    } catch (err) {
        return { ok: false, reason: 'failed', message: err?.message || '' };
    }
}

/** Turn push off for this device only. Other devices keep receiving. */
export async function unsubscribePush({ remember = true } = {}) {
    const sub = await currentSubscription();
    if (remember) setOptedOut(true);
    if (!sub) return true;
    const { endpoint } = sub;
    await sub.unsubscribe().catch(() => {});
    try {
        await api.delete('/api/push/subscription', { endpoint });
    } catch {
        /* signed out or offline: the server drops the dead subscription at its next send */
    }
    return true;
}

/** On start-up: if this person allowed notifications here before, make sure the server still has the subscription. */
export function resyncPush() {
    if (pushSupport() !== 'ok' || Notification.permission !== 'granted' || optedOut()) return;
    subscribePush({ ask: false, quiet: true });
}

export async function showLocalNotification(title, body) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const icon = new URL('/icon-192.png', window.location.origin).href;
    try {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(title, { body, icon, badge: new URL('/icons/badge-96.png', window.location.origin).href, tag: 'sx-limit', renotify: true, data: { url: '/dashboard' } });
    } catch {
        try {
            new Notification(title, { body });
        } catch {
            /* notifications unavailable */
        }
    }
}

// ---- Offline queue ----------------------------------------------------------
//
// A cigarette logged with no connection is kept on the device and sent later, in order.
// Three things make that safe:
//   - each tap gets an id here, and the server ignores an id it has already saved, so
//     an entry that is sent twice (by this page and by the service worker) counts once;
//   - each entry carries the time of the tap, so it lands at the right place in the day;
//   - each entry is marked with the account it was saved for.
// Where the browser has Background Sync, the service worker sends the queue even after the
// app is closed. Everywhere else this page sends it: on start-up, when the connection
// returns, when the app comes back into view, and every half minute while anything waits.

let queueOwner = null;
/** Called when the signed-in account changes. */
export function setQueueOwner(userId) {
    queueOwner = userId ?? null;
}

const canQueue = () => typeof indexedDB !== 'undefined';

function uuid() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    const b = window.crypto.getRandomValues(new Uint8Array(16));
    return [...b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

function openOutboxDb() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(OUTBOX_DB, 1);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => resolve(req.result);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(OUTBOX_STORE)) db.createObjectStore(OUTBOX_STORE, { keyPath: 'id', autoIncrement: true });
        };
    });
}

const run = (db, mode, fn) =>
    new Promise((resolve, reject) => {
        const tx = db.transaction(OUTBOX_STORE, mode);
        const req = fn(tx.objectStore(OUTBOX_STORE));
        tx.oncomplete = () => resolve(req?.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });

async function withOutbox(fn) {
    const db = await openOutboxDb();
    try {
        return await fn(db);
    } finally {
        db.close();
    }
}

/** How many logs are waiting. Also updates the number the interface shows. */
export async function refreshPending() {
    if (!canQueue()) return 0;
    try {
        const n = (await withOutbox((db) => run(db, 'readonly', (store) => store.count()))) || 0;
        if (pwaState.get().pending !== n) patch({ pending: n });
        return n;
    } catch {
        return pwaState.get().pending;
    }
}

async function outboxAdd(url, body) {
    await withOutbox((db) => run(db, 'readwrite', (store) => store.add({ url, method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body), created: Date.now() })));
    await refreshPending();
    try {
        const reg = await navigator.serviceWorker?.ready;
        if (reg?.sync?.register) await reg.sync.register(SYNC_TAG);
    } catch {
        /* no Background Sync here: this page sends the queue instead */
    }
    scheduleRetry();
}

let flushing = false;
let retryTimer = null;

function scheduleRetry() {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
        if (pwaState.get().pending > 0) flushOutbox();
    }, 30000);
}

/** One pass over the queue, oldest first. Stops at the first entry that has to wait. */
async function sendQueue() {
    const summary = { sent: 0, rejected: 0, message: '' };
    await withOutbox(async (db) => {
        const items = (await run(db, 'readonly', (store) => store.getAll())) || [];
        for (const item of items) {
            let res;
            try {
                res = await fetch(item.url, { method: item.method || 'POST', headers: item.headers || JSON_HEADERS, body: item.body, credentials: 'same-origin' });
            } catch {
                return; // still offline
            }
            if (res.ok) {
                await run(db, 'readwrite', (store) => store.delete(item.id));
                summary.sent += 1;
                window.dispatchEvent(new CustomEvent('smoklyx:outbox-synced', { detail: { url: item.url } }));
            } else if (res.status === 401 || res.status === 408 || res.status === 429 || res.status >= 500) {
                return; // signed out, or the server is busy: keep it and try again later
            } else {
                // Refused for good (it was saved for another account, say). Keeping it would block the rest.
                const data = await res.json().catch(() => ({}));
                await run(db, 'readwrite', (store) => store.delete(item.id));
                summary.rejected += 1;
                summary.message = data.message || summary.message;
            }
        }
    });
    return summary;
}

export async function flushOutbox() {
    if (flushing || !canQueue() || !navigator.onLine) return;
    if ((await refreshPending()) === 0) return;
    flushing = true;
    patch({ syncing: true });
    let summary = null;
    try {
        // The same lock the service worker takes, so the two never send the queue at the same time.
        summary = navigator.locks?.request ? await navigator.locks.request('smoklyx-outbox', sendQueue) : await sendQueue();
    } catch {
        /* storage unavailable */
    } finally {
        flushing = false;
        const left = await refreshPending();
        patch({ syncing: false });
        if (summary?.sent) announceSynced(summary.sent);
        if (summary?.rejected) showToast(summary.message || 'One saved entry could not be added.');
        if (left > 0) scheduleRetry();
    }
}

let syncedTimer = null;
function announceSynced(count) {
    patch({ justSynced: true });
    showToast(count === 1 ? 'Your offline log is synced' : `${count} offline logs are synced`);
    clearTimeout(syncedTimer);
    syncedTimer = setTimeout(() => patch({ justSynced: false }), 4000);
}

/**
 * Log something that must not be lost: with no connection the request is kept on the
 * device and sent later. Resolves to { __queued: true } when that happens.
 */
export async function postOrQueue(url, body) {
    const entry = { ...body, client_id: uuid(), occurred_at: new Date().toISOString() };
    const queue = async () => {
        await outboxAdd(url, queueOwner ? { ...entry, queued_for: queueOwner } : entry);
        return { __queued: true };
    };
    if (!navigator.onLine && canQueue()) return queue();
    try {
        return await api.post(url, entry);
    } catch (err) {
        // No answer at all. If the server did save it, the id makes the later resend harmless.
        if (err.status === 0 && canQueue()) return queue();
        throw err;
    }
}

// ---- Start-up ---------------------------------------------------------------

/** Tell the service worker which built files this page has loaded, so they are kept for offline use. */
function rememberLoadedFiles() {
    try {
        const urls = performance
            .getEntriesByType('resource')
            .map((e) => new URL(e.name, window.location.origin))
            .filter((u) => u.origin === window.location.origin && u.pathname.startsWith('/assets/'))
            .map((u) => u.pathname);
        if (urls.length) navigator.serviceWorker.controller?.postMessage({ type: 'CACHE_URLS', urls: [...new Set(urls)] });
    } catch {
        /* not essential */
    }
}

let started = false;
export function initPwa() {
    if (started || typeof window === 'undefined') return;
    started = true;

    window.addEventListener('beforeinstallprompt', (e) => {
        // Held back: the app offers its own "Install" button and never opens the dialog unasked.
        e.preventDefault();
        deferredInstallPrompt = e;
        patch({ canInstall: true });
    });
    window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        patch({ canInstall: false });
        snoozeBanner(365);
    });
    window.addEventListener('online', () => {
        patch({ online: true });
        flushOutbox();
    });
    window.addEventListener('offline', () => patch({ online: false }));
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') flushOutbox();
        else rememberLoadedFiles();
    });

    refreshPending().then((n) => n > 0 && flushOutbox());

    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.addEventListener('message', (e) => {
        const type = e.data?.type;
        if (type === 'OUTBOX_SYNCED') {
            window.dispatchEvent(new CustomEvent('smoklyx:outbox-synced', { detail: { url: e.data.url } }));
            refreshPending().then((left) => left === 0 && announceSynced(1));
        } else if (type === 'OUTBOX_REJECTED') {
            refreshPending();
            showToast(e.data.message || 'One saved entry could not be added.');
        } else if (type === 'PUSH_SUBSCRIPTION_EXPIRED') {
            resyncPush();
        } else if (type === 'PUSH_RECEIVED') {
            window.dispatchEvent(new CustomEvent('smoklyx:push'));
        } else if (type === 'NAVIGATE' && typeof e.data.url === 'string') {
            window.dispatchEvent(new CustomEvent('smoklyx:navigate', { detail: { url: e.data.url } }));
        }
    });

    const register = async () => {
        try {
            // An older worker from a different build would keep serving stale pages.
            const reg = await navigator.serviceWorker.getRegistration();
            const scriptUrl = reg?.active?.scriptURL || reg?.waiting?.scriptURL || reg?.installing?.scriptURL || '';
            if (reg && scriptUrl && !scriptUrl.includes(SW_SCRIPT)) await reg.unregister();
            await navigator.serviceWorker.register(`/${SW_SCRIPT}`, { scope: '/', updateViaCache: 'none' });
            await navigator.serviceWorker.ready;
            patch({ swReady: true });
            setTimeout(rememberLoadedFiles, 6000);
        } catch {
            /* service workers need HTTPS or localhost */
        }
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);
}
