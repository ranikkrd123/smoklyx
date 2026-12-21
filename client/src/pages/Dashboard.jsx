import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import gsap from 'gsap';
import Modal from '../components/Modal.jsx';
import Icon from '../components/Icon.jsx';
import { useAlert } from '../components/Alert.jsx';
import { api } from '../lib/api.js';
import { useAuth, DASH_CACHE_KEY } from '../lib/auth.jsx';
import { dashActions } from '../lib/store.js';
import { postOrQueue, showLocalNotification, showToast } from '../lib/pwa.js';
import { PageState } from '../lib/page.jsx';
import { useTitle, prefersReducedMotion } from '../lib/hooks.js';
import { DashContext, lockTimeMs, lockReason, playBeep } from './dashboard/shared.jsx';
import { Today, JumpNav, Gaps } from './dashboard/Top.jsx';
import HabitControl from './dashboard/HabitControl.jsx';
import NextGen, { MindReset, DelaySuccessModal, DelayFailModal, DelayInterruptModal } from './dashboard/NextGen.jsx';
import { HealthMoney, Achievements, Calendar, LeaderStrip } from './dashboard/Lower.jsx';
import '../styles/dashboard-premium.css';
import '../styles/extras.css';

const TRIGGERS = [['stress', 'Stress'], ['boredom', 'Boredom'], ['after_food', 'After food'], ['social', 'Social'], ['habit', 'Habit']];
const LOCK_FIELDS = ['panic_locked_until', 'focus_locked_until', 'delay_locked_until'];

const MOODS = [['calm', 'Calm'], ['stressed', 'Stressed'], ['anxious', 'Anxious'], ['bored', 'Bored'], ['tired', 'Tired'], ['happy', 'Happy'], ['sad', 'Sad'], ['angry', 'Angry']];

/** Picking a trigger logs the cigarette. The mood and note above it are optional and go along with it. */
function TriggerModal({ open, onClose, onPick }) {
    const [more, setMore] = useState(false);
    const [mood, setMood] = useState(null);
    const [note, setNote] = useState('');
    useEffect(() => {
        if (!open) return;
        setMore(false);
        setMood(null);
        setNote('');
    }, [open]);

    return (
        <Modal open={open} onClose={onClose} id="trigger-modal" labelledBy="trigger-modal-title">
            <div className="modal-glass max-w-md w-full p-6">
                <p className="text-on-glass font-semibold mb-4" id="trigger-modal-title">What triggered this cigarette?</p>
                {more ? (
                    <div className="journal-extra">
                        <p className="dash-mini-label" id="trigger-mood-label">How are you feeling? (optional)</p>
                        <div className="journal-moods" role="group" aria-labelledby="trigger-mood-label">
                            {MOODS.map(([key, label]) => (
                                <button type="button" key={key} className={`journal-mood${mood === key ? ' is-selected' : ''}`} aria-pressed={mood === key} onClick={() => setMood(mood === key ? null : key)}>{label}</button>
                            ))}
                        </div>
                        <label className="dash-mini-label" htmlFor="trigger-note">Note (optional)</label>
                        <textarea id="trigger-note" rows={2} maxLength={280} className="sx-input sx-input--sm w-full" placeholder="What was going on?" value={note} onChange={(e) => setNote(e.target.value)} />
                        <p className="dash-card__note">Now pick the trigger to save it.</p>
                    </div>
                ) : (
                    <button type="button" id="trigger-add-note" className="sx-link-btn journal-open" onClick={() => setMore(true)}><Icon name="pen-line" />Add a mood or note</button>
                )}
                <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
                    {TRIGGERS.map(([key, label]) => (
                        <button type="button" key={key} className={`trigger-pick text-sm text-on-glass${key === 'habit' ? ' col-span-2' : ''}`} onClick={() => onPick(key, { mood, note: note.trim() || null })}>{label}</button>
                    ))}
                </div>
                <button type="button" id="trigger-cancel" className="mt-4 w-full text-sm text-on-glass-muted hover:text-on-glass" onClick={onClose}>Cancel</button>
            </div>
        </Modal>
    );
}

