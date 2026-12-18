/**
 * One-off migration: the views were written for a dark glass theme, so they are
 * full of "white at low opacity" utilities and pale text colours that vanish on
 * a light page. This rewrites those class tokens to their warm, light-theme
 * equivalents and swaps hand-built input class strings for the sx-input component.
 *
 *   node scripts/sweep-light-classes.mjs           dry run
 *   node scripts/sweep-light-classes.mjs --apply
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const APPLY = process.argv.includes('--apply');
const ROOT = process.cwd();
const walk = (dir, out = []) => { for (const n of readdirSync(dir)) { const p = join(dir, n); statSync(p).isDirectory() ? walk(p, out) : out.push(p); } return out; };
const files = [
    ...walk(join(ROOT, 'resources/views')).filter((f) => f.endsWith('.blade.php')),
    ...walk(join(ROOT, 'resources/js')).filter((f) => f.endsWith('.js')),
];

const tally = new Map();
const hit = (k) => tally.set(k, (tally.get(k) || 0) + 1);
const B = '(?<![\\w:/-])';   // token start
const E = '(?![\\w/-])';     // token end

const TOKEN_RULES = [
    // dark: variants can never apply (no dark theme)
    [new RegExp(`${B}dark:[^\\s"'\`<>]+`, 'g'), '', 'dark:* removed'],
    // translucent white -> real warm values
    [new RegExp(`${B}hover:bg-white/(?:\\d+|\\[[^\\]]+\\])${E}`, 'g'), 'hover:bg-ink-100', 'hover:bg-white/N'],
    [new RegExp(`${B}bg-white/(?:\\d+|\\[[^\\]]+\\])${E}`, 'g'), 'bg-ink-50', 'bg-white/N'],
    [new RegExp(`${B}border-white/(?:\\d+|\\[[^\\]]+\\])${E}`, 'g'), 'border-ink-200', 'border-white/N'],
    [new RegExp(`${B}text-white/(?:\\d+)${E}`, 'g'), 'text-ink-500', 'text-white/N'],
    [new RegExp(`${B}backdrop-blur(?:-[a-z0-9]+)?${E}`, 'g'), '', 'backdrop-blur removed'],
    // pale-on-dark text -> readable on paper
    [new RegExp(`${B}text-(indigo|violet|purple|fuchsia|pink|blue|sky|cyan|emerald|green|teal|amber|yellow|orange|red|rose)-(?:100|200|300)(?:/\\d+)?${E}`, 'g'), 'text-$1-700', 'pale text -> 700'],
    [new RegExp(`${B}text-(indigo|violet|emerald|green|red|rose|amber)-400(?:/\\d+)?${E}`, 'g'), 'text-$1-600', 'text-*-400 -> 600'],
    // translucent tints behind icons keep their hue but get a solid soft fill
    [new RegExp(`${B}(!?)bg-(indigo|violet|emerald|amber|red|sky)-(?:400|500)/(?:\\d+)${E}`, 'g'), '$1bg-$2-100', 'tint bg -> 100'],
    [new RegExp(`${B}border-(indigo|red|emerald|amber)-(?:300|400|500)/(?:\\d+)${E}`, 'g'), 'border-$1-200', 'tint border -> 200'],
    // unreadably small type
    [new RegExp(`${B}text-\\[10px\\]${E}`, 'g'), 'text-xs', 'text-[10px] -> text-xs'],
];

// <input|select|textarea class="... rounded-xl border ..."> -> sx-input, keeping layout utilities
const KEEP = /^(?:w-\S+|flex-1|min-w-0|block|mt-\S+|mb-\S+|ml-\S+|mr-\S+|sm:w-\S+|md:w-\S+|tabular-nums|font-mono)$/;
function fieldClasses(tag, cls) {
    if (/\bsx-(?:input|select)\b/.test(cls)) return cls;
    if (!/\brounded-(?:xl|lg|md)\b/.test(cls) || !/\bborder\b/.test(cls)) return cls;
    const kept = cls.split(/\s+/).filter((t) => KEEP.test(t));
    const base = tag === 'select' ? 'sx-select sx-select--sm' : 'sx-input sx-input--sm';
    hit('field -> sx-input');
    return [base, ...kept].join(' ');
}

let changed = 0;
for (const f of files) {
    const src = readFileSync(f, 'utf8');
    let out = src;
    for (const [re, to, label] of TOKEN_RULES) out = out.replace(re, (...m) => { hit(label); return m[0].replace(re, to); });
    out = out.replace(/<(input|select|textarea)\b([^>]*?)\bclass="([^"]*)"/g, (m, tag, pre, cls) => {
        if (/type="(?:checkbox|radio|hidden|submit)"/.test(m)) return m;
        return `<${tag}${pre}class="${fieldClasses(tag, cls)}"`;
    });
    // tidy the class attributes we touched
    out = out.replace(/class="([^"]*)"/g, (m, c) => (c.includes('{{') || c.includes('@') ? m : `class="${c.replace(/\s+/g, ' ').trim()}"`));
    if (out !== src) { changed++; if (APPLY) writeFileSync(f, out); console.log('  ~', relative(ROOT, f).replace(/\\/g, '/')); }
}
console.log(`\n${APPLY ? 'APPLIED' : 'DRY RUN'} — ${changed} files`);
for (const [k, n] of [...tally.entries()].sort((a, b) => b[1] - a[1])) console.log(String(n).padStart(4), ' ', k);
