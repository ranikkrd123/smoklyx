import { useEffect, useRef, useState } from 'react';
import Modal from './Modal.jsx';
import Icon from './Icon.jsx';
import '../styles/extras.css';

const SIZE = 1080;

function wrapLines(ctx, text, maxWidth) {
    const lines = [];
    let line = '';
    for (const word of String(text).split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(next).width > maxWidth) {
            lines.push(line);
            line = word;
        } else line = next;
    }
    if (line) lines.push(line);
    return lines;
}

/** The picture itself: the logo's gradient, one big number and a line under it. */
function draw(canvas, card) {
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, SIZE, SIZE);
    grad.addColorStop(0, '#2563EB');
    grad.addColorStop(0.52, '#5B4BEA');
    grad.addColorStop(1, '#7C3AED');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, SIZE, SIZE);

    // Two soft discs, echoing the one in the logo.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.arc(SIZE - 120, 150, 300, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(110, SIZE - 60, 220, 0, Math.PI * 2);
    ctx.fill();

    const serif = "'Fraunces', Georgia, serif";
    const sans = "'Inter', system-ui, sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = `600 34px ${sans}`;
    ctx.fillText(String(card.eyebrow || '').toUpperCase().split('').join('\u200A'), SIZE / 2, 250);

    // The number shrinks until it fits.
    ctx.fillStyle = '#FFFFFF';
    let px = 300;
    do {
        ctx.font = `500 ${px}px ${serif}`;
        px -= 10;
    } while (ctx.measureText(card.big).width > SIZE - 160 && px > 90);
    ctx.fillText(card.big, SIZE / 2, 590);

    ctx.font = `500 56px ${sans}`;
    ctx.fillText(card.unit || '', SIZE / 2, 690);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.font = `400 40px ${sans}`;
    wrapLines(ctx, card.line || '', SIZE - 240).slice(0, 2).forEach((line, i) => ctx.fillText(line, SIZE / 2, 790 + i * 54));

    // Brand: the disc and the name.
    ctx.fillStyle = '#E0E1FB';
    ctx.beginPath();
    ctx.arc(SIZE / 2 - 118, SIZE - 112, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.font = `600 44px ${serif}`;
    ctx.fillText('Smokly X', SIZE / 2 - 82, SIZE - 97);
}

const toBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

/**
 * A square picture of one achievement, to post or save.
 * `cards` is a list of { key, label, eyebrow, big, unit, line }; nothing but those words leaves the device.
 */
export default function ShareCard({ open, onClose, cards }) {
    const canvas = useRef(null);
    const [picked, setPicked] = useState(0);
    const [status, setStatus] = useState('');
    const card = cards[Math.min(picked, cards.length - 1)];

    useEffect(() => {
        if (open) {
            setPicked(0);
            setStatus('');
        }
    }, [open]);

    useEffect(() => {
        if (!open || !canvas.current || !card) return undefined;
        let cancelled = false;
        draw(canvas.current, card);
        // Drawn once more when the page's own fonts are in, in case they were still loading.
        document.fonts?.ready.then(() => !cancelled && canvas.current && draw(canvas.current, card));
        return () => {
            cancelled = true;
        };
    }, [open, card]);

    if (!card) return null;
    const fileName = `smokly-x-${card.key}.png`;

    const download = async () => {
        const blob = await toBlob(canvas.current);
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        setStatus('Saved to your downloads.');
    };

    const share = async () => {
        const blob = await toBlob(canvas.current);
        if (!blob) return;
        const file = new File([blob], fileName, { type: 'image/png' });
        const text = `${card.big} ${card.unit}. ${card.line}`.trim();
        try {
            if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text });
            else if (navigator.share) await navigator.share({ text });
            else await download();
        } catch (err) {
            // Closing the share sheet is not an error.
            if (err?.name !== 'AbortError') await download();
        }
    };

    return (
        <Modal open={open} onClose={onClose} overlayClass="z-[75] p-4 bg-black/50" id="share-modal" labelledBy="share-title">
            <div className="modal-glass max-w-md w-full p-6 text-center">
                <p className="text-on-glass font-semibold text-lg mb-4" id="share-title">Share a milestone</p>
                <canvas ref={canvas} width={SIZE} height={SIZE} className="share-preview" role="img" aria-label={`${card.eyebrow}: ${card.big} ${card.unit}. ${card.line}`} />
                {cards.length > 1 ? (
                    <div className="share-picks" role="group" aria-label="Which milestone">
                        {cards.map((c, i) => (
                            <button type="button" key={c.key} className={`journal-mood${i === picked ? ' is-selected' : ''}`} aria-pressed={i === picked} onClick={() => setPicked(i)}>{c.label}</button>
                        ))}
                    </div>
                ) : <div className="share-picks" />}
                <div className="share-actions">
                    <button type="button" className="sx-btn sx-btn--primary" onClick={share}><Icon name="share" className="w-4 h-4" />Share</button>
                    <button type="button" className="sx-btn sx-btn--ghost" onClick={download}><Icon name="download" className="w-4 h-4" />Save image</button>
                </div>
                <p className="dash-card__note" role="status">{status}</p>
                <button type="button" className="mt-3 w-full text-sm text-on-glass-muted hover:text-on-glass" style={{ minHeight: 44 }} onClick={onClose}>Close</button>
            </div>
        </Modal>
    );
}

