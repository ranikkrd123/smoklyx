/*
 * Smokly X service worker.
 *
 *   - Push: shows what the server sends, even with every tab closed.
 *   - Offline: keeps the app's own files so it opens with no connection, and shows
 *     offline.html when it cannot.
 *   - Background sync: sends cigarette logs that were saved while offline.
 *
 * It never touches /api requests or anything that is not a plain GET, so signing in,
 * logging and every other call go straight to the network as before.
 */
const SHELL_CACHE = 'smoklyx-shell-v7';
const ASSET_CACHE = 'smoklyx-assets-v1';
const KEEP = [SHELL_CACHE, ASSET_CACHE];
const SHELL_URL = '/';
const OFFLINE_URL = '/offline.html';
const STATIC = ['/offline.html', '/manifest.json', '/icon-192.png', '/icon-512.png', '/icons/badge-96.png', '/icons/apple-touch-icon.png', '/icons/logo.png'];
const MAX_ASSETS = 120;

const OUTBOX_DB = 'smoklyx-outbox';
const OUTBOX_STORE = 'requests';
const SYNC_TAG = 'cigarette-sync';
const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' };

// ---- Install and update -------------------------------------------------------

/** The page and every built file it names, so the app can start with no connection. */
async function cacheShell() {
    const res = await fetch(SHELL_URL, { cache: 'reload', credentials: 'same-origin' });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('text/html')) return;
    const html = await res.clone().text();
    await (await caches.open(SHELL_CACHE)).put(SHELL_URL, res);
    const assets = [...new Set(html.match(/\/assets\/[^"'\s)]+/g) || [])];
    const cache = await caches.open(ASSET_CACHE);
    await Promise.all(assets.map((url) => cache.match(url).then((hit) => hit || cache.add(url)).catch(() => {})));
}

self.addEventListener('install', (event) => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(SHELL_CACHE);
            await Promise.all(STATIC.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
            await cacheShell().catch(() => {});
            await self.skipWaiting();
        })(),
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        (async () => {
            const names = await caches.keys();
            await Promise.all(names.filter((n) => n.startsWith('smoklyx-') && !KEEP.includes(n)).map((n) => caches.delete(n)));
            await self.clients.claim();
        })(),
    );
});

// ---- Requests -------------------------------------------------------------------

/** Pages: the network first, so a new version always wins; the saved copy when there is no connection. */
async function pageResponse(request) {
    try {
        const res = await fetch(request);
        // Every address of the app answers with the same page; a file such as offline.html is not that page.
        const isAppPage = !/\.[a-z0-9]+$/i.test(new URL(request.url).pathname);
        if (isAppPage && res.ok && (res.headers.get('content-type') || '').includes('text/html')) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(SHELL_URL, copy)).catch(() => {});
        }
        return res;
    } catch (err) {
        const cache = await caches.open(SHELL_CACHE);
        return (await cache.match(SHELL_URL)) || (await cache.match(OFFLINE_URL)) || Response.error();
    }
}

/** Built files have their contents in their name, so a saved copy is always right. */
async function assetResponse(request) {
    const cache = await caches.open(ASSET_CACHE);
    const hit = await cache.match(request);
    if (hit) return hit;
    const res = await fetch(request);
    if (res.ok) {
        const copy = res.clone();
        cache.put(request, copy).then(() => trimAssets(cache)).catch(() => {});
    }
    return res;
}

async function trimAssets(cache) {
    const keys = await cache.keys();
    // Oldest first: files from builds long gone.
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_ASSETS))) await cache.delete(key);
}

/** Icons and the like: the saved copy at once, refreshed in the background. */
async function staticResponse(request) {
    const cache = await caches.open(SHELL_CACHE);
    const hit = await cache.match(request);
    const fresh = fetch(request)
        .then((res) => {
            if (res.ok) cache.put(request, res.clone()).catch(() => {});
            return res;
        })
        .catch(() => null);
    return hit || (await fresh) || Response.error();
}

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
    if (request.mode === 'navigate') event.respondWith(pageResponse(request));
    else if (url.pathname.startsWith('/assets/')) event.respondWith(assetResponse(request));
    else if (STATIC.includes(url.pathname) || url.pathname.startsWith('/icons/')) event.respondWith(staticResponse(request));
});

// ---- Talking to open pages --------------------------------------------------------

async function windows() {
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true });
}
async function broadcast(message) {
    (await windows()).forEach((client) => client.postMessage(message));
}

// ---- Offline queue ------------------------------------------------------------------

