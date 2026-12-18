import '../css/pwa.css';

/** Shared with floating install FAB and mobile install sheet (Chrome/Edge/Android). */
let deferredInstallPrompt = null;

const OUTBOX_DB = 'smoklyx-outbox';
const OUTBOX_VER = 1;
const OUTBOX_STORE = 'requests';

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

function openOutboxDb() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(OUTBOX_DB, OUTBOX_VER);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => resolve(req.result);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
                db.createObjectStore(OUTBOX_STORE, { keyPath: 'id', autoIncrement: true });
            }
        };
    });
}

async function outboxAdd(url, init) {
    const db = await openOutboxDb();
    const headersObj = {};
    try {
        const h = new Headers(init.headers || {});
        h.forEach((v, k) => {
            headersObj[k] = v;
        });
    } catch (e) {
        /* ignore */
    }
    return new Promise((resolve, reject) => {
        const tx = db.transaction(OUTBOX_STORE, 'readwrite');
        tx.objectStore(OUTBOX_STORE).add({
            url,
            method: init.method || 'POST',
            headers: headersObj,
            body: typeof init.body === 'string' ? init.body : null,
            created: Date.now(),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

async function registerBackgroundSync() {
    try {
        const reg = await navigator.serviceWorker.ready;
        if (reg.sync && reg.sync.register) {
            await reg.sync.register('cigarette-sync');
        }
    } catch (e) {
        /* SyncManager unsupported or denied */
    }
}

async function flushViaServiceWorker() {
    const reg = await navigator.serviceWorker.ready;
    if (reg.active) {
        reg.active.postMessage({ type: 'FLUSH_OUTBOX' });
    }
}

function showPushToast(text) {
    let el = document.getElementById('pwa-push-toast');
    if (!el) {
        el = document.createElement('div');
        el.id = 'pwa-push-toast';
        el.setAttribute('role', 'status');
        document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.add('is-visible');
    window.setTimeout(() => el.classList.remove('is-visible'), 3200);
}

function initOfflineBar() {
    let bar = document.getElementById('pwa-offline-bar');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'pwa-offline-bar';
        bar.setAttribute('role', 'status');
        document.body.appendChild(bar);
    }
    const msg =
        "You're offline, but tracking still works — we'll sync when you're back.";
    bar.textContent = msg;
    function syncBar() {
        if (!navigator.onLine) {
            bar.classList.add('is-visible');
        } else {
            bar.classList.remove('is-visible');
        }
    }
    window.addEventListener('online', () => {
        bar.classList.remove('is-visible');
        flushViaServiceWorker();
    });
    window.addEventListener('offline', syncBar);
    syncBar();
}

function initSplash() {
    const el = document.getElementById('pwa-splash');
    if (!el) return;
    if (sessionStorage.getItem('smoklyx-splash-dismissed')) {
        el.remove();
        return;
    }
    const dismiss = () => {
        sessionStorage.setItem('smoklyx-splash-dismissed', '1');
        el.classList.add('pwa-splash--hide');
        window.setTimeout(() => el.remove(), 520);
    };
    window.addEventListener('load', () => {
        window.setTimeout(dismiss, 550);
    });
}

function isMobileViewport() {
    return typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 1023px)').matches;
}

function isStandalonePwa() {
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
        return true;
    }
    try {
        if (window.matchMedia('(display-mode: fullscreen)').matches) {
            return true;
        }
    } catch {
        /* ignore */
    }
    return window.navigator.standalone === true;
}

function isLikelyIOS() {
    return (
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
}

const MOBILE_PWA_BANNER_LS = 'smoklyx-pwa-mobile-banner-dismiss-until';

function mobilePwaBannerSnoozed() {
    try {
        const raw = localStorage.getItem(MOBILE_PWA_BANNER_LS);
        if (!raw) return false;
        const until = parseInt(raw, 10);
        return Number.isFinite(until) && Date.now() < until;
    } catch {
        return false;
    }
}

function snoozeMobilePwaBanner(days = 10) {
    const ms = days * 86400000;
    const until = Date.now() + ms;
    try {
        localStorage.setItem(MOBILE_PWA_BANNER_LS, String(until));
    } catch {
        /* ignore */
    }
    const el = document.getElementById('pwa-mobile-prompt');
    if (el) {
        el.classList.remove('is-visible');
        window.setTimeout(() => el.remove(), 320);
    }
}

function parsePwaPromptStrings() {
    const el = document.getElementById('smoklyx-pwa-prompt-strings');
    if (!el?.textContent) return null;
    try {
        return JSON.parse(el.textContent);
    } catch {
        return null;
    }
}

async function triggerBrowserInstallPrompt() {
    if (!deferredInstallPrompt) {
        if (isLikelyIOS()) {
            showPushToast(
                parsePwaPromptStrings()?.ios ||
                    'On iPhone: tap Share, then Add to Home Screen.'
            );
        }
        return;
    }
    try {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
    } catch {
        /* ignore */
    }
    deferredInstallPrompt = null;
    document.getElementById('pwa-install-btn')?.classList.remove('is-visible');
}

function initInstallPrompt() {
    // The button is part of the top bar markup; pages without a top bar simply have none.
    const btn = document.getElementById('pwa-install-btn');
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        btn?.classList.add('is-visible');
    });
    btn?.addEventListener('click', () => {
        void triggerBrowserInstallPrompt();
    });
    window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        btn?.classList.remove('is-visible');
        snoozeMobilePwaBanner(365);
    });
}

