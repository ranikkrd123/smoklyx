import { useCallback, useEffect, useRef, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import Icon from '../../components/Icon.jsx';
import { api } from '../../lib/api.js';
import { prefersReducedMotion } from '../../lib/hooks.js';
import { MIND_OPTIONS, MIND_SOUND_KEY, savedMindPick, startMindSound, stopMindSound } from './mindSound.js';
import '../../styles/sos.css';

// A craving usually peaks and fades within a few minutes. SOS gives the person something to do
// for those minutes, and asks how strong the urge is before and after so they can see it fall.

const TOOLS = [
    { key: 'breathing', icon: 'wind', title: 'Breathe', time: '60 seconds', text: 'Slow breaths with a guide.' },
    { key: 'game', icon: 'gamepad', title: 'Pop bubbles', time: '5 minutes', text: 'Keep your hands and eyes busy.' },
    { key: 'water', icon: 'glass-water', title: 'Drink water', time: '1 minute', text: 'A full glass, in slow sips.' },
    { key: 'walk', icon: 'footprints', title: 'Take a walk', time: '5 minutes', text: 'Move away from where you smoke.' },
    { key: 'sound', icon: 'brain', title: 'Calm sounds', time: '3 minutes', text: 'Quiet music and a slow circle to settle your mind.' },
];

const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

/** Counts down from `seconds` against the real clock, so a sleeping tab does not stretch it. */
function useCountdown(seconds, onDone) {
    const [left, setLeft] = useState(seconds);
    const done = useRef(onDone);
    done.current = onDone;
    useEffect(() => {
        const end = Date.now() + seconds * 1000;
        const timer = setInterval(() => {
            const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
            setLeft(remaining);
            if (remaining <= 0) {
                clearInterval(timer);
                done.current?.();
            }
        }, 250);
        return () => clearInterval(timer);
    }, [seconds]);
    return left;
}

/** Ten numbered buttons. Used twice: before and after. */
function Scale({ value, onChange, label }) {
    return (
        <div className="sos-scale" role="radiogroup" aria-label={label}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button type="button" key={n} role="radio" aria-checked={value === n} className={`sos-scale__btn${value === n ? ' is-on' : ''}`} data-level={n <= 3 ? 'low' : n <= 6 ? 'mid' : 'high'} onClick={() => onChange(n)}>
                    {n}
                </button>
            ))}
            <span className="sos-scale__end">Barely there</span>
            <span className="sos-scale__end sos-scale__end--right">Overwhelming</span>
        </div>
    );
}

function ToolFrame({ title, left, children, onBack, onDone, doneLabel = 'Done' }) {
    return (
        <div className="sos-tool">
            <div className="sos-tool__head">
                <button type="button" className="sos-back" onClick={onBack}><Icon name="arrow-left" className="w-4 h-4" />Back</button>
                {left !== undefined ? <span className="sos-timer sx-num" aria-live="off">{clock(left)}</span> : null}
            </div>
            <h3 className="sos-tool__title">{title}</h3>
            {children}
            <button type="button" className="sx-btn sx-btn--primary sx-btn--block sos-tool__done" onClick={onDone}>{doneLabel}</button>
        </div>
    );
}

// In for 4, hold for 4, out for 6. Longer breaths out are what slows the body down.
const BREATH = [
    { name: 'Breathe in', sec: 4, scale: 1 },
    { name: 'Hold', sec: 4, scale: 1 },
    { name: 'Breathe out', sec: 6, scale: 0.55 },
];
const BREATH_TOTAL = BREATH.reduce((sum, p) => sum + p.sec, 0);

function Breathing({ onBack, onDone }) {
    const left = useCountdown(60, onDone);
    // The circle starts small, so the first breath in has somewhere to grow to.
    const [started, setStarted] = useState(false);
    useEffect(() => {
        const frame = requestAnimationFrame(() => setStarted(true));
        return () => cancelAnimationFrame(frame);
    }, []);
    const into = (60 - left) % BREATH_TOTAL;
    let phase = BREATH[0];
    let phaseLeft = 0;
    for (let i = 0, t = 0; i < BREATH.length; i += 1) {
        if (into < t + BREATH[i].sec) {
            phase = BREATH[i];
            phaseLeft = t + BREATH[i].sec - into;
            break;
        }
        t += BREATH[i].sec;
    }
    return (
        <ToolFrame title="Breathe with the circle" left={left} onBack={onBack} onDone={onDone} doneLabel="I feel calmer">
            <div className="sos-breath">
                <div className="sos-breath__orb" style={{ transform: `scale(${started ? phase.scale : 0.55})`, transitionDuration: prefersReducedMotion() ? '0s' : `${phase.sec}s` }} />
            </div>
            <p className="sos-breath__phase" aria-live="polite">{phase.name}</p>
            <p className="sos-muted sx-num">{phaseLeft}</p>
        </ToolFrame>
    );
}

