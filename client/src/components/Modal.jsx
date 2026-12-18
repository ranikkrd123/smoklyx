import { useEffect, useRef } from 'react';
import gsap from 'gsap';

/**
 * A centred dialog over a dimmed page. `overlayClass` carries the stacking level
 * and backdrop (e.g. "z-[70] p-4 bg-black/50"); the children are the card itself.
 */
export default function Modal({ open, onClose, overlayClass = 'z-[70] p-4 bg-black/50', className = '', id, labelledBy, children, pop = true }) {
    const ref = useRef(null);
    // Kept in a ref so a new function on every render does not replay the entrance.
    const close = useRef(onClose);
    close.current = onClose;

    useEffect(() => {
        if (!open) return undefined;
        const card = ref.current?.querySelector('.modal-glass');
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (pop && card && !reduce) gsap.fromTo(card, { scale: 0.9, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.32, ease: 'back.out(1.4)' });
        const onKey = (e) => {
            if (e.key === 'Escape') close.current?.();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, pop]);

    if (!open) return null;
    return (
        <div ref={ref} id={id} className={`fixed inset-0 flex items-center justify-center ${overlayClass} ${className}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
            {children}
        </div>
    );
}
