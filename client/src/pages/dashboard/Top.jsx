import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import Icon from '../../components/Icon.jsx';
import ChartCanvas, { chartCommon } from '../../components/ChartCanvas.jsx';
import { useAuth } from '../../lib/auth.jsx';
import { prefersReducedMotion } from '../../lib/hooks.js';
import { useDash, useNow, useSynced, AnimatedNumber, Fill, CardHead, formatHMS, formatTargetGap, playBeep } from './shared.jsx';

const GAP_CIRC = 2 * Math.PI * 40;

function greeting() {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    return hour < 17 ? 'Good afternoon' : 'Good evening';
}

/** 1. Today: the number, the limit and the two things you can do about it: log one, or get help with a craving. */
export function Today() {
    const { d, send, smokeLocked, openSmoke, openSos } = useDash();
    const { user } = useAuth();
    const [limit, setLimit] = useSynced(d.daily_limit);
    const firstName = String(user?.name || '').trim().split(/\s+/)[0] || '';
    const dateLine = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

    return (
        <section id="dash-today" className="dash-today js-reveal" aria-labelledby="dash-today-title">
            <div className="dash-today__main">
                <p className="sx-eyebrow">{dateLine}</p>
                <h1 id="dash-today-title" className="dash-today__title">{greeting()}{firstName ? `, ${firstName}` : ''}.</h1>
                <p className="dash-today__motivation" id="motivation-text">{d.motivation}</p>

                <div id="tour-progress-section" className="dash-today__meter">
                    <div className="dash-today__count">
                        <p className="dash-count">
                            <span className="dash-count__num sx-num"><AnimatedNumber id="val-today" value={d.today} /></span>
                            <span className="dash-count__label">cigarettes today</span>
                        </p>
                        <p className="dash-count__pct"><span className="sx-num" id="val-progress-text">{d.progress}</span>% of your limit</p>
                    </div>
                    <div className="premium-progress-track dash-today__bar" role="presentation">
                        <Fill id="progress-fill" pct={d.progress} tone={d.bar_class} duration={0.9} />
                    </div>
                    <p className="dash-today__hint" id="el-reminder-hint">{d.reminder_hint}</p>
                </div>

                <div className="dash-today__actions">
                    <button
                        type="button"
                        id="btn-smoke"
                        className={`sx-btn sx-btn--primary sx-btn--lg premium-btn-smoke btn-smoke js-btn-smoke${smokeLocked ? ' opacity-50 cursor-not-allowed' : ''}`}
                        aria-disabled={smokeLocked ? 'true' : 'false'}
                        onClick={(e) => openSmoke(e.currentTarget)}
                    >
                        <Icon name="plus" className="w-5 h-5" />
                        <span>I Smoked</span>
                    </button>
                    <button type="button" id="btn-sos" className="sx-btn sx-btn--ghost sx-btn--lg premium-btn-sos" onClick={openSos}>
                        <Icon name="life-buoy" className="w-5 h-5" />
                        <span>Craving SOS</span>
                    </button>
                </div>

                <label className="sx-check dash-today__quit">
                    <input type="checkbox" id="toggle-quit" checked={!!d.quit_mode} onChange={(e) => send('patch', '/api/settings', { quit_mode: e.target.checked })} />
                    <span>Quit mode (strict alerts + sound at limit)</span>
                </label>
            </div>

            <div id="tour-settings-strip" className="dash-today__stats">
                <div className="dash-stat">
                    <span className="dash-stat__icon dash-stat__icon--clay" aria-hidden="true"><Icon name="target" /></span>
                    <label className="dash-stat__label" htmlFor="input-limit">Daily limit</label>
                    <div className="dash-stat__edit">
                        <input type="number" min="0" max="500" inputMode="numeric" id="input-limit" className="sx-input sx-input--sm dash-stat__input sx-num" value={limit ?? ''} onChange={(e) => setLimit(e.target.value)} />
                        <button type="button" id="btn-save-limit" className="sx-link-btn" onClick={() => send('patch', '/api/settings/limit', { daily_limit: parseInt(limit, 10) })}>Save</button>
                    </div>
                </div>
                <div className="dash-stat">
                    <span className="dash-stat__icon dash-stat__icon--sage" aria-hidden="true"><Icon name="hourglass" /></span>
                    <p className="dash-stat__label">Remaining</p>
                    <p className="dash-stat__value sx-num"><AnimatedNumber id="val-remaining" value={d.remaining} /></p>
                </div>
                <div className="dash-stat">
                    <span className="dash-stat__icon dash-stat__icon--amber" aria-hidden="true"><Icon name="flame" /></span>
                    <p className="dash-stat__label">Streak</p>
                    <p className="dash-stat__value sx-num"><span id="val-streak">{d.streak_under_limit}</span> <small>days</small></p>
                </div>
            </div>
        </section>
    );
}

