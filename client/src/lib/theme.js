// Light, dark, or whatever the device is set to. Remembered on this device only.
import { createStore } from './store.js';

const KEY = 'smoklyx-theme';
const CHOICES = ['light', 'dark', 'system'];
const COLOURS = { light: '#F7F7FD', dark: '#0F0F22' };

function saved() {
    try {
        const v = localStorage.getItem(KEY);
        return CHOICES.includes(v) ? v : 'light';
    } catch {
        return 'light';
    }
}

const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const resolve = (choice) => (choice === 'system' ? (media?.matches ? 'dark' : 'light') : choice);

export const themeState = createStore(saved());

function apply(choice) {
    const mode = resolve(choice);
    const root = document.documentElement;
    root.classList.toggle('dark', mode === 'dark');
    root.classList.toggle('light', mode !== 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOURS[mode]);
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', mode);
}

export function setTheme(choice) {
    if (!CHOICES.includes(choice)) return;
    try {
        localStorage.setItem(KEY, choice);
    } catch {
        /* private mode: the choice lasts until the page is closed */
    }
    themeState.set(choice);
    apply(choice);
}

/** Called once, before the first render, so the page never flashes the wrong theme. */
export function initTheme() {
    apply(themeState.get());
    media?.addEventListener?.('change', () => themeState.get() === 'system' && apply('system'));
}

/** Is the page dark right now? Charts read this to pick their colours. */
export const isDark = () => document.documentElement.classList.contains('dark');
