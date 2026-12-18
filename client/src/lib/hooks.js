import { useEffect } from 'react';

/** Put classes on <body> while a layout is on screen. */
export function useBodyClass(classes) {
    useEffect(() => {
        const list = classes.split(/\s+/).filter(Boolean);
        document.body.classList.add(...list);
        return () => document.body.classList.remove(...list);
    }, [classes]);
}

export function useTitle(title) {
    useEffect(() => {
        document.title = title ? `${title} — Smokly X` : 'Smokly X';
    }, [title]);
}

export const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
