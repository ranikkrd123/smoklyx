// Draws the app icon in every size the manifest, iOS and Android ask for.
// Run it again only if the icon design changes:  node scripts/make-icons.js
// No packages needed: the PNG files are written by hand.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../client/public/', import.meta.url));
mkdirSync(`${out}icons`, { recursive: true });

const TOP = [0x25, 0x63, 0xeb]; // blue
const BOTTOM = [0x7c, 0x3a, 0xed]; // violet

const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});
function crc32(buf) {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
    const body = Buffer.concat([Buffer.from(type), data]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
}
function png(size, pixel) {
    const raw = Buffer.alloc((size * 4 + 1) * size);
    for (let y = 0; y < size; y++) {
        const row = y * (size * 4 + 1);
        raw[row] = 0; // no filter
        for (let x = 0; x < size; x++) raw.set(pixel(x, y), row + 1 + x * 4);
    }
    const head = Buffer.alloc(13);
    head.writeUInt32BE(size, 0);
    head.writeUInt32BE(size, 4);
    head.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA
    return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** How much of the pixel at (x, y) lies inside the circle, 0 to 1 (4x4 samples for a smooth edge). */
function coverage(x, y, size, radius) {
    const c = size / 2;
    let inside = 0;
    for (let sy = 0; sy < 4; sy++) {
        for (let sx = 0; sx < 4; sx++) {
            const dx = x + (sx + 0.5) / 4 - c;
            const dy = y + (sy + 0.5) / 4 - c;
            if (dx * dx + dy * dy <= radius * radius) inside++;
        }
    }
    return inside / 16;
}

/** The icon: a blue-to-violet square with a soft light disc. `disc` is its radius as a share of the width. */
function appIcon(size, disc = 0.22) {
    return png(size, (x, y) => {
        const t = y / (size - 1);
        const bg = TOP.map((v, i) => v + (BOTTOM[i] - v) * t);
        const a = coverage(x, y, size, size * disc) * 0.82;
        return [...bg.map((v) => Math.round(v + (255 - v) * a)), 255];
    });
}

/** Android's status-bar badge: only the shape matters, so a white disc on nothing. */
function badge(size) {
    return png(size, (x, y) => [255, 255, 255, Math.round(coverage(x, y, size, size * 0.4) * 255)]);
}

/** An .ico that simply wraps one PNG (every current browser reads these). */
function ico(image, size) {
    const head = Buffer.alloc(22);
    head.writeUInt16LE(1, 2); // icon
    head.writeUInt16LE(1, 4); // one image
    head.set([size, size, 0, 0], 6);
    head.writeUInt16LE(1, 10);
    head.writeUInt16LE(32, 12);
    head.writeUInt32LE(image.length, 14);
    head.writeUInt32LE(22, 18);
    return Buffer.concat([head, image]);
}

const files = {
    'icon-192.png': appIcon(192),
    'icon-512.png': appIcon(512),
    'icons/apple-touch-icon.png': appIcon(180),
    'icons/favicon-32.png': appIcon(32, 0.26),
    'icons/badge-96.png': badge(96),
    // "Maskable" icons are cropped to a circle or squircle by Android; the disc sits well inside the safe middle.
    'icons/maskable-192.png': appIcon(192, 0.2),
    'icons/maskable-512.png': appIcon(512, 0.2),
    'favicon.ico': ico(appIcon(32, 0.26), 32),
};
for (const size of [72, 96, 128, 144, 152, 384]) files[`icons/icon-${size}.png`] = appIcon(size);

for (const [name, data] of Object.entries(files)) {
    writeFileSync(out + name, data);
    console.log(`${name}  ${data.length} bytes`);
}
