/* Smokly X — push, background sync, precache only (no fetch handler: avoids breaking POST /api/*) */
const CACHE_STATIC = 'smoklyx-core-v4';
const OFFLINE_URL = '/offline.html';

const OUTBOX_DB = 'smoklyx-outbox';
const OUTBOX_VER = 1;
const OUTBOX_STORE = 'requests';

const PRECACHE = ['/', '/offline.html', '/manifest.json', '/icon-192.png', '/icon-512.png'];

let replayingOutbox = false;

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

function outboxGetAll(db) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(OUTBOX_STORE, 'readonly');
        const q = tx.objectStore(OUTBOX_STORE).getAll();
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

async function replayOutbox() {
    if (replayingOutbox) return;
    replayingOutbox = true;
    try {
        const db = await openOutboxDb();
        const items = await outboxGetAll(db);
        for (const item of items) {
            try {
                const r = await fetch(item.url, {
                    method: item.method || 'POST',
                    headers: item.headers || {},
                    body: item.body || undefined,
                    credentials: 'include',
                });
                if (r.ok) {
                    await outboxDelete(db, item.id);
                    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
                    clients.forEach((c) =>
                        c.postMessage({ type: 'OUTBOX_SYNCED', url: item.url })
                    );
                }
            } catch (e) {
                /* keep in outbox */
            }
        }
    } finally {
        replayingOutbox = false;
    }
}

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(CACHE_STATIC)
            .then((cache) =>
                Promise.all(
                    PRECACHE.map((path) =>
                        cache.add(new Request(path, { cache: 'reload' })).catch(() => {})
                    )
                )
            )
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(keys.filter((k) => k !== CACHE_STATIC).map((k) => caches.delete(k)))
            )
            .then(() => self.clients.claim())
    );
});

/* Intentionally no "fetch" listener — page fetch() goes straight to the network (fixes API POST + DevTools). */

function absAssetUrl(path) {
    try {
        return new URL(path || '/icon-192.png', self.location.origin).href;
    } catch (e) {
        return self.location.origin + '/icon-192.png';
    }
}

self.addEventListener('push', (event) => {
    let payload = {
        title: 'Smokly X',
        body: '',
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        url: '/',
        tag: 'smoklyx-push',
    };
    try {
        if (event.data) {
            const j = event.data.json();
            payload = { ...payload, ...j };
        }
    } catch (e) {
        try {
            payload.body = event.data ? event.data.text() : '';
        } catch (e2) {
            payload.body = 'Smokly X';
        }
    }
    const icon = absAssetUrl(payload.icon);
    const badge = absAssetUrl(payload.badge);
    const openUrl = payload.url ? absAssetUrl(payload.url) : self.location.origin + '/';
    event.waitUntil(
        self.registration.showNotification(payload.title, {
            body: payload.body,
            icon,
            badge,
            tag: payload.tag || 'smoklyx-push',
            renotify: true,
            vibrate: [200, 100, 200],
            data: { url: openUrl },
            requireInteraction: false,
        })
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const raw = event.notification.data && event.notification.data.url;
    const target =
        typeof raw === 'string' && raw.length > 0 ? raw : self.location.origin + '/';
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            const sameOrigin = clientList.filter(
                (c) => new URL(c.url).origin === self.location.origin
            );
            for (const client of sameOrigin) {
                if ('navigate' in client && typeof client.navigate === 'function') {
                    return client
                        .navigate(target)
                        .then((c) => (c && c.focus ? c.focus() : undefined))
                        .catch(() => client.focus());
                }
            }
            for (const client of sameOrigin) {
                if ('focus' in client) {
                    return client.focus();
                }
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow(target);
            }
        })
    );
});

self.addEventListener('pushsubscriptionchange', (event) => {
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
            clients.forEach((c) => c.postMessage({ type: 'PUSH_SUBSCRIPTION_EXPIRED' }));
        })
    );
});

self.addEventListener('sync', (event) => {
    if (event.tag === 'cigarette-sync') {
        event.waitUntil(replayOutbox());
    }
});

self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'FLUSH_OUTBOX') {
        event.waitUntil(replayOutbox());
    }
});
