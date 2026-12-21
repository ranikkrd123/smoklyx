import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { api } from '../../lib/api.js';
import { prefersReducedMotion } from '../../lib/hooks.js';
import { useDash, useNow, useSynced, Fill, CardHead, rupees, playChime } from './shared.jsx';
import '../../styles/next-gen-habit.css';

const RING_LEN = 2 * Math.PI * 52;
const MICRO = ['🔥 You’re stronger than the urge', '⏳ Just a little more…', '💪 Control is building'];
const IDLE_LINE = 'Start a delay to train your pause muscle.';

function formatDuration(ms) {
    if (ms <= 0) return '0:00';
    const s = Math.ceil(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---- Celebration ----------------------------------------------------------------

function runConfetti(canvas) {
    const ctx = canvas?.getContext('2d');
    if (!ctx || prefersReducedMotion()) return () => {};
    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);
    const pieces = Array.from({ length: 80 }, () => ({
        x: Math.random() * w,
        y: Math.random() * -h,
        vy: 2 + Math.random() * 4,
        vx: -2 + Math.random() * 4,
        c: `hsl(${Math.random() * 360},80%,60%)`,
        s: 4 + Math.random() * 6,
    }));
    let frames = 0;
    let raf = 0;
    const tick = () => {
        ctx.clearRect(0, 0, w, h);
        pieces.forEach((p) => {
            p.x += p.vx;
            p.y += p.vy;
            if (p.y > h) p.y = -10;
            ctx.fillStyle = p.c;
            ctx.fillRect(p.x, p.y, p.s, p.s);
        });
        frames += 1;
        if (frames < 120) raf = requestAnimationFrame(tick);
        else ctx.clearRect(0, 0, w, h);
    };
    tick();
    return () => cancelAnimationFrame(raf);
}

export function DelaySuccessModal({ result, onClose }) {
    const canvas = useRef(null);
    useEffect(() => {
        if (!result) return undefined;
        playChime();
        return runConfetti(canvas.current);
    }, [result]);
    return (
        <Modal open={!!result} onClose={onClose} overlayClass="z-[70] p-4 bg-black/45" id="ng-delay-success-modal" labelledBy="ng-success-title">
            <div className="modal-glass max-w-md w-full p-8 text-center relative overflow-hidden">
                <canvas id="ng-confetti-canvas" className="nextgen-confetti-canvas" width="400" height="300" aria-hidden="true" ref={canvas} />
                <p className="text-xl font-bold text-on-glass relative z-[1]" id="ng-success-title">🔥 You beat the craving!</p>
                <p className="text-sm text-on-glass-muted mt-3 relative z-[1]" id="ng-success-xp">
                    {result?.xp != null ? `+${result.xp} XP · Streak ${result.streak ?? ''}`.trim() : ''}
                </p>
                <button type="button" id="ng-success-close" className="btn-gradient mt-6 relative z-[1]" onClick={onClose}>Nice</button>
            </div>
        </Modal>
    );
}

export function DelayFailModal({ open, onClose }) {
    return (
        <Modal open={open} onClose={onClose} id="ng-delay-fail-modal" labelledBy="ng-fail-title">
            <div className="modal-glass max-w-md w-full p-6 text-center">
                <p className="text-lg font-semibold text-on-glass" id="ng-fail-title">⚠️ No worries. Try again — progress is not perfect.</p>
                <button type="button" id="ng-fail-close" className="btn-gradient mt-6" onClick={onClose}>OK</button>
            </div>
        </Modal>
    );
}

export function DelayInterruptModal({ open, onClose, onBreak }) {
    return (
        <Modal open={open} onClose={onClose} id="ng-delay-interrupt-modal" labelledBy="ng-interrupt-title">
            <div className="modal-glass max-w-md w-full p-6 text-center">
                <p className="text-lg font-semibold text-on-glass" id="ng-interrupt-title">🚫 You’re in delay mode. Break it?</p>
                <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
                    <button type="button" id="ng-interrupt-continue" className="btn-gradient flex-1" onClick={onClose}>Continue delay</button>
                    <button type="button" id="ng-interrupt-break" className="flex-1 rounded-xl border border-ink-200 bg-ink-50 py-2.5 text-on-glass text-sm font-medium hover:bg-ink-100" onClick={onBreak}>Break (mark as fail)</button>
                </div>
            </div>
        </Modal>
    );
}

function WhyModal({ open, onClose }) {
    const { d } = useDash();
    return (
        <Modal open={open} onClose={onClose} id="ng-why-modal" labelledBy="ng-why-title">
            <div className="modal-glass max-w-lg w-full p-6 text-left">
                <h3 className="text-lg font-bold text-on-glass mb-4" id="ng-why-title">Why not smoke?</h3>
                <ul className="space-y-3 text-sm text-on-glass">
                    <li><strong>Health:</strong> Each one costs ~11 minutes of life — your body starts recovering within minutes of waiting.</li>
                    <li><strong>Money:</strong> <span id="ng-why-money">Today {rupees(d.daily_spend)} · This month {rupees(d.monthly_spend)}</span></li>
                    <li><strong>Your goal:</strong> <span id="ng-why-goal" className="text-on-glass-muted">{d.personal_goal || 'Set your personal reminder below.'}</span></li>
                </ul>
                <button type="button" id="ng-why-close" className="btn-gradient mt-6 w-full" onClick={onClose}>Close</button>
            </div>
        </Modal>
    );
}

// ---- Delay control ----------------------------------------------------------------

function DelayCard() {
    const { d, send, apply, alert } = useDash();
    const until = d.delay_locked_until ? new Date(d.delay_locked_until).getTime() : 0;
    const started = d.delay_started_at ? new Date(d.delay_started_at).getTime() : 0;
    const active = !!(until && started && d.delay_planned_minutes);
    const now = useNow(active);
    const [custom, setCustom] = useState('');
    const [micro, setMicro] = useState(0);
    const finishing = useRef(null);

    const total = Math.max(1, until - started);
    const left = until - now;
    const pct = active ? Math.min(100, (Math.min(total, Math.max(0, now - started)) / total) * 100) : 0;

    // When the timer runs out the delay is won: tell the server once.
    useEffect(() => {
        if (!active || left > 0 || finishing.current === d.delay_locked_until) return;
        finishing.current = d.delay_locked_until;
        api.post('/api/nextgen/delay/complete').then(apply).catch(() => {});
    }, [active, left, d.delay_locked_until, apply]);

    useEffect(() => {
        if (!active) return undefined;
        setMicro(0);
        const t = setInterval(() => setMicro((i) => i + 1), 12000);
        return () => clearInterval(t);
    }, [active, d.delay_locked_until]);

    const start = (value) => {
        const minutes = parseInt(value, 10);
        if (!minutes || minutes < 1) {
            alert('Enter a valid number of minutes.');
            return;
        }
        send('post', '/api/nextgen/delay/start', { minutes: Math.min(480, minutes) });
    };

    const da = d.delay_analytics || {};
    return (
        <div className="nextgen-glass">
            <CardHead aside={<span className="sx-pill sx-pill--clay">Core</span>}>
                <h3 className="dash-card__title"><Icon name="timer" />Delay control</h3>
            </CardHead>
            <p className="dash-card__sub">Pick a delay, beat the craving — logging stays off until you finish or break the session.</p>

            <div className="nextgen-delay-ring-wrap" id="ng-delay-ring-wrap">
                <svg viewBox="0 0 120 120" aria-hidden="true">
                    <circle className="nextgen-delay-ring-bg" cx="60" cy="60" r="52" />
                    <circle id="ng-delay-ring-prog" className="nextgen-delay-ring-prog" cx="60" cy="60" r="52" style={{ strokeDasharray: RING_LEN, strokeDashoffset: RING_LEN * (1 - pct / 100) }} />
                </svg>
                <div className="nextgen-delay-center">
                    <p className="nextgen-delay-eyebrow">Stay strong</p>
                    <p className="nextgen-delay-count sx-num" id="ng-delay-countdown">{active ? `Stay strong — ${formatDuration(left)}` : '—'}</p>
                    <p className="nextgen-delay-micro" id="ng-delay-micro">{active ? MICRO[micro % MICRO.length] : ''}</p>
                </div>
            </div>
            <p className="nextgen-delay-status" id="ng-delay-status-line">{IDLE_LINE}</p>

            <div className="nextgen-btn-row">
                {[5, 10, 15].map((m) => (
                    <button type="button" className="nextgen-chip js-ng-delay-start" key={m} disabled={active} onClick={() => start(m)}>{m} min</button>
                ))}
                <button type="button" className="nextgen-chip js-ng-delay-lock-hour" disabled={active} onClick={() => start(60)}>Lock 1h</button>
            </div>
            <div className="nextgen-custom">
                <label htmlFor="ng-custom-mins" className="sx-visually-hidden">Custom min</label>
                <input type="number" min="1" max="480" inputMode="numeric" id="ng-custom-mins" placeholder="Custom min" className="sx-input sx-input--sm sx-num" value={custom} onChange={(e) => setCustom(e.target.value)} />
                <button type="button" className="nextgen-chip js-ng-delay-custom" disabled={active} onClick={() => start(custom)}>Start custom</button>
            </div>

            <p className="nextgen-delay-meta">
                Delay streak: <strong className="sx-num" id="ng-delay-streak">{d.delay_streak_count ?? 0}</strong>
                {' · '}Success rate: <strong className="sx-num" id="ng-delay-rate">{da.success_rate_pct ?? 0}%</strong>
                {' '}(<span id="ng-delay-attempts">{da.attempts ?? 0}</span> attempts, avg <span id="ng-delay-avg">{da.avg_planned_minutes ?? '—'}</span> min)
            </p>
            <p className="nextgen-delay-ai" id="ng-delay-ai-line">{da.delay_feedback_line || ''}</p>
        </div>
    );
}

function ReasonCard({ onWhy }) {
    const { d, send, alert } = useDash();
    const [goal, setGoal] = useSynced(d.personal_goal || '');
    const save = () => {
        const body = goal.trim();
        if (!body) {
            alert('Write your reason first.');
            return;
        }
        send('post', '/api/nextgen/personal-goal', { body });
    };
    return (
        <div className="nextgen-glass nextgen-grid__full">
            <CardHead><h3 className="dash-card__title"><Icon name="heart-handshake" />Why I want to quit</h3></CardHead>
            <p className="dash-card__sub"><label htmlFor="ng-personal-goal-input">Daily reminder — your words, not ours.</label></p>
            <textarea id="ng-personal-goal-input" rows={2} maxLength={2000} className="sx-input mt-3" placeholder="e.g. For my kids, for my lungs, to save for a trip…" value={goal} onChange={(e) => setGoal(e.target.value)} />
            <button type="button" id="ng-save-goal" className="sx-link-btn mt-3" onClick={save}>Save reminder</button>
            <div className="nextgen-reasons">
                <button type="button" id="ng-btn-why" className="nextgen-chip nextgen-chip--wide" onClick={onWhy}><Icon name="help-circle" className="w-4 h-4" />Why not smoke?</button>
            </div>
        </div>
    );
}

/** What the log says about this person: their habit type, what stands out, and where the month is heading. */
function InsightsCard() {
    const { d } = useDash();
    const insights = d.ai_insights || [];
    // The habit tip is often one of the insights too; say it once.
    const suggestion = insights.some((ins) => ins.text === d.habit_dna?.suggestion) ? null : d.habit_dna?.suggestion;
    const forecast = [d.predictions?.month_projection_line, d.future_projection?.line, d.predictions?.reduce_hint].filter(Boolean);
    return (
        <div className="nextgen-glass" id="ai-insights-card">
            <CardHead aside={d.habit_dna?.habit_label ? <span className="nextgen-xp-title" id="ng-habit-type">{d.habit_dna.habit_label}</span> : null}>
                <h3 className="dash-card__title"><Icon name="lightbulb" />Insights</h3>
            </CardHead>
            {suggestion ? <p className="dash-card__note" id="ng-habit-suggestion">{suggestion}</p> : null}
            <ul className="dash-insights" id="el-ai-insights-list">
                {insights.length ? (
                    insights.map((ins, i) => (
                        <li className={`premium-insight ${ins.type === 'warn' ? 'premium-insight--warn' : 'premium-insight--ok'} text-on-glass`} key={i}>{ins.text}</li>
                    ))
                ) : (
                    <li className="text-sm text-on-glass-muted">Keep logging — insights appear as patterns form.</li>
                )}
            </ul>
            {forecast.length ? (
                <div className="dash-card__foot">
                    <p className="dash-mini-label">Forecast</p>
                    {forecast.map((line, i) => <p className={i === 0 ? 'text-sm text-on-glass' : 'dash-card__note'} key={line}>{line}</p>)}
                </div>
            ) : null}
            <Link to="/history" className="sx-link-btn mt-3">See your full week in Analytics</Link>
        </div>
    );
}

/** 4. Delay control, XP, insights and the person's own reasons. */
export default function NextGen() {
    const { d } = useDash();
    const [why, setWhy] = useState(false);
    const xp = d.xp_level || {};
    return (
        <>
            <div id="next-gen-habit-root" className="nextgen-grid">
                <DelayCard />
                <div className="nextgen-side">
                    <div className="nextgen-glass">
                        <CardHead aside={<span className="nextgen-xp-title" id="ng-xp-title">{xp.title || 'Beginner'}</span>}>
                            <h3 className="dash-card__title"><Icon name="sparkles" />XP &amp; level</h3>
                        </CardHead>
                        <div className="nextgen-xp-head">
                            <span>Level <strong className="sx-num" id="ng-xp-level">{xp.level ?? 1}</strong></span>
                            <span>Total XP: <span id="ng-xp-total" className="sx-num">{xp.total_xp ?? 0}</span></span>
                        </div>
                        <div className="nextgen-xp-track">
                            <Fill id="ng-xp-bar" className="nextgen-xp-fill" tone="" pct={xp.progress_pct} duration={0.6} />
                        </div>
                    </div>
                    <InsightsCard />
                </div>
                <ReasonCard onWhy={() => setWhy(true)} />
            </div>
            <WhyModal open={why} onClose={() => setWhy(false)} />
        </>
    );
}
