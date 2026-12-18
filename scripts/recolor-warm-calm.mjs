/**
 * One-off migration: repaint hardcoded colour literals onto the Warm Calm palette.
 *
 *   node scripts/recolor-warm-calm.mjs            dry run, prints the mapping table
 *   node scripts/recolor-warm-calm.mjs --apply    rewrites files
 *
 * 1. A literal that is exactly a Tailwind default colour keeps its step and moves
 *    to the mapped family (indigo-500 -> clay-500), matching tailwind.config.js.
 * 2. Any other literal is assigned a family by hue and the step whose luminance is
 *    closest, so text/background contrast relationships survive the repaint.
 * CSS is only touched inside declaration blocks, never in selectors.
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const tw = require('tailwindcss/colors');
const APPLY = process.argv.includes('--apply');
const ROOT = process.cwd();

const SCALES = {
    clay:  { 50: '#FBF1EC', 100: '#F6E3DA', 200: '#EDC7B5', 300: '#E2A68C', 400: '#D58260', 500: '#C8613A', 600: '#A84D2B', 700: '#873E24', 800: '#6A321F', 900: '#4F271A', 950: '#2E1610' },
    ink:   { 50: '#FBF7F2', 100: '#F3ECE3', 200: '#E6DCD1', 300: '#D2C5B8', 400: '#A89C94', 500: '#7A6F68', 600: '#5E544E', 700: '#4A423D', 800: '#332D2A', 900: '#231F1D', 950: '#151210' },
    sage:  { 50: '#F1F5F0', 100: '#E3EBE1', 200: '#C8D7C5', 300: '#A6BDA2', 400: '#809E7C', 500: '#5F7A5C', 600: '#4A6247', 700: '#3C4F3A', 800: '#313F30', 900: '#283328', 950: '#141B14' },
    amber: { 50: '#FDF6E9', 100: '#F8EAD2', 200: '#F1D4A3', 300: '#E8BB70', 400: '#E0A852', 500: '#D99A3E', 600: '#B97C2A', 700: '#8A5E1C', 800: '#6E4A19', 900: '#573B17', 950: '#2F1F0B' },
    ember: { 50: '#FBF0EE', 100: '#F5DEDB', 200: '#EBBDB8', 300: '#DD958E', 400: '#CC6A61', 500: '#B8473D', 600: '#9B382F', 700: '#7C2D26', 800: '#632621', 900: '#4F201C', 950: '#2B0F0D' },
};
const FAMILY = {
    indigo: 'clay', violet: 'clay', purple: 'clay', fuchsia: 'clay', blue: 'clay', pink: 'clay',
    gray: 'ink', slate: 'ink', zinc: 'ink', neutral: 'ink', stone: 'ink',
    green: 'sage', emerald: 'sage', teal: 'sage', lime: 'sage', cyan: 'sage', sky: 'sage',
    amber: 'amber', yellow: 'amber', orange: 'amber',
    red: 'ember', rose: 'ember',
};

// hex -> [targetFamily, step] for every Tailwind default colour in a mapped family
const EXACT = new Map();
for (const [fam, target] of Object.entries(FAMILY)) {
    const scale = tw[fam];
    if (!scale || typeof scale !== 'object') continue;
    for (const [step, hex] of Object.entries(scale)) EXACT.set(String(hex).toLowerCase(), [target, step]);
}

const toRgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const hsl = ([r, g, b]) => {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
    return [h, s, l];
};
const nearestByLuminance = (family, rgb) => {
    const y = lum(rgb);
    let best = null, bestD = Infinity;
    for (const [step, hex] of Object.entries(SCALES[family])) {
        const d = Math.abs(Math.log((lum(toRgb(hex.slice(1))) + 0.05) / (y + 0.05)));
        if (d < bestD) { bestD = d; best = step; }
    }
    return best;
};

/** Returns the replacement 6-digit hex (with #), or null to leave the colour alone. */
function mapHex6(hex6) {
    hex6 = hex6.toLowerCase();
    if (hex6 === 'ffffff' || hex6 === '000000') return null;
    let family, step;
    const exact = EXACT.get('#' + hex6);
    if (exact) {
        [family, step] = exact;
    } else {
        const rgb = toRgb(hex6);
        const [h, s] = hsl(rgb);
        if (s < 0.10) family = 'ink';
        else if (h >= 345 || h < 15) family = 'ember';
        else if (h < 70) family = 'amber';
        else if (h < 200) family = 'sage';
        else if (h < 224 && s <= 0.6) family = 'ink';   // slate-like blue-greys are neutrals
        else family = 'clay';
        step = nearestByLuminance(family, rgb);
    }
    // Very dark accent surfaces read better as warm charcoal than as brown.
    if (family === 'clay' && Number(step) >= 900) family = 'ink';
    return SCALES[family][step];
}