/**
 * Logged-in mobile: bottom sheet asks to install PWA + enable push (gesture-friendly).
 */
function initMobilePwaPrompt() {
    if (document.body?.dataset?.pwaLoggedIn !== '1') return;
    if (!isMobileViewport() || isStandalonePwa()) return;
    if (mobilePwaBannerSnoozed()) return;
    const strings = parsePwaPromptStrings();
    if (!strings) return;
    if (!('serviceWorker' in navigator)) return;

    const hasVapid = !!getVapidPublicKeyFromMeta();

    const show = () => {
        if (document.getElementById('pwa-mobile-prompt')) return;

        const wrap = document.createElement('div');
        wrap.id = 'pwa-mobile-prompt';
        wrap.className = 'pwa-mobile-prompt';
        wrap.setAttribute('role', 'dialog');
        wrap.setAttribute('aria-modal', 'false');
        wrap.setAttribute('aria-labelledby', 'pwa-mobile-prompt-title');

        wrap.innerHTML = `
            <div class="pwa-mobile-prompt__card">
                <h2 id="pwa-mobile-prompt-title" class="pwa-mobile-prompt__title">${escapeHtml(strings.title || '')}</h2>
                <p class="pwa-mobile-prompt__body">${escapeHtml(strings.body || '')}</p>
                ${isLikelyIOS() && !deferredInstallPrompt ? `<p class="pwa-mobile-prompt__hint">${escapeHtml(strings.ios || '')}</p>` : ''}
                <div class="pwa-mobile-prompt__actions">
                    <button type="button" class="pwa-mobile-prompt__btn pwa-mobile-prompt__btn--primary" id="pwa-mobile-btn-install">${escapeHtml(strings.install || 'Install')}</button>
                    ${hasVapid ? `<button type="button" class="pwa-mobile-prompt__btn pwa-mobile-prompt__btn--secondary" id="pwa-mobile-btn-push">${escapeHtml(strings.push || 'Notifications')}</button>` : ''}
                    <button type="button" class="pwa-mobile-prompt__btn pwa-mobile-prompt__btn--ghost" id="pwa-mobile-btn-later">${escapeHtml(strings.later || 'Later')}</button>
                </div>
            </div>
        `;
        document.body.appendChild(wrap);
        requestAnimationFrame(() => wrap.classList.add('is-visible'));

        wrap.querySelector('#pwa-mobile-btn-install')?.addEventListener('click', () => {
            void triggerBrowserInstallPrompt();
        });
        wrap.querySelector('#pwa-mobile-btn-push')?.addEventListener('click', () => {
            void subscribePush(getVapidPublicKeyFromMeta());
        });
        wrap.querySelector('#pwa-mobile-btn-later')?.addEventListener('click', () => {
            snoozeMobilePwaBanner(10);
        });
    };

    window.setTimeout(show, 2800);
}

function escapeHtml(s) {
    if (!s) return '';
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
}

async function subscribePush(vapidPublicKey) {
    if (!vapidPublicKey || !('Notification' in window) || !('PushManager' in window)) {
        return;
    }
    try {
        const reg = await navigator.serviceWorker.ready;
        let perm = Notification.permission;
        if (perm === 'default') {
            perm = await Notification.requestPermission();
        }
        if (perm !== 'granted') {
            return;
        }
        const key = urlBase64ToUint8Array(vapidPublicKey);
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
            sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: key,
            });
        }
        const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
        const subscribeUrl = document.body?.dataset?.pwaSubscribe;
        if (!subscribeUrl || !csrf) {
            return;
        }
        const payload = sub.toJSON();
        const r = await fetch(subscribeUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-CSRF-TOKEN': csrf,
                'X-Requested-With': 'XMLHttpRequest',
            },
            credentials: 'same-origin',
            body: JSON.stringify(payload),
        });
        if (r.ok) {
            showPushToast('Push notifications enabled for Smokly X');
        } else if (r.status === 503) {
            /* VAPID not configured server-side */
        }
    } catch (e) {
        /* user denied or unsupported */
    }
}

