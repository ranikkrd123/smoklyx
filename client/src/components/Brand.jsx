import { useId } from 'react';

// The logo: a blue-to-violet rounded square with a pale disc in the middle.
export function BrandMark(props) {
    const id = useId();
    return (
        <svg viewBox="0 0 28 28" aria-hidden="true" focusable="false" {...props}>
            <defs>
                <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#2563EB" />
                    <stop offset="1" stopColor="#7C3AED" />
                </linearGradient>
            </defs>
            <rect width="28" height="28" rx="7" fill={`url(#${id})`} />
            <circle cx="14" cy="14" r="6.2" fill="#E0E1FB" />
        </svg>
    );
}

export default function Brand() {
    return (
        <span className="brand-wordmark">
            <BrandMark className="brand-wordmark__mark" />
            <span>
                Smokly <span className="brand-wordmark__accent">X</span>
            </span>
        </span>
    );
}
