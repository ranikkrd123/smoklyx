import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { api } from '../../lib/api.js';
import { prefersReducedMotion } from '../../lib/hooks.js';
import { useDash, Fill, CardHead } from './shared.jsx';
import '../../styles/habit-control.css';

const GAUGE_LEN = 151;
const BREATH_CYCLE = [
    { name: 'Inhale', sec: 4, hint: 'Breathe in slowly', scale: 1.25, ease: 'power2.out' },
    { name: 'Hold', sec: 4, hint: 'Hold gently', scale: 1.25, ease: 'power2.out' },
    { name: 'Exhale', sec: 6, hint: 'Let it go', scale: 0.92, ease: 'power2.in' },
];
const CRAVING_MESSAGES = ['This urge will pass. Stay strong 💪', 'Delay it. You’re in control.'];

/** A one-minute guided breathing session: in for 4, hold for 4, out for 6. */
function CravingModal({ open, onClose }) {
    const circle = useRef(null);
    const [view, setView] = useState({ left: 60, phase: 0, msg: 0, done: false });

    useEffect(() => {
        if (!open) return undefined;
        let left = 60;
        let phase = 0;
        let phaseLeft = BREATH_CYCLE[0].sec;
        let msg = 0;
        let tween = null;
        const animate = () => {
            const step = BREATH_CYCLE[phase];
            if (circle.current && !prefersReducedMotion()) tween = gsap.to(circle.current, { scale: step.scale, duration: step.sec, ease: step.ease });
        };
        if (circle.current) gsap.set(circle.current, { scale: 1 });
        setView({ left, phase, msg, done: false });
        animate();
        const timer = setInterval(() => {
            left -= 1;
            phaseLeft -= 1;
            if (phaseLeft <= 0) {
                phase = (phase + 1) % BREATH_CYCLE.length;
                phaseLeft = BREATH_CYCLE[phase].sec;
                msg += 1;
                if (left > 0) animate();
            }
            if (left <= 0) {
                clearInterval(timer);
                tween?.kill();
                if (circle.current) gsap.to(circle.current, { scale: 1, duration: 0.5 });
                setView({ left: 0, phase, msg, done: true });
                return;
            }
            setView({ left, phase, msg, done: false });
        }, 1000);
        return () => {
            clearInterval(timer);
            tween?.kill();
        };
    }, [open]);

    const step = BREATH_CYCLE[view.phase];
    const shown = Math.max(0, view.left);
    return (
        <Modal open={open} onClose={onClose} overlayClass="z-[75] p-4 bg-black/50" id="craving-modal" labelledBy="craving-phase-label">
            <div className="modal-glass max-w-md w-full p-6 text-center">
                <p className="text-on-glass font-semibold text-lg mb-1" id="craving-phase-label" aria-live="polite">{view.done ? 'Done' : step.name}</p>
                <p className="text-on-glass-muted text-sm mb-4 min-h-[2.5rem]" id="craving-motivate">{CRAVING_MESSAGES[view.msg % CRAVING_MESSAGES.length]}</p>
                <div className="flex justify-center mb-4">
                    <div id="craving-breath-circle" className="craving-breath-circle" ref={circle} />
                </div>
                <p className="text-3xl font-mono text-on-glass mb-2" id="craving-session-timer">{Math.floor(shown / 60)}:{String(shown % 60).padStart(2, '0')}</p>
                <p className="text-xs text-on-glass-muted mb-4" id="craving-phase-hint">{view.done ? 'Nice work — the wave passed.' : step.hint}</p>
                <button type="button" id="craving-close" className="btn-gradient" onClick={onClose}>Close</button>
            </div>
        </Modal>
    );
}

const FEELINGS = [['good', 'Good'], ['okay', 'Okay'], ['low', 'Low'], ['stressed', 'Stressed']];

function ReflectionModal({ open, onClose }) {
    const { d, apply, alert } = useDash();
    const [feeling, setFeeling] = useState(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) {
            setFeeling(null);
            setNote('');
        }
    }, [open]);

    const save = async () => {
        setBusy(true);
        try {
            const data = await api.post('/api/habit/reflection', { feeling, note });
            onClose();
            apply(data);
        } catch (err) {
            alert(err.message || 'Save failed');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal open={open} onClose={onClose} overlayClass="z-[75] p-4 bg-black/50" id="reflection-modal" labelledBy="reflection-title">
            <div className="modal-glass max-w-md w-full p-6">
                <p className="text-on-glass font-semibold mb-1" id="reflection-title">Daily reflection</p>
                <p className="text-sm text-on-glass-muted mb-4" id="reflection-cigs-line">You smoked {d.today} today.</p>
                <p className="text-xs font-medium text-on-glass-muted mb-2">How do you feel?</p>
                <div className="grid grid-cols-2 gap-2 mb-4">
                    {FEELINGS.map(([key, label]) => (
                        <button type="button" key={key} className={`trigger-pick text-sm text-on-glass reflection-feel${feeling === key ? ' is-selected' : ''}`} aria-pressed={feeling === key} onClick={() => setFeeling(key)}>{label}</button>
                    ))}
                </div>
                <label className="text-xs text-on-glass-muted block mb-1" htmlFor="reflection-note">Note (optional)</label>
                <textarea id="reflection-note" rows={3} className="sx-input sx-input--sm w-full" value={note} onChange={(e) => setNote(e.target.value)} />
                <div className="flex gap-2 mt-4">
                    <button type="button" id="reflection-save" className="btn-gradient flex-1" onClick={save} disabled={busy}>Save</button>
                    <button type="button" id="reflection-cancel" className="text-sm text-on-glass-muted px-3" onClick={onClose}>Cancel</button>
                </div>
            </div>
        </Modal>
    );
}