const tally = new Map();
const note = (from, to) => tally.set(`${from} -> ${to}`, (tally.get(`${from} -> ${to}`) || 0) + 1);

function recolorValueText(text) {
    // hex: #rgb, #rgba, #rrggbb, #rrggbbaa
    text = text.replace(/(?<![&\w])#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g, (m, h) => {
        let alpha = '';
        if (h.length === 3 || h.length === 4) { if (h.length === 4) alpha = h[3] + h[3]; h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
        else if (h.length === 8) { alpha = h.slice(6); h = h.slice(0, 6); }
        const to = mapHex6(h);
        if (!to) return m;
        note('#' + h.toLowerCase(), to.toLowerCase());
        return to + alpha;
    });
    // rgb()/rgba(), comma or space syntax, optional alpha
    text = text.replace(/rgba?\(\s*(\d{1,3})\s*([, ])\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*((?:[,/]\s*[0-9.]+%?\s*)?)\)/g, (m, r, sep, g, b, a) => {
        const hex6 = [r, g, b].map((v) => Number(v).toString(16).padStart(2, '0')).join('');
        const to = mapHex6(hex6);
        if (!to) return m;
        note('#' + hex6, to.toLowerCase());
        const [R, G, B] = toRgb(to.slice(1));
        const alpha = a.trim();
        if (sep === ',') return alpha ? `rgba(${R}, ${G}, ${B}, ${alpha.replace(/^,\s*/, '')})` : `rgb(${R}, ${G}, ${B})`;
        return alpha ? `rgb(${R} ${G} ${B} ${alpha})` : `rgb(${R} ${G} ${B})`;
    });
    return text;
}

const walk = (dir, out = []) => { for (const n of readdirSync(dir)) { const p = join(dir, n); statSync(p).isDirectory() ? walk(p, out) : out.push(p); } return out; };
const cssFiles = walk(join(ROOT, 'resources/css')).filter((f) => f.endsWith('.css') && basename(f) !== 'design-system.css');
const codeFiles = [...walk(join(ROOT, 'resources/views')).filter((f) => f.endsWith('.blade.php')), ...walk(join(ROOT, 'resources/js')).filter((f) => f.endsWith('.js'))];

let changedFiles = 0;
for (const f of cssFiles) {
    const src = readFileSync(f, 'utf8');
    const out = src.replace(/\{([^{}]*)\}/g, (m, body) => '{' + recolorValueText(body) + '}');
    if (out !== src) { changedFiles++; if (APPLY) writeFileSync(f, out); }
}
for (const f of codeFiles) {
    const src = readFileSync(f, 'utf8');
    const out = recolorValueText(src);
    if (out !== src) { changedFiles++; if (APPLY) writeFileSync(f, out); }
}

const rows = [...tally.entries()].sort((a, b) => b[1] - a[1]);
console.log(`${APPLY ? 'APPLIED' : 'DRY RUN'} — ${rows.reduce((n, r) => n + r[1], 0)} literals in ${changedFiles} files, ${rows.length} distinct mappings\n`);
for (const [k, n] of rows.slice(0, 34)) console.log(String(n).padStart(4), ' ', k);