let bubbleId = 0;
const BUBBLE_LIFE = 2800;

/** Bubbles appear; tap them before they fade. Nothing to win, only something to do with your hands. */
function Bubbles({ onBack, onDone }) {
    const left = useCountdown(300, onDone);
    const [bubbles, setBubbles] = useState([]);
    const [score, setScore] = useState(0);

    useEffect(() => {
        const spawn = setInterval(() => {
            const now = Date.now();
            const size = 46 + Math.round(Math.random() * 30);
            setBubbles((list) => [
                ...list.filter((b) => now - b.at < BUBBLE_LIFE).slice(-7),
                { id: (bubbleId += 1), at: now, size, x: 4 + Math.random() * 78, y: 6 + Math.random() * 68, tone: Math.floor(Math.random() * 3) },
            ]);
        }, 850);
        return () => clearInterval(spawn);
    }, []);

    const pop = (id) => {
        setBubbles((list) => list.filter((b) => b.id !== id));
        setScore((n) => n + 1);
    };

    return (
        <ToolFrame title="Pop the bubbles" left={left} onBack={onBack} onDone={onDone} doneLabel="That helped">
            <div className="sos-game" aria-label="Bubble game. Tap each bubble before it fades.">
                {bubbles.map((b) => (
                    <button
                        type="button"
                        key={b.id}
                        className={`sos-bubble sos-bubble--${b.tone}`}
                        style={{ left: `${b.x}%`, top: `${b.y}%`, width: b.size, height: b.size, animationDuration: `${BUBBLE_LIFE}ms` }}
                        aria-label="Bubble"
                        onPointerDown={() => pop(b.id)}
                        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pop(b.id)}
                    />
                ))}
            </div>
            <p className="sos-muted">Popped: <strong className="sx-num">{score}</strong></p>
        </ToolFrame>
    );
}

function Water({ onBack, onDone }) {
    const left = useCountdown(60, null);
    return (
        <ToolFrame title="Drink a glass of water" left={left} onBack={onBack} onDone={onDone} doneLabel="I drank it">
            <div className="sos-big-icon"><Icon name="glass-water" /></div>
            <ol className="sos-steps">
                <li>Fill a full glass. Cold if you can.</li>
                <li>Drink it in slow sips, not all at once.</li>
                <li>Hold the glass with the hand you smoke with.</li>
            </ol>
            <p className="sos-muted">Take the whole minute. Your mouth and hands get what they were asking for.</p>
        </ToolFrame>
    );
}

const WALK_LINES = [
    [240, 'Get up and step away from where you usually smoke.'],
    [180, 'Keep going. Notice three things you can see.'],
    [120, 'Halfway. Let your shoulders drop and breathe through your nose.'],
    [60, 'Two minutes left. The urge is already weaker than when you started.'],
    [0, 'Last minute. Walk it out.'],
];

function Walk({ onBack, onDone }) {
    const left = useCountdown(300, onDone);
    const line = WALK_LINES.find(([from]) => left > from)?.[1] ?? WALK_LINES[WALK_LINES.length - 1][1];
    return (
        <ToolFrame title="Walk for five minutes" left={left} onBack={onBack} onDone={onDone} doneLabel="I walked">
            <div className="sos-big-icon"><Icon name="footprints" /></div>
            <div className="sos-walkbar" role="presentation"><span style={{ width: `${((300 - left) / 300) * 100}%` }} /></div>
            <p className="sos-walk__line" aria-live="polite">{line}</p>
            <p className="sos-muted">Indoors counts: a corridor, the stairs, around the room. Leave your cigarettes behind.</p>
        </ToolFrame>
    );
}