function CoachChat() {
    const [open, setOpen] = useState(false);
    const [thread, setThread] = useState([]);
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);

    const sendMessage = async () => {
        const message = text.trim();
        if (!message || busy) return;
        setThread((t) => [...t, { who: 'you', text: message }]);
        setText('');
        setBusy(true);
        try {
            const res = await api.post('/api/habit/coach', { message });
            if (res.reply) setThread((t) => [...t, { who: 'coach', text: res.reply }]);
        } catch (err) {
            setThread((t) => [...t, { who: 'error', text: err.message }]);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="dash-card__foot">
            <button type="button" id="habit-coach-toggle" className="habit-coach-toggle" aria-expanded={open} aria-controls="habit-coach-panel" onClick={() => setOpen((o) => !o)}>
                <Icon name="message-circle" /> AI coach chat
            </button>
            {open ? (
                <div id="habit-coach-panel" className="mt-3 space-y-2">
                    <div id="habit-coach-thread" className="habit-coach-thread space-y-2" aria-live="polite">
                        {thread.map((m, i) =>
                            m.who === 'error' ? (
                                <div className="sx-error" key={i}>{m.text}</div>
                            ) : (
                                <div className={`habit-coach-msg${m.who === 'coach' ? ' habit-coach-msg--coach' : ''}`} key={i}>
                                    <strong>{m.who === 'coach' ? 'Coach:' : 'You:'}</strong> {m.text}
                                </div>
                            ),
                        )}
                    </div>
                    <form className="habit-coach-row" onSubmit={(e) => { e.preventDefault(); sendMessage(); }}>
                        <label htmlFor="habit-coach-input" className="sx-visually-hidden">Message to the coach</label>
                        <input type="text" id="habit-coach-input" className="sx-input sx-input--sm" placeholder="Type how you feel…" value={text} onChange={(e) => setText(e.target.value)} />
                        <button type="submit" id="habit-coach-send" className="sx-btn sx-btn--primary sx-btn--sm" disabled={busy}>Send</button>
                    </form>
                </div>
            ) : null}
        </div>
    );
}

