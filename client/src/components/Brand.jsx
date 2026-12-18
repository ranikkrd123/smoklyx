export function BrandMark(props) {
    return (
        <svg viewBox="0 0 28 28" aria-hidden="true" focusable="false" {...props}>
            <circle cx="14" cy="14" r="14" fill="currentColor" />
            <path d="M8 20c0-7.6 4.6-12 12-12 0 7.400-4.400 12-12 12Z" fill="#FBF7F2" />
            <path d="M8.400 19.600 15 13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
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