/** Quiet music with a slowly breathing circle. The music stops the moment the person leaves. */
function Sound({ onBack, onDone }) {
    const left = useCountdown(180, onDone);
    const [pick, setPick] = useState(savedMindPick);
    useEffect(() => {
        startMindSound(savedMindPick());
        return () => stopMindSound();
    }, []);
    const choose = (value) => {
        setPick(value);
        try {
            localStorage.setItem(MIND_SOUND_KEY, value);
        } catch {
            /* private mode */
        }
        startMindSound(value);
    };
    return (
        <ToolFrame title="Let your mind settle" left={left} onBack={onBack} onDone={onDone} doneLabel="I feel calmer">
            <div className="sos-breath">
                <div className={`sos-breath__orb${prefersReducedMotion() ? '' : ' sos-breath__orb--slow'}`} />
            </div>
            <div className="sos-sound">
                <label htmlFor="sos-sound-pick" className="dash-mini-label">Sound</label>
                <select id="sos-sound-pick" className="sx-select sx-select--sm w-full" value={pick} onChange={(e) => choose(e.target.value)}>
                    {MIND_OPTIONS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                </select>
            </div>
            <p className="sos-muted">Breathe with the circle. Nothing to do but listen.</p>
        </ToolFrame>
    );
}

const TOOL_VIEWS = { breathing: Breathing, game: Bubbles, water: Water, walk: Walk, sound: Sound };

const OUTCOMES = [
    { key: 'passed', label: 'It passed' },
    { key: 'held', label: 'Still there, but I held off' },
    { key: 'smoked', label: 'I smoked' },
];

function resultText(before, after, outcome) {
    const drop = before - after;
    if (outcome === 'smoked') return 'That happens. You stopped and tried something first, and that is the habit worth building. Log the cigarette when you are ready.';
    if (drop >= 3) return 'That is a big drop. The urge felt permanent a few minutes ago, and it was not.';
    if (drop > 0) return 'It came down. Cravings fade in waves, and you just rode one out.';
    if (drop === 0) return 'It did not move much this time, but you got through these minutes without smoking. That counts.';
    return 'It is stronger right now, and you still held off. Try another tool or start a delay timer; the wave will break.';
}

/** The whole flow: rate it, do something, rate it again. */
export default function CravingSOS({ open, onClose, onSaved }) {
    const [step, setStep] = useState('before');
    const [before, setBefore] = useState(null);
    const [after, setAfter] = useState(null);
    const [outcome, setOutcome] = useState(null);
    const [tool, setTool] = useState(null);
    const [used, setUsed] = useState([]);
    const [result, setResult] = useState(null);
    const [summary, setSummary] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const startedAt = useRef(0);

    useEffect(() => {
        if (!open) return undefined;
        setStep('before');
        setBefore(null);
        setAfter(null);
        setOutcome(null);
        setTool(null);
        setUsed([]);
        setResult(null);
        setError(null);
        startedAt.current = Date.now();
        let cancelled = false;
        api.get('/api/cravings/summary').then((s) => !cancelled && setSummary(s)).catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [open]);

    const finishTool = useCallback(() => {
        setUsed((list) => (tool && !list.includes(tool) ? [...list, tool] : list));
        setTool(null);
    }, [tool]);

    const save = async () => {
        setBusy(true);
        setError(null);
        try {
            const data = await api.post('/api/cravings', {
                intensity_before: before,
                intensity_after: after,
                outcome,
                tools: used,
                duration_seconds: Math.round((Date.now() - startedAt.current) / 1000),
            });
            setResult(data);
            setSummary(data.summary);
            setStep('result');
            onSaved?.(data);
        } catch (err) {
            setError(err.message || 'This could not be saved. Check your connection and try again.');
        } finally {
            setBusy(false);
        }
    };

    const ToolView = tool ? TOOL_VIEWS[tool] : null;

    return (
        <Modal open={open} onClose={onClose} id="sos-modal" labelledBy="sos-title" overlayClass="z-[75] p-3 sm:p-4 bg-black/60">
            <div className="modal-glass sos">
                <div className="sos__head">
                    <p className="sos__eyebrow"><Icon name="life-buoy" className="w-4 h-4" />Craving SOS</p>
                    <button type="button" className="sos__close" aria-label="Close" onClick={onClose}><Icon name="x" className="w-5 h-5" /></button>
                </div>

                {step === 'before' ? (
                    <>
                        <h2 className="sos__title" id="sos-title">How strong is the craving right now?</h2>
                        <p className="sos-muted">You do not have to fight it forever. Only for the next few minutes.</p>
                        <Scale value={before} onChange={setBefore} label="Craving strength now" />
                        <button type="button" className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block" disabled={!before} onClick={() => setStep('tools')}>Start</button>
                        {summary?.sessions ? (
                            <p className="sos__past">
                                Last 30 days: {summary.beaten} of {summary.sessions} cravings beaten
                                {summary.average_drop > 0 ? `, down ${summary.average_drop} points on average` : ''}.
                                {summary.best_tool ? ` ${summary.best_tool.label} works best for you.` : ''}
                            </p>
                        ) : null}
                    </>
                ) : null}

                {step === 'tools' && !ToolView ? (
                    <>
                        <h2 className="sos__title" id="sos-title">Pick one. Do it now.</h2>
                        <p className="sos-muted">Try one or several. When you are ready, tell us how the craving feels.</p>
                        <div className="sos-tools">
                            {TOOLS.map((t) => {
                                const done = used.includes(t.key);
                                return (
                                    <button type="button" key={t.key} className={`sos-card${done ? ' is-done' : ''}`} onClick={() => setTool(t.key)}>
                                        <span className="sos-card__icon"><Icon name={done ? 'check' : t.icon} /></span>
                                        <span className="sos-card__title">{t.title}</span>
                                        <span className="sos-card__time">{done ? 'Done' : t.time}</span>
                                        <span className="sos-card__text">{t.text}</span>
                                    </button>
                                );
                            })}
                        </div>
                        <button type="button" className={`sx-btn sx-btn--lg sx-btn--block ${used.length ? 'sx-btn--primary' : 'sx-btn--ghost'}`} onClick={() => setStep('after')}>How is it now?</button>
                    </>
                ) : null}

                {step === 'tools' && ToolView ? <ToolView onBack={() => setTool(null)} onDone={finishTool} /> : null}

                {step === 'after' ? (
                    <>
                        <h2 className="sos__title" id="sos-title">How strong is it now?</h2>
                        <p className="sos-muted">It was {before} when you started.</p>
                        <Scale value={after} onChange={setAfter} label="Craving strength now" />
                        <p className="sos__question">How did it end?</p>
                        <div className="sos-outcomes" role="radiogroup" aria-label="How did it end?">
                            {OUTCOMES.map((o) => (
                                <button type="button" key={o.key} role="radio" aria-checked={outcome === o.key} className={`sos-chip${outcome === o.key ? ' is-on' : ''}`} onClick={() => setOutcome(o.key)}>{o.label}</button>
                            ))}
                        </div>
                        {error ? <p className="sos__error" role="alert">{error}</p> : null}
                        <div className="sos__row">
                            <button type="button" className="sx-btn sx-btn--ghost" onClick={() => setStep('tools')}>Try another</button>
                            <button type="button" className="sx-btn sx-btn--primary" disabled={!after || !outcome || busy} onClick={save}>{busy ? 'Saving…' : 'Finish'}</button>
                        </div>
                    </>
                ) : null}

                {step === 'result' && result ? (
                    <>
                        <h2 className="sos__title" id="sos-title">{outcome === 'smoked' ? 'You tried first.' : 'You got through it.'}</h2>
                        <div className="sos-result" aria-label={`Craving went from ${before} to ${after}`}>
                            <span className="sos-result__num sx-num">{before}</span>
                            <span className="sos-result__arrow" aria-hidden="true">&rarr;</span>
                            <span className="sos-result__num sos-result__num--after sx-num">{after}</span>
                        </div>
                        <p className="sos__text">{resultText(before, after, outcome)}</p>
                        {result.xp > 0 ? <p className="sos__xp">+{result.xp} XP</p> : null}
                        {summary?.sessions > 1 ? <p className="sos__past">Last 30 days: {summary.beaten} of {summary.sessions} cravings beaten.</p> : null}
                        <button type="button" className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block" onClick={onClose}>Close</button>
                    </>
                ) : null}
            </div>
        </Modal>
    );
}