/** Ten quiet minutes with a breathing circle; logging is paused while it runs. */
function PanicModal({ open, onClose, onFinished }) {
    const [left, setLeft] = useState(600);
    const finished = useRef(onFinished);
    finished.current = onFinished;

    useEffect(() => {
        if (!open) return undefined;
        let remaining = 600;
        setLeft(remaining);
        const timer = setInterval(() => {
            remaining -= 1;
            setLeft(remaining);
            if (remaining <= 0) {
                clearInterval(timer);
                finished.current();
            }
        }, 1000);
        return () => clearInterval(timer);
    }, [open]);

    const shown = Math.max(0, left);
    return (
        <Modal open={open} onClose={onClose} id="panic-modal" labelledBy="panic-modal-title">
            <div className="modal-glass max-w-sm w-full p-8 text-center">
                <div className="flex justify-center mb-6"><div className="breathe-ring" /></div>
                <p className="text-on-glass font-semibold text-lg mb-2" id="panic-modal-title">Breathe with the circle</p>
                <p className="text-on-glass-muted text-sm mb-4" id="panic-motivate">You are stronger than the urge.</p>
                <p className="text-3xl font-mono text-on-glass mb-4" id="panic-timer">{Math.floor(shown / 60)}:{String(shown % 60).padStart(2, '0')}</p>
                <p className="text-xs text-on-glass-muted">Logging is paused for 10 minutes.</p>
                <button type="button" id="panic-close" className="btn-gradient mt-6" onClick={onClose}>Close</button>
            </div>
        </Modal>
    );
}

/** Cards rise a little as they scroll into view. */
function useReveals(ready) {
    const root = useRef(null);
    useEffect(() => {
        if (!ready || !root.current || prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return undefined;
        const els = [...root.current.querySelectorAll('.js-reveal')];
        const io = new IntersectionObserver(
            (entries, obs) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    obs.unobserve(entry.target);
                    const delay = Math.min(els.indexOf(entry.target) * 0.02, 0.18);
                    gsap.from(entry.target, { y: 18, duration: 0.4, ease: 'power2.out', delay, clearProps: 'transform' });
                });
            },
            { rootMargin: '0px 0px -56px 0px', threshold: 0.02 },
        );
        els.forEach((el) => io.observe(el));
        return () => io.disconnect();
    }, [ready]);
    return root;
}

