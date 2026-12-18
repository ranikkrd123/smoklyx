// Install prompt, push notifications and the offline queue for cigarette logs.
import { api, JSON_HEADERS } from './api.js';
import { createStore } from './store.js';

const OUTBOX_DB = 'smoklyx-outbox';
const OUTBOX_STORE = 'requests';
const SW_SCRIPT = 'smoklyx-sw.js';
const BANNER_SNOOZE_KEY = 'smoklyx-pwa-mobile-banner-dismiss-until';

/** What the interface needs to know: can we offer install, is the device online, is there a toast. */
export const pwaState = createStore({ canInstall: false, online: typeof navigator === 'undefined' ? true : navigator.onLine, toast: null, swReady: false });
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

export async function promptInstall() {
    if (!deferredInstallPrompt) {
        if (isLikelyIOS()) showToast(IOS_HINT);
        return;
    }
    try {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
    } catch {
        /* dismissed */
    }
    deferredInstallPrompt = null;
    patch({ canInstall: false });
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
    if (vapidKey !== null) return vapidKey;
    try {
        vapidKey = (await api.get('/api/push/public-key')).key || '';
    } catch {
        vapidKey = '';
    }
    return vapidKey;
}

export async function subscribePush() {
    const key = await getVapidKey();
    if (!key || !('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) return;
    try {
        const reg = await navigator.serviceWorker.ready;
        let perm = Notification.permission;
        if (perm === 'default') perm = await Notification.requestPermission();
        if (perm !== 'granted') return;
        let sub = await reg.pushManager.getSubscription();
        if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
        await api.post('/api/subscribe', sub.toJSON());
        showToast('Push notifications enabled for Smokly X');
    } catch {
        /* permission refused or push unavailable */
    }
}

export async function showLocalNotification(title, body) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const icon = new URL('/icon-192.png', window.location.origin).href;
    try {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(title, { body, icon, badge: icon, tag: 'smoklyx-reminder', renotify: true, vibrate: [200, 100, 200], data: { url: `${window.location.origin}/dashboard` } });
    } catch {
        try {
            new Notification(title, { body });
        } catch {
            /* notifications unavailable */
        }
    }
}

// ---- Offline queue ----------------------------------------------------------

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

async function outboxAdd(url, body) {
    const db = await openOutboxDb();
    await new Promise((resolve, reject) => {
        const tx = db.transaction(OUTBOX_STORE, 'readwrite');
        tx.objectStore(OUTBOX_STORE).add({ url, method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body), created: Date.now() });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
    try {
        const reg = await navigator.serviceWorker.ready;
        if (reg.sync?.register) await reg.sync.register('cigarette-sync');
    } catch {
        /* background sync not supported: the queue is flushed when the page comes back online */
    }
}

async function flushOutbox() {
    try {
        const reg = await navigator.serviceWorker.ready;
        reg.active?.postMessage({ type: 'FLUSH_OUTBOX' });
    } catch {
        /* no service worker */
    }
}

const canQueue = () => 'serviceWorker' in navigator && 'indexedDB' in window && pwaState.get().swReady;

/**
 * POST that survives being offline: with no connection the request is kept on the
 * device and sent later. Resolves to { __queued: true } when that happens.
 */
export async function postOrQueue(url, body) {
    if (!navigator.onLine && canQueue()) {
        await outboxAdd(url, body);
        return { __queued: true };
    }
    try {
        return await api.post(url, body);
    } catch (err) {
        if (err.status === 0 && canQueue()) {
            await outboxAdd(url, body);
            return { __queued: true };
        }
        throw err;
    }
}

// ---- Start-up ---------------------------------------------------------------

let started = false;
export function initPwa() {
    if (started || typeof window === 'undefined') return;
    started = true;

    window.addEventListener('beforeinstallprompt', (e) => {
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

    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data?.type === 'OUTBOX_SYNCED') window.dispatchEvent(new CustomEvent('smoklyx:outbox-synced', { detail: { url: e.data.url } }));
        if (e.data?.type === 'PUSH_SUBSCRIPTION_EXPIRED') subscribePush();
    });

    const register = async () => {
        try {
            // An older worker from a different build would keep serving stale pages.
            const reg = await navigator.serviceWorker.getRegistration();
            const scriptUrl = reg?.active?.scriptURL || reg?.waiting?.scriptURL || reg?.installing?.scriptURL || '';
            if (reg && scriptUrl && !scriptUrl.includes(SW_SCRIPT)) await reg.unregister();
            await navigator.serviceWorker.register(`/${SW_SCRIPT}`, { scope: '/', updateViaCache: 'none' });
            patch({ swReady: true });
        } catch {
            /* service workers need HTTPS or localhost */
        }
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);
}
