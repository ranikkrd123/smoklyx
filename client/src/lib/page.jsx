import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { api } from './api.js';
import { prefersReducedMotion } from './hooks.js';

/** Load a page's data. Returns { data, error, reload, setData }. */
export function usePageData(url) {
    const [state, setState] = useState({ data: null, error: null });
    const load = useCallback(() => {
        let cancelled = false;
        api.get(url)
            .then((data) => !cancelled && setState({ data, error: null }))
            .catch((err) => !cancelled && setState({ data: null, error: err }));
        return () => {
            cancelled = true;
        };
    }, [url]);
    useEffect(() => load(), [load]);
    const setData = useCallback((next) => setState((s) => ({ ...s, data: typeof next === 'function' ? next(s.data) : next })), []);
    return { ...state, reload: load, setData };
}

/** What a page shows while its data is on the way, or if it could not be loaded. */
export function PageState({ error }) {
    if (error) {
        return (
            <div className="sx-flash sx-flash--error" role="alert">
                {error.status === 403 ? 'You do not have access to this page.' : error.status === 404 ? 'That page could not be found.' : error.message}
            </div>
        );
    }
    return <p className="text-on-glass-muted" role="status" aria-live="polite">Loading…</p>;
}

/** A soft staggered rise for a page's top-level blocks, played once when they first appear. */
export function useEnter(ready, selector = ':scope > *', vars = {}) {
    const ref = useRef(null);
    useEffect(() => {
        if (!ready || !ref.current || prefersReducedMotion()) return undefined;
        const targets = ref.current.querySelectorAll(selector);
        if (!targets.length) return undefined;
        const tween = gsap.from(targets, { opacity: 0, y: 20, stagger: 0.07, duration: 0.5, ease: 'power2.out', clearProps: 'opacity,transform', ...vars });
        return () => tween.kill();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready]);
    return ref;
}

export const money = (n, decimals = 2) => `₹${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '2026-12-18' -> 'Dec 18' */
export const monthDay = (date) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`;