export default function Dashboard() {
    useTitle('Dashboard');
    const alert = useAlert();
    const { user, setUser } = useAuth();
    const [params, setParams] = useSearchParams();

    const [page, setPage] = useState(null);
    const [d, setD] = useState(null);
    const [error, setError] = useState(null);

    const [triggerOpen, setTriggerOpen] = useState(false);
    const [panicOpen, setPanicOpen] = useState(false);
    const [interruptOpen, setInterruptOpen] = useState(false);
    const [mindOpen, setMindOpen] = useState(false);
    const [failOpen, setFailOpen] = useState(false);
    const [success, setSuccess] = useState(null);
    const [, tick] = useState(0);

    const userId = user?.id;
    const loadPage = useCallback(async () => {
        let data;
        try {
            data = await api.get('/api/pages/dashboard');
            // Kept on the device so the dashboard can open, and a cigarette be logged, with no connection.
            try {
                localStorage.setItem(DASH_CACHE_KEY, JSON.stringify({ userId, data }));
            } catch {
                /* storage full or private mode */
            }
        } catch (err) {
            if (err.status !== 0) throw err;
            let saved = null;
            try {
                saved = JSON.parse(localStorage.getItem(DASH_CACHE_KEY) || 'null');
            } catch {
                /* unreadable */
            }
            if (!saved || saved.userId !== userId) throw err;
            // Offline: the last numbers we saw. The guided tour waits for a connection.
            data = { ...saved.data, needsTour: false };
        }
        const { dashboard, ...rest } = data;
        setPage(rest);
        return dashboard;
    }, [userId]);

    useEffect(() => {
        let cancelled = false;
        loadPage()
            .then((dashboard) => !cancelled && setD(dashboard))
            .catch((err) => !cancelled && setError(err));
        return () => {
            cancelled = true;
        };
    }, [loadPage]);

    /** Take a fresh set of numbers from the server and react to anything it flags. */
    const apply = useCallback(
        (data) => {
            if (!data) return;
            if (data.locked) {
                alert(data.message || 'Wait for the timer');
                setD((prev) => {
                    if (!prev) return prev;
                    const next = { ...prev };
                    LOCK_FIELDS.forEach((key) => {
                        if (key in data) next[key] = data[key];
                    });
                    return next;
                });
                return;
            }
            if (typeof data.today === 'undefined') return;

            const { alert: limitAlert, sound_alert: sound, limit_pushed: pushed, delay_completed: won, delay_broke: broke, delay_xp_gained: xp, delay_streak: streak, ...numbers } = data;
            setD((prev) => ({ ...prev, ...numbers }));

            if (limitAlert === 'limit' || limitAlert === 'over') {
                alert(limitAlert === 'limit' ? '🚨 Limit reached' : '⚠️ You exceeded your limit');
                if (sound) playBeep();
                // The server pushes this alert to every device. Without push, this device shows it itself.
                if (!pushed) showLocalNotification('Smokly X', limitAlert === 'limit' ? 'Limit reached' : 'You exceeded your limit');
            }
            if (won) setSuccess({ xp, streak });
            if (broke) setFailOpen(true);
        },
        [alert],
    );

    /** Call the API and apply the answer; problems are shown, not thrown. */
    const send = useCallback(
        async (method, url, body) => {
            try {
                const data = await api[method](url, body);
                apply(data);
                return data;
            } catch (err) {
                alert(err.message);
                return null;
            }
        },
        [apply, alert],
    );

    const refresh = useCallback(() => api.get('/api/dashboard').then(apply).catch(() => {}), [apply]);

    // ---- Is logging paused? ---------------------------------------------------
    const lockEnds = d ? Math.max(...LOCK_FIELDS.map((key) => lockTimeMs(d[key]))) : 0;
    const smokeLocked = lockEnds > Date.now();
    useEffect(() => {
        const wait = lockEnds - Date.now();
        if (wait <= 0) return undefined;
        // Re-check the moment the pause ends so the button wakes up by itself.
        const timer = setTimeout(() => tick((n) => n + 1), Math.min(wait + 250, 2 ** 31 - 1));
        return () => clearTimeout(timer);
    }, [lockEnds]);

    const latest = useRef(d);
    latest.current = d;

    const openSmoke = useCallback(
        (button) => {
            const now = Date.now();
            const state = latest.current;
            if (!state) return;
            if (lockTimeMs(state.delay_locked_until) > now) {
                setInterruptOpen(true);
                return;
            }
            const panicOn = lockTimeMs(state.panic_locked_until) > now;
            const focusOn = lockTimeMs(state.focus_locked_until) > now;
            if (panicOn || focusOn) {
                alert(lockReason(state, panicOn, focusOn));
                return;
            }
            if (button && !prefersReducedMotion()) {
                gsap.timeline().to(button, { scale: 0.92, duration: 0.08 }).to(button, { scale: 1, duration: 0.35, ease: 'elastic.out(1, 0.5)', clearProps: 'transform' });
            }
            setTriggerOpen(true);
        },
        [alert],
    );

    const logCigarette = async (trigger, extra = {}) => {
        setTriggerOpen(false);
        try {
            const body = { trigger_type: trigger };
            if (extra.mood) body.mood = extra.mood;
            if (extra.note) body.note = extra.note;
            const data = await postOrQueue('/api/cigarettes', body);
            if (data?.__queued) {
                // Counted here straight away; the server's numbers replace this once it has synced.
                setD((prev) => {
                    if (!prev) return prev;
                    const todayN = prev.today + 1;
                    const limit = prev.daily_limit;
                    return {
                        ...prev,
                        today: todayN,
                        remaining: Math.max(0, limit - todayN),
                        progress: limit > 0 ? Math.min(100, Math.round((todayN / limit) * 1000) / 10) : 0,
                        reminder_hint: `You have logged ${todayN} today — try to delay the next one.`,
                    };
                });
                showToast('Saved on this device. It will sync when you’re back online.');
                return;
            }
            apply(data);
            // The calendar and trigger chart count this one too.
            loadPage().catch(() => {});
        } catch (err) {
            const body = err.data || {};
            if (body.delay_interrupt) setInterruptOpen(true);
            if (body.locked) apply(body);
            else alert(err.status ? err.message : 'Could not log — check connection and try again.');
        }
    };

    const startPanic = useCallback(async () => {
        const data = await send('post', '/api/panic');
        if (data) setPanicOpen(true);
    }, [send]);

    const openMind = useCallback(() => setMindOpen(true), []);

    // The top bar and the bottom bar drive the same actions.
    const ready = !!d;
    useEffect(() => {
        if (ready) dashActions.set({ active: true, smokeLocked, openSmoke, startPanic, openMind });
    }, [ready, smokeLocked, openSmoke, startPanic, openMind]);
    useEffect(() => () => dashActions.set({ active: false, smokeLocked: false, openSmoke: null, startPanic: null, openMind: null }), []);

    // Arriving from the + button on another page opens the log dialog straight away.
    useEffect(() => {
        if (!ready || params.get('openSmoke') !== '1') return;
        const next = new URLSearchParams(params);
        next.delete('openSmoke');
        setParams(next, { replace: true });
        openSmoke(document.getElementById('btn-smoke'));
    }, [ready, params, setParams, openSmoke]);

    // Entries saved while offline have now reached the server.
    useEffect(() => {
        const onSynced = (e) => {
            if (!String(e.detail?.url || '').includes('cigarettes')) return;
            refresh();
            loadPage().catch(() => {});
        };
        window.addEventListener('smoklyx:outbox-synced', onSynced);
        return () => window.removeEventListener('smoklyx:outbox-synced', onSynced);
    }, [refresh, loadPage]);

    // First visit: the guided tour. Loaded only when needed.
    const needsTour = !!page?.needsTour;
    useEffect(() => {
        if (!ready || !needsTour) return undefined;
        let stop = null;
        let cancelled = false;
        import('./dashboard/tour.js').then(({ startTour }) => {
            if (cancelled) return;
            stop = startTour(() => {
                setPage((p) => (p ? { ...p, needsTour: false } : p));
                if (user) setUser({ ...user, is_onboarded: true });
            });
        });
        return () => {
            cancelled = true;
            stop?.();
        };
        // The signed-in person does not change while this page is open.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, needsTour]);

    const root = useReveals(ready);

    const breakDelay = () => {
        setInterruptOpen(false);
        send('post', '/api/nextgen/delay/break');
    };

    const context = useMemo(() => ({ d, page, apply, send, alert, smokeLocked, openSmoke, startPanic }), [d, page, apply, send, alert, smokeLocked, openSmoke, startPanic]);

    if (!d || !page) return <PageState error={error} />;

    return (
        <DashContext.Provider value={context}>
            <div id="dashboard-premium-root" className="dash page-enter" ref={root}>
                <div id="tour-completion-anchor" className="pointer-events-none absolute left-1/2 top-0 z-0 h-px w-px -translate-x-1/2 opacity-0" aria-hidden="true" />

                <Today />
                <JumpNav />
                <Gaps />

                <section id="dash-control" className="dash-section" aria-labelledby="dash-control-title">
                    <header className="dash-section__head">
                        <h2 id="dash-control-title" className="dash-section__title">How in control you are</h2>
                        <p className="dash-section__sub">A score from your limit and gaps, plus tools for the hard minutes.</p>
                    </header>
                    <HabitControl />
                </section>

                <section id="dash-delay" className="dash-section" aria-labelledby="dash-delay-title">
                    <header className="dash-section__head">
                        <h2 id="dash-delay-title" className="dash-section__title">Delay it, don’t fight it</h2>
                        <p className="dash-section__sub">Most cravings fade in a few minutes. Put a timer on this one.</p>
                    </header>
                    <NextGen onMind={openMind} />
                </section>

                <HealthMoney />
                <Achievements />
                <Calendar />
                <LeaderStrip />
            </div>

            <TriggerModal open={triggerOpen} onClose={() => setTriggerOpen(false)} onPick={logCigarette} />
            <PanicModal
                open={panicOpen}
                onClose={() => setPanicOpen(false)}
                onFinished={() => {
                    setPanicOpen(false);
                    refresh();
                }}
            />
            <DelayInterruptModal open={interruptOpen} onClose={() => setInterruptOpen(false)} onBreak={breakDelay} />
            <DelaySuccessModal result={success} onClose={() => setSuccess(null)} />
            <DelayFailModal open={failOpen} onClose={() => setFailOpen(false)} />
            <MindReset open={mindOpen} onClose={() => setMindOpen(false)} />
        </DashContext.Provider>
    );
}
