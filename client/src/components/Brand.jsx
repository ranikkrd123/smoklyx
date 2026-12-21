// The logo: a blue-to-violet rounded square with a pale shape in the middle.
// The picture is one of the app icons, so it is already saved for offline use.
export function BrandMark(props) {
    return <img src="/icons/logo.png" alt="" width="28" height="28" decoding="async" draggable="false" {...props} />;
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