const plural = (n, word) => `${word}${n === 1 ? '' : 's'}`;

/** The milestones worth a picture, from the dashboard's numbers. Zeroes are left out. */
export function dashboardShareCards(d, user) {
    const cards = [];
    // A new account has no logged days behind it yet, so the streak cannot be longer than the account is old.
    const created = user?.created_at ? new Date(`${String(user.created_at).replace(' ', 'T')}Z`).getTime() : NaN;
    const age = Number.isFinite(created) ? Math.floor((Date.now() - created) / 86400000) + 1 : Infinity;
    const streak = Math.min(Number(d.streak_under_limit) || 0, age);
    if (streak >= 2) cards.push({ key: 'streak', label: 'Streak', eyebrow: 'Staying in control', big: String(streak), unit: `${plural(streak, 'day')} within my limit`, line: 'One day at a time.' });

    const gap = Number(d.gap_tracker?.longest_gap_seconds_today) || 0;
    if (gap >= 3600) {
        const h = Math.floor(gap / 3600);
        const m = Math.floor((gap % 3600) / 60);
        cards.push({ key: 'gap', label: 'Longest gap', eyebrow: 'Longest gap today', big: m ? `${h}h ${m}m` : `${h}h`, unit: 'between cigarettes', line: 'The gaps are getting longer.' });
    }

    const delays = Number(d.delay_streak_count) || 0;
    if (delays >= 1) cards.push({ key: 'delays', label: 'Cravings beaten', eyebrow: 'Cravings beaten', big: String(delays), unit: `${plural(delays, 'delay')} in a row`, line: 'I waited, and the urge passed.' });

    const badges = Number(d.achievement_unlocked) || 0;
    if (badges >= 1) cards.push({ key: 'badges', label: 'Badges', eyebrow: 'Badges earned', big: `${badges}/${d.achievement_total}`, unit: `${plural(badges, 'badge')} unlocked`, line: 'Smoking a little less than yesterday.' });

    if (!cards.length) cards.push({ key: 'start', label: 'Day one', eyebrow: 'Day one', big: '1', unit: 'honest log at a time', line: 'I have started tracking to smoke less.' });
    return cards;
}

/** A card for a week that went better than the last one; null when it did not. */
export function weekShareCard(s) {
    if (!s || !(s.delta < 0)) return null;
    const fewer = Math.abs(s.delta);
    return { key: 'week', label: 'This week', eyebrow: 'This week', big: String(fewer), unit: `fewer ${plural(fewer, 'cigarette')}`, line: s.delta_pct ? `Down ${s.delta_pct}% on the same days last week.` : 'Fewer than the same days last week.' };
}