/** Jump links: the dashboard is long, so every part is one tap away. */
export function JumpNav() {
    const links = [
        ['dash-gaps', 'timer', 'Gaps'],
        ['dash-control', 'gauge', 'Control'],
        ['dash-delay', 'wind', 'Delay'],
        ['dash-health', 'heart-pulse', 'Health & money'],
        ['section-achievements', 'award', 'Achievements'],
        ['section-calendar', 'calendar', 'Calendar'],
    ];
    const go = (e, id) => {
        const el = document.getElementById(id);
        if (!el) return;
        e.preventDefault();
        el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
        window.history.replaceState(null, '', `#${id}`);
    };
    return (
        <nav className="dash-jump" aria-label="Dashboard sections">
            {links.map(([id, icon, label]) => (
                <a href={`#${id}`} className="dash-jump__link" key={id} onClick={(e) => go(e, id)}>
                    <Icon name={icon} />{label}
                </a>
            ))}
        </nav>
    );
}

/** 2. Gaps: the live timer since the last cigarette and the cooldown the person is aiming for. */
export function Gaps() {
    const { d, send } = useDash();
    const gt = d.gap_tracker || {};
    const lastAt = gt.last_smoked_at ? new Date(gt.last_smoked_at).getTime() : null;
    const target = gt.target_seconds != null ? parseInt(gt.target_seconds, 10) : null;
    const now = useNow(!!lastAt);

    const elapsed = lastAt ? Math.max(0, Math.floor((now - lastAt) / 1000)) : 0;
    const hasTarget = !!lastAt && !!target && target >= 1;
    const pct = hasTarget ? Math.min(100, (elapsed / target) * 100) : 0;
    const phase = !hasTarget ? 'none' : elapsed >= target ? 'achieved' : pct >= 70 ? 'close' : 'early';
    const tone = phase === 'achieved' || phase === 'none' ? 'safe' : phase === 'close' ? 'warning' : 'danger';

    const targetMinutes = gt.target_gap_minutes != null && gt.target_gap_minutes > 0 ? parseInt(gt.target_gap_minutes, 10) : null;
    const [hours, setHours] = useSynced(targetMinutes != null ? String(Math.floor(targetMinutes / 60)) : '');
    const [mins, setMins] = useSynced(targetMinutes != null ? String(targetMinutes % 60) : '');

    const timerRef = useRef(null);
    const cardRef = useRef(null);
    const funkyRef = useRef(null);
    const trendRef = useRef(null);
    const prevPhase = useRef(gt.control_phase || 'none');

    // A soft tick on the clock each second.
    useEffect(() => {
        if (!lastAt || !timerRef.current || prefersReducedMotion()) return;
        gsap.killTweensOf(timerRef.current);
        gsap.fromTo(timerRef.current, { scale: 1.02, opacity: 0.88 }, { scale: 1, opacity: 1, duration: 0.22, ease: 'power2.out' });
    }, [elapsed, lastAt]);

    // Reaching the cooldown is the moment worth marking.
    useEffect(() => {
        const prev = prevPhase.current;
        prevPhase.current = phase;
        if (!(prev === 'early' || prev === 'close') || phase !== 'achieved') return;
        playBeep();
        if (prefersReducedMotion()) return;
        if (cardRef.current) {
            gsap.timeline()
                .to(cardRef.current, { boxShadow: '0 0 48px rgba(52, 178, 138, 0.45)', duration: 0.35, ease: 'power2.out' })
                .to(cardRef.current, { boxShadow: 'none', duration: 1.4, ease: 'power2.inOut', clearProps: 'boxShadow' });
        }
        if (funkyRef.current) gsap.fromTo(funkyRef.current, { scale: 0.98, opacity: 0.7 }, { scale: 1, opacity: 1, duration: 0.5, ease: 'elastic.out(1,0.6)' });
    }, [phase]);

    // A logged cigarette restarts the cooldown, so the next reach counts again.
    useEffect(() => {
        prevPhase.current = gt.control_phase || 'none';
    }, [gt.last_smoked_at, gt.target_seconds, gt.control_phase]);

    const firstText = useRef(true);
    useEffect(() => {
        if (firstText.current) {
            firstText.current = false;
            return;
        }
        if (prefersReducedMotion()) return;
        if (funkyRef.current) gsap.fromTo(funkyRef.current, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' });
        if (trendRef.current) gsap.fromTo(trendRef.current, { opacity: 0, x: -8 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power2.out', clearProps: 'opacity,transform' });
    }, [gt.funky_message, gt.trend_message]);

    const saveTarget = () => {
        const total = (parseInt(hours, 10) || 0) * 60 + (parseInt(mins, 10) || 0);
        send('patch', '/api/settings', { target_gap_minutes: total > 0 ? total : 0 });
    };

    return (
        <section id="dash-gaps" className="dash-section" aria-labelledby="dash-gaps-title">
            <header className="dash-section__head">
                <h2 id="dash-gaps-title" className="dash-section__title">Between cigarettes</h2>
                <p className="dash-section__sub">The longer the gap, the weaker the habit. Watch it grow.</p>
            </header>

            <div className="gap-premium-grid">
                <div className="premium-glass-card dash-card js-reveal js-chart-reveal" id="gap-tracker-card">
                    <CardHead aside={<span className="sx-pill sx-pill--sage"><span className="dash-live-dot" aria-hidden="true" />Live</span>}>
                        <h3 className="dash-card__title"><Icon name="timer" />Time Gap Tracker</h3>
                    </CardHead>
                    <p className="dash-card__sub">Gaps between smokes today — stay aware, stay in charge.</p>
                    <div className="gap-timer-row">
                        <span className="gap-timer-label" id="el-gap-timer-label">Time since last cigarette</span>
                        <span className="gap-timer-mono sx-num" id="el-gap-live-timer" ref={timerRef}>{lastAt ? formatHMS(elapsed) : '—'}</span>
                    </div>
                    <p className="dash-card__note" id="el-gap-trend" data-trend={gt.trend || 'unknown'} ref={trendRef}>{gt.trend_message || ''}</p>
                    <div className="gap-stat-grid">
                        <div className="gap-stat-pill"><span>Last gap</span><strong className="sx-num" id="val-gap-last">{gt.last_gap_label || '—'}</strong></div>
                        <div className="gap-stat-pill"><span>Avg gap (today)</span><strong className="sx-num" id="val-gap-avg">{gt.avg_gap_label || '—'}</strong></div>
                        <div className="gap-stat-pill"><span>Longest (today)</span><strong className="sx-num" id="val-gap-longest">{gt.longest_gap_label || '—'}</strong></div>
                    </div>
                    <div className="gap-chart-wrap chart-wrap">
                        <ChartCanvas
                            id="chartGapToday"
                            type="line"
                            labels={gt.chart_labels || []}
                            data={gt.chart_gaps_minutes || []}
                            dataset={{ label: 'Gap (min)', borderColor: '#7C7BF5', backgroundColor: 'rgba(124, 123, 245, 0.14)', fill: true, tension: 0.35, borderWidth: 2 }}
                            options={{ ...chartCommon, scales: { x: { grid: { display: false } }, y: { beginAtZero: true } } }}
                        />
                    </div>
                </div>

                <div className="premium-glass-card dash-card js-reveal" id="gap-control-card" ref={cardRef}>
                    <CardHead><h3 className="dash-card__title"><Icon name="shield-check" />Gap Control Mode</h3></CardHead>
                    <p className="dash-card__sub">Set a cooldown. We’ll hype you up while you wait.</p>

                    <div className="gap-control-body">
                        <div className="gap-circular-wrap" aria-hidden="true">
                            <svg className="gap-circular-svg" viewBox="0 0 100 100">
                                <circle className="gap-circular-bg" cx="50" cy="50" r="40" />
                                <circle id="el-gap-circular-prog" className={`gap-circular-prog gap-circular-prog--${tone}`} cx="50" cy="50" r="40" strokeDasharray={GAP_CIRC} strokeDashoffset={GAP_CIRC * (1 - pct / 100)} />
                            </svg>
                            <div className="gap-circular-label">
                                <span className="gap-circular-pct sx-num" id="el-gap-circular-pct">{hasTarget ? `${pct.toFixed(1)}%` : '0%'}</span>
                                <span className="gap-circular-sub">to cooldown</span>
                            </div>
                        </div>
                        <div className="gap-control-side">
                            <div className="gap-stat-grid gap-stat-grid--two">
                                <div className="gap-stat-pill"><span>Target gap</span><strong className="sx-num" id="el-gap-target-label">{formatTargetGap(gt.target_gap_minutes)}</strong></div>
                                <div className="gap-stat-pill"><span>Remaining</span><strong className="sx-num" id="el-gap-remaining-value">{hasTarget ? formatHMS(Math.max(0, target - elapsed)) : '—'}</strong></div>
                            </div>
                            <div className="premium-progress-track">
                                <div id="el-gap-control-bar-fill" className={`premium-progress-fill ${tone}`} style={{ width: `${pct}%` }} />
                            </div>
                        </div>
                    </div>

                    <fieldset className="dash-fieldset">
                        <legend>Set Your Cooldown Gap</legend>
                        <div className="gap-target-inputs">
                            <div className="sx-field">
                                <label className="dash-mini-label" htmlFor="input-gap-hours">Hours</label>
                                <input type="number" min="0" max="168" inputMode="numeric" id="input-gap-hours" className="sx-input sx-input--sm dash-num-input sx-num" value={hours} onChange={(e) => setHours(e.target.value)} />
                            </div>
                            <div className="sx-field">
                                <label className="dash-mini-label" htmlFor="input-gap-mins">Minutes</label>
                                <input type="number" min="0" max="59" inputMode="numeric" id="input-gap-mins" className="sx-input sx-input--sm dash-num-input sx-num" value={mins} onChange={(e) => setMins(e.target.value)} />
                            </div>
                            <button type="button" id="btn-save-gap-target" className="sx-link-btn" onClick={saveTarget}>Save target</button>
                        </div>
                    </fieldset>

                    <div className={`gap-funky-box${phase === 'achieved' ? ' gap-funky-box--glow' : ''}`} id="el-gap-funky" ref={funkyRef}>
                        {gt.funky_message || ''}
                    </div>
                </div>
            </div>
        </section>
    );
}