/** 3. Control score, quick tools and challenges. */
export default function HabitControl() {
    const { d, send, apply, alert } = useDash();
    const h = d.habit || {};
    const risk = h.health_risk || { level: 'low', label: 'Low', pct: 0 };
    const score = Number(h.control_score) || 0;
    const [craving, setCraving] = useState(false);
    const [reflecting, setReflecting] = useState(false);

    const startFocus = () => {
        const raw = window.prompt('Focus lock minutes (5–180)', '25');
        if (raw === null) return;
        const minutes = Math.min(180, Math.max(5, parseInt(raw, 10) || 25));
        send('post', '/api/habit/focus', { minutes });
    };

    const spendFreeze = async () => {
        try {
            const data = await api.post('/api/habit/streak-freeze');
            apply(data);
            if (data.message) alert(data.message);
        } catch (err) {
            alert(err.message || 'Freeze not available');
        }
    };

    const microText = h.micro_goal?.text || '';

    return (
        <>
            <div id="habit-control-root" className="habit-control-root">
                <div className="habit-grid">
                    <div className="premium-glass-card habit-glass-card dash-card js-reveal">
                        <CardHead aside={<span className="habit-score-value sx-num" id="habit-score-label">{score}/{h.control_score_max || 100}</span>}>
                            <h3 className="dash-card__title"><Icon name="gauge" />Control score</h3>
                        </CardHead>
                        <div className="premium-progress-track habit-score-track">
                            <Fill id="habit-score-fill" pct={score} tone={h.control_score_bar_class || 'safe'} />
                        </div>
                        <p className="dash-card__note" id="habit-score-hint">Based on limit, gaps, and yesterday’s score.</p>
                    </div>

                    <div className="premium-glass-card habit-glass-card dash-card js-reveal">
                        <CardHead><h3 className="dash-card__title"><Icon name="activity" />Health risk meter</h3></CardHead>
                        <div className="habit-gauge-wrap" aria-hidden="true">
                            <svg className="habit-gauge-svg" viewBox="0 0 120 72">
                                <path className="habit-gauge-bg" d="M 12 60 A 48 48 0 0 1 108 60" fill="none" strokeWidth="8" strokeLinecap="round" />
                                <path id="habit-gauge-arc" className={`habit-gauge-arc habit-gauge-arc--${risk.level || 'low'}`} d="M 12 60 A 48 48 0 0 1 108 60" fill="none" strokeWidth="8" strokeLinecap="round" strokeDasharray={GAUGE_LEN} strokeDashoffset={GAUGE_LEN - (Math.min(100, risk.pct || 0) / 100) * GAUGE_LEN} />
                            </svg>
                            <div className="habit-gauge-label" id="habit-risk-label">{risk.label}</div>
                        </div>
                        <p className="sx-visually-hidden">Health risk: {risk.label}</p>
                        <p className="dash-card__note text-center">From today vs limit and weekly trend</p>
                    </div>

                    <div className="premium-glass-card habit-glass-card dash-card js-reveal">
                        <CardHead><h3 className="dash-card__title"><Icon name="target" />Micro goal</h3></CardHead>
                        <p className="dash-card__lead" id="habit-micro-text">{microText}</p>
                        <button type="button" id="habit-btn-adopt-goal" className="sx-link-btn mt-3" onClick={() => microText.trim() && send('post', '/api/habit/goal', { goal: microText.trim() })}>Add to my goals</button>
                        <ul className="habit-goals" id="habit-goals-list">
                            {(h.goals_active || []).map((g) => (
                                <li key={g.id}>
                                    <span>{g.goal}</span>
                                    <button type="button" className="habit-goal-done" onClick={() => send('post', `/api/habit/goal/${g.id}/complete`)}>Done</button>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                <div className="premium-glass-card habit-glass-card dash-card js-reveal">
                    <CardHead><h3 className="dash-card__title"><Icon name="life-buoy" />Tools for right now</h3></CardHead>
                    <div className="habit-actions mt-4">
                        <button type="button" id="habit-btn-craving" className="habit-action-btn habit-action-btn--primary" onClick={() => setCraving(true)}><Icon name="heart-pulse" /> I’m craving</button>
                        <button type="button" id="habit-btn-breathe" className="habit-action-btn" onClick={() => setCraving(true)}><Icon name="wind" /> Breathing</button>
                        <button type="button" id="habit-btn-focus" className="habit-action-btn" onClick={startFocus}><Icon name="moon" /> Focus mode</button>
                        <button type="button" id="habit-btn-freeze" className="habit-action-btn" disabled={!h.streak_freeze_eligible} onClick={spendFreeze}>
                            <Icon name="snowflake" /> Use freeze <span id="habit-freeze-balance" className="sx-num">({h.streak_freezes_balance ?? 0})</span>
                        </button>
                        <button type="button" id="habit-btn-reflection" className="habit-action-btn" onClick={() => setReflecting(true)}><Icon name="pen-line" /> Daily reflection</button>
                    </div>
                    <CoachChat />
                </div>

                <div className="habit-grid habit-grid--two">
                    <div className="premium-glass-card habit-glass-card dash-card js-reveal">
                        <CardHead><h3 className="dash-card__title"><Icon name="flag" />Challenges</h3></CardHead>
                        <div className="mt-4" id="habit-challenges-list">
                            {(h.challenges || []).map((ch) => (
                                <div className="habit-challenge-row" key={ch.key}>
                                    <div className="habit-challenge-row__top">
                                        <span>{ch.label}</span>
                                        <span className="sx-num">{ch.progress}/{ch.target}</span>
                                    </div>
                                    <div className="premium-progress-track">
                                        <div className="premium-progress-fill safe habit-challenge-bar" style={{ width: `${Math.min(100, ch.pct)}%` }} />
                                    </div>
                                    <p className="dash-card__note">{ch.description}</p>
                                    {!ch.started ? <button type="button" className="habit-challenge-start sx-link-btn mt-2" onClick={() => send('post', '/api/habit/challenge', { challenge_key: ch.key })}>Start</button> : null}
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="premium-glass-card habit-glass-card dash-card js-reveal">
                        <CardHead><h3 className="dash-card__title"><Icon name="gift" />Reward tiers (today’s spend)</h3></CardHead>
                        <ul className="habit-tiers" id="habit-reward-tiers">
                            {(h.reward_tiers || []).map((tier, i) => (
                                <li key={i}><span>{tier.icon} {tier.label}</span><span className="sx-num">{tier.progress_pct}%</span></li>
                            ))}
                        </ul>
                        <div className="dash-card__foot">
                            <p className="dash-mini-label">Score history (7d)</p>
                            <div className="habit-mini-chart" id="habit-score-spark">
                                {(h.score_history || []).map((pt) => {
                                    const height = Math.min(100, parseInt(pt.score, 10) || 0);
                                    return (
                                        <div className="habit-spark-col" title={`${pt.date} — ${height}`} key={pt.date}>
                                            <span className="habit-spark-bar" style={{ height: `${Math.max(4, height)}%` }} />
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <CravingModal open={craving} onClose={() => setCraving(false)} />
            <ReflectionModal open={reflecting} onClose={() => setReflecting(false)} />
        </>
    );
}