function getVapidPublicKeyFromMeta() {
    const meta = document.querySelector('meta[name="vapid-public-key"]');
    return meta?.getAttribute('content')?.trim() || '';
}

async function showLocalNotification(title, body) {
    if (!('Notification' in window) || Notification.permission !== 'granted') {
        return;
    }
    const iconUrl = new URL('/icon-192.png', window.location.origin).href;
    try {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(title, {
            body,
            icon: iconUrl,
            badge: iconUrl,
            tag: 'smoklyx-reminder',
            renotify: true,
            vibrate: [200, 100, 200],
            data: {
                url: document.body?.dataset?.dashboardUrl || window.location.origin + '/',
            },
        });
    } catch (e) {
        try {
            new Notification(title, { body });
        } catch (e2) {
            /* ignore */
        }
    }
}

function scheduleLoggedInPushSubscribe() {
    if (document.body?.dataset?.pwaLoggedIn !== '1') {
        return;
    }
    const key = getVapidPublicKeyFromMeta();
    if (!key) {
        return;
    }

    const trySub = () => subscribePush(key);

    const onFirstGesture = () => {
        document.removeEventListener('click', onFirstGesture, true);
        document.removeEventListener('touchend', onFirstGesture, true);
        trySub();
    };
    document.addEventListener('click', onFirstGesture, { capture: true });
    document.addEventListener('touchend', onFirstGesture, { capture: true });

    window.setTimeout(trySub, 4000);
    window.setTimeout(trySub, 12000);

    document.addEventListener(
        'visibilitychange',
        () => {
            if (document.visibilityState === 'visible' && Notification.permission === 'granted') {
                window.setTimeout(trySub, 600);
            }
        },
        false
    );
}

/**
 * Try network first; on failure queue for Background Sync (cigarette log, etc.)
 * @returns {Promise<object>} JSON body, or { __queued: true } if stored offline
 */
async function enqueueJsonPost(url, init) {
    if (!navigator.onLine) {
        await outboxAdd(url, init);
        await registerBackgroundSync();
        return { __queued: true };
    }
    try {
        const r = await fetch(url, init);
        const data = await r.json().catch(() => ({}));
        if (!r.ok) {
            return data;
        }
        return data;
    } catch (e) {
        await outboxAdd(url, init);
        await registerBackgroundSync();
        return { __queued: true };
    }
}

function initServiceWorkerMessages() {
    if (!navigator.serviceWorker) return;
    navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'OUTBOX_SYNCED') {
            window.dispatchEvent(
                new CustomEvent('smoklyx:outbox-synced', { detail: { url: e.data.url } })
            );
        }
        if (e.data && e.data.type === 'PUSH_SUBSCRIPTION_EXPIRED') {
            const key = getVapidPublicKeyFromMeta();
            if (key) {
                subscribePush(key);
            }
        }
    });
}

const SMOKLYX_SW_SCRIPT = 'smoklyx-sw.js';

function registerSw() {
    if (!('serviceWorker' in navigator)) {
        return;
    }
    window.addEventListener('load', () => {
        void (async () => {
            try {
                const reg = await navigator.serviceWorker.getRegistration();
                if (reg) {
                    const scriptUrl =
                        reg.active?.scriptURL ||
                        reg.waiting?.scriptURL ||
                        reg.installing?.scriptURL ||
                        '';
                    if (scriptUrl && !scriptUrl.includes(SMOKLYX_SW_SCRIPT)) {
                        await reg.unregister();
                    }
                }
            } catch {
                /* ignore */
            }

            try {
                await navigator.serviceWorker.register(`/${SMOKLYX_SW_SCRIPT}`, {
                    scope: '/',
                    updateViaCache: 'none',
                });
                scheduleLoggedInPushSubscribe();
                initMobilePwaPrompt();
            } catch {
                /* ignore */
            }
        })();
    });
}

window.SmoklyXPWA = {
    enqueueJsonPost,
    subscribePush: () => subscribePush(getVapidPublicKeyFromMeta()),
    showLocalNotification,
};

initSplash();
initOfflineBar();
initInstallPrompt();
initServiceWorkerMessages();
registerSw();
