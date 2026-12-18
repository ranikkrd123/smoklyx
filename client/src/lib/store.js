import { useSyncExternalStore } from 'react';

/** A tiny shared value with subscribers: enough for the few things two distant components both need. */
export function createStore(initial) {
    let state = initial;
    const listeners = new Set();
    return {
        get: () => state,
        set(next) {
            state = typeof next === 'function' ? next(state) : next;
            listeners.forEach((l) => l());
        },
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
    };
}

export const useStore = (store) => useSyncExternalStore(store.subscribe, store.get, store.get);

/**
 * The dashboard's quick actions. The top bar and the bottom bar show "Log" and
 * "Pause" buttons, but the dashboard page owns what they do; it registers here.
 */
export const dashActions = createStore({ active: false, smokeLocked: false, openSmoke: null, startPanic: null, openMind: null });

/** A one-line notice shown at the top of the next page (e.g. "User created."). */
export const flash = createStore(null);

/**
 * Show a short notice at the top of a page. `path` is the page it belongs to:
 * pass the page you are about to move to, or leave it out for the current one.
 */
export function showFlash(text, { path = window.location.pathname, error = false } = {}) {
    flash.set({ text: String(text ?? ''), error, path });
}

