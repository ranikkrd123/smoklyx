import { createContext, useContext, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { prefersReducedMotion } from '../../lib/hooks.js';

/** Everything the dashboard's sections share: the live numbers and the ways to change them. */
export const DashContext = createContext(null);
export const useDash = () => useContext(DashContext);

// ---- Sound ------------------------------------------------------------------

let audioCtx = null;
export function getAudioContext() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx || audioCtx.state === 'closed') audioCtx = new Ctx();
    return audioCtx;
}

/** Phones keep audio suspended until a tap; run `fn` once the context is usable. */
function withAudio(fn) {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
        if (ctx.state === 'suspended') ctx.resume().then(() => fn(ctx)).catch(() => {});
        else fn(ctx);
    } catch {
        /* sound is optional */
    }
}

function tone(frequency, seconds) {
    withAudio((ctx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        osc.start();
        osc.stop(ctx.currentTime + seconds);
    });
}

export const playBeep = () => tone(880, 0.15);
export const playChime = () => tone(523.25, 0.22);

// ---- Time and labels --------------------------------------------------------

export function formatHMS(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds));
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(Math.floor(sec / 3600))}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
}

export function formatTargetGap(totalMinutes) {
    const n = parseInt(totalMinutes, 10);
    if (!n || n < 1) return '—';
    const h = Math.floor(n / 60);
    const m = n % 60;
    if (h > 0) return `${h}h${m > 0 ? ` ${m}m` : ''}`;
    return `${m}m`;
}

export function lockTimeMs(iso) {
    if (!iso) return 0;
    const t = new Date(iso).getTime();
    return Number.isFinite(t) ? t : 0;
}

function lockRemaining(iso) {
    const ms = lockTimeMs(iso) - Date.now();
    if (ms <= 0) return 'very soon';
    const mins = Math.max(1, Math.ceil(ms / 60000));
    const minutes = (n) => (n === 1 ? '1 minute' : `${n} minutes`);
    if (mins < 60) return minutes(mins);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const hours = h === 1 ? '1 hour' : `${h} hours`;
    return m === 0 ? hours : `${hours} ${minutes(m)}`;
}

/** Why logging is switched off right now, in a sentence. */
export function lockReason(d, panicOn, focusOn) {
    const parts = [];
    if (panicOn) parts.push(`Quit Now is active — logging stays off for about ${lockRemaining(d.panic_locked_until)}.`);
    if (focusOn) parts.push(`Focus mode is on — logging stays off for about ${lockRemaining(d.focus_locked_until)}.`);
    return parts.length ? parts.join(' ') : 'Logging is paused. Try again in a moment.';
}

export const rupees = (n, decimals = 2) => `₹${Number(n || 0).toFixed(decimals)}`;
export const rupeesGrouped = (n) => `₹${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

// ---- Small building blocks --------------------------------------------------

/** The current time, refreshed every `ms` while `active`. */
export function useNow(active = true, ms = 1000) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!active) return undefined;
        setNow(Date.now());
        const t = setInterval(() => setNow(Date.now()), ms);
        return () => clearInterval(t);
    }, [active, ms]);
    return now;
}

/** A field the person can edit that falls back in line whenever the saved value changes. */
export function useSynced(serverValue) {
    const [value, setValue] = useState(serverValue);
    useEffect(() => setValue(serverValue), [serverValue]);
    return [value, setValue];
}

/** A whole number that counts up or down to its new value. */
export function AnimatedNumber({ value, id }) {
    const ref = useRef(null);
    const shown = useRef(Number(value) || 0);
    useEffect(() => {
        const el = ref.current;
        const to = Number(value) || 0;
        if (!el) return undefined;
        if (prefersReducedMotion() || shown.current === to) {
            shown.current = to;
            el.textContent = String(to);
            return undefined;
        }
        const obj = { v: shown.current };
        const tween = gsap.to(obj, {
            v: to,
            duration: 0.6,
            ease: 'power2.out',
            onUpdate: () => {
                shown.current = obj.v;
                el.textContent = String(Math.round(obj.v));
            },
        });
        return () => tween.kill();
    }, [value]);
    return <span id={id} ref={ref}>{Number(value) || 0}</span>;
}

/** A progress bar fill that grows from empty on arrival and glides to later values. */
export function Fill({ id, pct, tone = 'safe', className = 'premium-progress-fill', duration = 0.5 }) {
    const [width, setWidth] = useState(0);
    const target = Math.min(100, Math.max(0, Number(pct) || 0));
    useEffect(() => {
        const frame = requestAnimationFrame(() => setWidth(target));
        return () => cancelAnimationFrame(frame);
    }, [target]);
    return <div id={id} className={`${className} ${tone}`.trim()} style={{ width: `${width}%`, transition: `width ${duration}s cubic-bezier(0.22, 1, 0.36, 1)` }} />;
}

/** Card heading with its icon. */
export function CardHead({ children, aside, wrap }) {
    return (
        <div className={`dash-card__head${wrap ? ' dash-card__head--wrap' : ''}`}>
            {children}
            {aside}
        </div>
    );
}