function openOutbox() {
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
function outboxAll(db) {
    return new Promise((resolve, reject) => {
        const q = db.transaction(OUTBOX_STORE, 'readonly').objectStore(OUTBOX_STORE).getAll();
        q.onerror = () => reject(q.error);
        q.onsuccess = () => resolve(q.result || []);
    });
}
function outboxDelete(db, id) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(OUTBOX_STORE, 'readwrite');
        tx.objectStore(OUTBOX_STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

/**
 * Send what is waiting, oldest first. The page runs the same routine; a shared lock keeps
 * the two from overlapping, and every entry carries an id the server uses to ignore a repeat.
 * Throws when the rest should be tried again later, which is what tells the browser to retry.
 */
async function sendOutbox() {
    const db = await openOutbox();
    try {
        for (const item of await outboxAll(db)) {
            let res;
            try {
                res = await fetch(item.url, { method: item.method || 'POST', headers: item.headers || JSON_HEADERS, body: item.body || undefined, credentials: 'same-origin' });
            } catch (err) {
                throw new Error('offline');
            }
            if (res.ok) {
                await outboxDelete(db, item.id);
                await broadcast({ type: 'OUTBOX_SYNCED', url: item.url });
            } else if (res.status === 401) {
                // Signed out: keep everything until the person signs in again.
                await broadcast({ type: 'OUTBOX_AUTH' });
                return;
            } else if (res.status === 408 || res.status === 429 || res.status >= 500) {
                throw new Error('later');
            } else {
                // The server will never accept this one (for example it belongs to another account).
                const data = await res.json().catch(() => ({}));
                await outboxDelete(db, item.id);
                await broadcast({ type: 'OUTBOX_REJECTED', url: item.url, message: data.message || '' });
            }
        }
    } finally {
        db.close();
    }
}

function replayOutbox() {
    const locks = self.navigator && self.navigator.locks;
    return locks ? locks.request('smoklyx-outbox', () => sendOutbox()) : sendOutbox();
}

self.addEventListener('sync', (event) => {
    if (event.tag === SYNC_TAG) event.waitUntil(replayOutbox());
});

// ---- Push ---------------------------------------------------------------------------

self.addEventListener('push', (event) => {
    let p = { title: 'Smokly X', body: '', icon: '/icon-192.png', badge: '/icons/badge-96.png', url: '/notifications', tag: 'sx-system' };
    try {
        if (event.data) p = { ...p, ...event.data.json() };
    } catch (e) {
        try {
            p.body = event.data ? event.data.text() : '';
        } catch (e2) {
            /* an empty push still shows the default text */
        }
    }
    const options = {
        body: p.body,
        icon: p.icon,
        badge: p.badge,
        tag: p.tag || 'sx-system',
        renotify: true,
        silent: !!p.silent,
        timestamp: Date.now(),
        data: { url: p.url || '/notifications', id: p.id || null },
    };
    // A pattern together with "silent" is refused by browsers.
    if (!p.silent && p.vibrate) options.vibrate = [180, 90, 180];
    if (p.id && self.Notification && self.Notification.maxActions > 0) options.actions = [{ action: 'read', title: 'Mark as read' }];

    event.waitUntil(
        (async () => {
            await self.registration.showNotification(p.title || 'Smokly X', options);
            if (typeof p.unread === 'number' && self.navigator.setAppBadge) await self.navigator.setAppBadge(p.unread).catch(() => {});
            await broadcast({ type: 'PUSH_RECEIVED', id: p.id || null });
        })(),
    );
});

function markRead(id) {
    if (!id) return Promise.resolve();
    return fetch(`/api/notifications/${id}/read`, { method: 'POST', headers: JSON_HEADERS, body: '{}', credentials: 'same-origin' })
        .then(() => broadcast({ type: 'PUSH_RECEIVED', id }))
        .catch(() => {});
}

self.addEventListener('notificationclick', (event) => {
    const data = event.notification.data || {};
    event.notification.close();
    if (event.action === 'read') {
        event.waitUntil(markRead(data.id));
        return;
    }
    event.waitUntil(
        (async () => {
            let target;
            try {
                target = new URL(data.url || '/notifications', self.location.origin);
                if (target.origin !== self.location.origin) target = new URL('/notifications', self.location.origin);
            } catch (e) {
                target = new URL('/notifications', self.location.origin);
            }
            const path = target.pathname + target.search + target.hash;
            const open = (await windows()).filter((c) => new URL(c.url).origin === self.location.origin);
            // An open copy of the app is brought forward and moved to the right page without reloading.
            const client = open.find((c) => c.focused) || open[0];
            if (client) {
                await client.focus().catch(() => {});
                client.postMessage({ type: 'NAVIGATE', url: path });
            } else if (self.clients.openWindow) {
                await self.clients.openWindow(target.href);
            }
            await markRead(data.id);
        })(),
    );
});

function keyBytes(base64) {
    const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

/** The browser replaced the subscription on its own: get a new one and tell the server, with no page open. */
self.addEventListener('pushsubscriptionchange', (event) => {
    event.waitUntil(
        (async () => {
            const old = event.oldSubscription || null;
            let fresh = event.newSubscription || null;
            if (!fresh) {
                let key = old && old.options && old.options.applicationServerKey;
                if (!key) {
                    const res = await fetch('/api/push/public-key', { headers: JSON_HEADERS, credentials: 'same-origin' });
                    key = keyBytes((await res.json()).key || '');
                }
                fresh = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
            }
            const res = await fetch('/api/push/resubscribe', {
                method: 'POST',
                headers: JSON_HEADERS,
                credentials: 'same-origin',
                body: JSON.stringify({ old_endpoint: old ? old.endpoint : null, subscription: fresh.toJSON() }),
            });
            if (!res.ok) throw new Error('not saved');
        })().catch(() => broadcast({ type: 'PUSH_SUBSCRIPTION_EXPIRED' })),
    );
});

// ---- Messages from the page ---------------------------------------------------------

self.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.type === 'FLUSH_OUTBOX') {
        event.waitUntil(replayOutbox().catch(() => {}));
    } else if (data.type === 'CACHE_URLS' && Array.isArray(data.urls)) {
        // Files the page has already loaded (they come from the browser's own cache, so this costs nothing).
        event.waitUntil(
            caches.open(ASSET_CACHE).then((cache) =>
                Promise.all(
                    data.urls
                        .filter((u) => typeof u === 'string' && u.startsWith('/assets/'))
                        .map((u) => cache.match(u).then((hit) => hit || cache.add(u)).catch(() => {})),
                ),
            ),
        );
    } else if (data.type === 'REFRESH_SHELL') {
        event.waitUntil(cacheShell().catch(() => {}));
    }
});
