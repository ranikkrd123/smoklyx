import { useEffect, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { api } from '../../lib/api.js';
import { useDash, Fill, CardHead } from './shared.jsx';
import GoalsCard from './Goals.jsx';
import '../../styles/habit-control.css';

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

/** 3. Control score, goals and the tools for right now. */
export default function HabitControl() {
    const { d, send, apply, alert, openSos } = useDash();
    const h = d.habit || {};
    const score = Number(h.control_score) || 0;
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

    return (
        <>
            <div id="habit-control-root" className="habit-control-root">
                <div className="habit-grid habit-grid--two">
                    <div className="premium-glass-card habit-glass-card dash-card js-reveal">
                        <CardHead aside={<span className="habit-score-value sx-num" id="habit-score-label">{score}/{h.control_score_max || 100}</span>}>
                            <h3 className="dash-card__title"><Icon name="gauge" />Control score</h3>
                        </CardHead>
                        <div className="premium-progress-track habit-score-track">
                            <Fill id="habit-score-fill" pct={score} tone={h.control_score_bar_class || 'safe'} />
                        </div>
                        <p className="dash-card__note" id="habit-score-hint">Based on limit, gaps, and yesterday’s score.</p>
                        <div className="dash-card__foot">
                            <p className="dash-mini-label">Last 7 days</p>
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

                    <GoalsCard />
                </div>

                <div className="premium-glass-card habit-glass-card dash-card js-reveal">
                    <CardHead><h3 className="dash-card__title"><Icon name="life-buoy" />Tools for right now</h3></CardHead>
                    <div className="habit-actions mt-4">
                        <button type="button" id="habit-btn-craving" className="habit-action-btn habit-action-btn--primary" onClick={openSos}><Icon name="life-buoy" /> Craving SOS</button>
                        <button type="button" id="habit-btn-focus" className="habit-action-btn" onClick={startFocus}><Icon name="moon" /> Focus mode</button>
                        <button type="button" id="habit-btn-freeze" className="habit-action-btn" disabled={!h.streak_freeze_eligible} onClick={spendFreeze}>
                            <Icon name="snowflake" /> Use freeze <span id="habit-freeze-balance" className="sx-num">({h.streak_freezes_balance ?? 0})</span>
                        </button>
                        <button type="button" id="habit-btn-reflection" className="habit-action-btn" onClick={() => setReflecting(true)}><Icon name="pen-line" /> Daily reflection</button>
                    </div>
                    <CoachChat />
                </div>

            </div>

            <ReflectionModal open={reflecting} onClose={() => setReflecting(false)} />
        </>
    );
}
