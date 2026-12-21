import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import Icon from '../../components/Icon.jsx';
import ChartCanvas from '../../components/ChartCanvas.jsx';
import ShareCard, { dashboardShareCards } from '../../components/ShareCard.jsx';
import { useAuth } from '../../lib/auth.jsx';
import { isDark } from '../../lib/theme.js';
import { prefersReducedMotion } from '../../lib/hooks.js';
import { useDash, useSynced, useNow, Fill, CardHead, rupees, rupeesGrouped } from './shared.jsx';
import '../../styles/extras.css';

const GOALS = [['headphones', '🎧 Headphones'], ['phone', '📱 Phone'], ['bike', '🏍️ Bike'], ['trip', '✈️ Trip']];
const TRIGGER_COLOURS = ['#5046E5', '#0F8463', '#D99A3E', '#55557A', '#A5A8FA'];
const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 1000 },
    plugins: { legend: { display: true, position: 'bottom', labels: { boxWidth: 12, padding: 14 } } },
};

function MoneyCard() {
    const { d, send } = useDash();
    const [price, setPrice] = useSynced(d.price_per_cigarette);
    const [goalKey, setGoalKey] = useSynced(d.savings_goal_key || '');
    const [goalAmount, setGoalAmount] = useSynced(d.savings_goal_amount ?? '');
    const goal = d.savings_goal || {};

    return (
        <div className="premium-glass-card dash-card js-reveal">
            <CardHead><h3 className="dash-card__title"><Icon name="wallet" />Money (₹)</h3></CardHead>
            <dl className="dash-kv dash-kv--two">
                <div><dt>Today</dt><dd className="sx-num" id="val-spend-day">{rupees(d.daily_spend)}</dd></div>
                <div><dt>This month</dt><dd className="sx-num" id="val-spend-month">{rupees(d.monthly_spend)}</dd></div>
            </dl>
            <p className="dash-card__lead">If you quit: <strong className="sx-num" id="el-yearly-quit">{rupeesGrouped(d.yearly_if_quit)}</strong> / year saved</p>

            <div className="dash-form-row">
                <div className="sx-field">
                    <label className="dash-mini-label" htmlFor="input-price">₹ / cigarette</label>
                    <input type="number" step="0.01" min="0" inputMode="decimal" id="input-price" className="sx-input sx-input--sm dash-num-input dash-num-input--wide sx-num" value={price ?? ''} onChange={(e) => setPrice(e.target.value)} />
                </div>
                <button type="button" id="btn-save-price" className="sx-link-btn" onClick={() => send('patch', '/api/settings', { price_per_cigarette: parseFloat(price) })}>Save</button>
            </div>

            <fieldset className="dash-fieldset">
                <legend>Goal</legend>
                <div className="dash-form-row">
                    <div className="sx-field dash-form-row__grow">
                        <label className="dash-mini-label" htmlFor="select-goal-key">Saving for</label>
                        <select id="select-goal-key" className="sx-select sx-select--sm" value={goalKey} onChange={(e) => setGoalKey(e.target.value)}>
                            <option value="">None</option>
                            {GOALS.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                        </select>
                    </div>
                    <div className="sx-field">
                        <label className="dash-mini-label" htmlFor="input-goal-amount">Amount (₹)</label>
                        <input type="number" min="0" step="100" inputMode="numeric" id="input-goal-amount" placeholder="₹" className="sx-input sx-input--sm dash-num-input dash-num-input--wide sx-num" value={goalAmount} onChange={(e) => setGoalAmount(e.target.value)} />
                    </div>
                    <button
                        type="button"
                        id="btn-save-goal"
                        className="sx-link-btn"
                        onClick={() => send('patch', '/api/settings', { savings_goal_key: goalKey || null, savings_goal_amount: goalAmount === '' ? null : parseFloat(goalAmount) })}
                    >
                        Save
                    </button>
                </div>
                <div className="mt-3" id="goal-progress-wrap">
                    <p className="dash-card__note" id="el-goal-label">{goal.active ? `${goal.icon || ''} ${goal.label || ''}` : ''}</p>
                    <div className="premium-progress-track mt-1">
                        <Fill id="el-goal-bar" pct={goal.active ? goal.progress_pct : 0} />
                    </div>
                </div>
                <p className="dash-card__note sx-num">
                    <span id="el-goal-saved">{goal.active ? rupees(goal.saved, 0) : ''}</span>
                    <span id="el-goal-target">{goal.active ? ` / ${rupees(goal.amount, 0)}` : ''}</span>
                </p>
            </fieldset>
        </div>
    );
}

function ReductionCard() {
    const { d, send, alert } = useDash();
    const [days, setDays] = useState('');
    const r = d.reduction || {};
    const hasTarget = r.active && r.today_target > 0;
    const pct = hasTarget ? Math.min(100, Math.round((r.today_actual / r.today_target) * 100)) : 0;
    const over = hasTarget && r.today_actual > r.today_target;
    const line = r.active && r.compare_line ? r.compare_line : r.completed ? r.message : 'No active plan.';

    const start = () => {
        const target = parseInt(days, 10);
        if (!target || target < 7) {
            alert('Enter at least 7 days to start a plan.');
            return;
        }
        send('post', '/api/reduction-plan', { target_days: target });
    };

    return (
        <div className="premium-glass-card dash-card js-reveal" id="reduction-card">
            <CardHead><h3 className="dash-card__title"><Icon name="trending-down" />Reduction plan</h3></CardHead>
            <p className="dash-card__sub">I want to quit in X days — we set gradual daily targets.</p>
            <div className="dash-form-row">
                <div className="sx-field">
                    <label className="dash-mini-label" htmlFor="input-quit-days">Days</label>
                    <input type="number" min="7" max="730" inputMode="numeric" id="input-quit-days" placeholder="30" className="sx-input sx-input--sm dash-num-input sx-num" value={days} onChange={(e) => setDays(e.target.value)} />
                </div>
                <button type="button" id="btn-start-plan" className="sx-btn sx-btn--primary sx-btn--sm" onClick={start}>Start plan</button>
                <button type="button" id="btn-stop-plan" className="sx-link-btn sx-link-btn--danger" onClick={() => send('delete', '/api/reduction-plan')}>Stop plan</button>
            </div>
            <p className="dash-card__lead" id="el-reduction-line">{line}</p>
            <div className="premium-progress-track mt-3">
                <Fill id="el-reduction-bar" pct={pct} tone={over ? 'danger' : 'safe'} duration={0.85} />
            </div>
        </div>
    );
}

/** '12 min', '3h 20m', '5 days', '4 months' */
function shortSpan(minutes) {
    const m = Math.max(1, Math.ceil(minutes));
    if (m < 60) return `${m} min`;
    if (m < 48 * 60) return `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
    const days = Math.ceil(m / 1440);
    if (days < 60) return `${days} days`;
    return `${Math.round(days / 30)} months`;
}

/** What the body gets back, counted live from the last cigarette. */
function RecoveryCard() {
    const { d } = useDash();
    const [all, setAll] = useState(false);
    const now = useNow(true, 30000);
    const steps = d.recovery?.steps || [];
    const last = d.gap_tracker?.last_smoked_at || d.recovery?.last_smoke_at;
    const since = last ? Math.max(0, (now - new Date(last).getTime()) / 60000) : null;

    const nextIndex = since === null ? 0 : steps.findIndex((s) => since < s.minutes);
    const reached = nextIndex === -1 ? steps.length : nextIndex;
    const next = steps[reached] || null;
    const from = reached > 0 ? steps[reached - 1].minutes : 0;
    const pct = since === null ? 0 : next ? ((since - from) / (next.minutes - from)) * 100 : 100;
    // By default: the step just reached and the three ahead of it.
    const first = Math.max(0, Math.min(reached - 1, steps.length - 4));
    const shown = all ? steps : steps.slice(first, first + 4);

    let lead = 'Log your first cigarette and this timeline starts counting.';
    if (since !== null) lead = next ? `${shortSpan(since)} since your last cigarette. Next step in ${shortSpan(next.minutes - since)}.` : `${shortSpan(since)} since your last cigarette. Every step on this list is behind you.`;

    return (
        <div className="premium-glass-card dash-card js-reveal" id="recovery-card">
            <CardHead><h3 className="dash-card__title"><Icon name="heart-pulse" />Health recovery</h3></CardHead>
            <p className="dash-card__lead dash-card__lead--sage" id="el-recovery-body">{lead}</p>
            <div className="premium-progress-track mt-3" role="progressbar" aria-label="Progress to the next recovery step" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
                <Fill id="el-recovery-bar" pct={pct} />
            </div>
            <ol className="premium-recovery-timeline rec-timeline">
                {shown.map((step) => {
                    const done = since !== null && since >= step.minutes;
                    const isNext = step === next && since !== null;
                    return (
                        <li className={`premium-recovery-step rec-step${done ? ' rec-step--done' : ''}${isNext ? ' rec-step--next' : ''}`} key={step.minutes}>
                            <span className="premium-recovery-dot" aria-hidden="true">{done ? <Icon name="check" /> : null}</span>
                            <div>
                                <strong>{step.when}</strong>
                                <span>{step.label}</span>
                            </div>
                            <span className="rec-step__state sx-num">{done ? 'Reached' : since === null ? '' : `in ${shortSpan(step.minutes - since)}`}</span>
                        </li>
                    );
                })}
            </ol>
            {steps.length > 4 ? (
                <button type="button" className="sx-link-btn rec-toggle" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? 'Show less' : 'Show the whole timeline'}</button>
            ) : null}
            <p className="dash-card__note">Typical timings from stop-smoking guidance. Each cigarette starts the clock again, and every body is different.</p>
        </div>
    );
}

/** Vapes and nicotine replacement, kept beside the cigarette count and never added to it. */
function NicotineCard() {
    const { d, send } = useDash();
    const n = d.nicotine;
    if (!n?.available) return null;
    return (
        <div className="premium-glass-card dash-card js-reveal" id="nicotine-card">
            <CardHead aside={<span className="sx-pill sx-num">{n.week_total} this week</span>}>
                <h3 className="dash-card__title"><Icon name="droplets" />Other nicotine</h3>
            </CardHead>
            <p className="dash-card__sub">Vapes, gum, patches and the rest. These do not count towards your cigarette limit.</p>
            <ul className="nic-list">
                {n.kinds.map((k) => (
                    <li className="nic-row" key={k.key}>
                        <span className="nic-row__name">{k.label}</span>
                        <span className="nic-row__count sx-num" aria-label={`${k.today} today`}>{k.today}</span>
                        <button type="button" className="nic-btn" aria-label={`Remove one ${k.label}`} disabled={!k.today} onClick={() => send('delete', `/api/nicotine/${k.key}`)}><Icon name="minus" /></button>
                        <button type="button" className="nic-btn nic-btn--add" aria-label={`Log one ${k.label}`} onClick={() => send('post', '/api/nicotine', { kind: k.key })}><Icon name="plus" /></button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** 5. Health and money. */
export function HealthMoney() {
    const { d, page } = useDash();
    const insights = d.ai_insights || [];
    const triggers = page.triggers || { items: [], top_label: '' };
    return (
        <section id="dash-health" className="dash-section" aria-labelledby="dash-health-title">
            <header className="dash-section__head">
                <h2 id="dash-health-title" className="dash-section__title">Health and money</h2>
                <p className="dash-section__sub">What today costs, and what your body gets back when you wait.</p>
            </header>

            <div id="tour-analytics-section" className="dash-grid dash-grid--two">
                <div className="dash-stack">
                    <div className="premium-glass-card dash-card js-reveal">
                        <CardHead><h3 className="dash-card__title"><Icon name="clock" />Life loss (today)</h3></CardHead>
                        <p className="dash-card__sub">1 cigarette ≈ 11 minutes</p>
                        <dl className="dash-kv dash-kv--amber">
                            <div><dt>Minutes</dt><dd className="sx-num"><span id="val-life-min">{d.life.minutes}</span></dd></div>
                            <div><dt>Hours</dt><dd className="sx-num"><span id="val-life-hr">{d.life.hours}</span></dd></div>
                            <div><dt>Days</dt><dd className="sx-num"><span id="val-life-day">{d.life.days}</span></dd></div>
                        </dl>
                    </div>

                    <RecoveryCard />
                    <NicotineCard />

                    <div className="premium-glass-card dash-card js-reveal" id="ai-insights-card">
                        <CardHead><h3 className="dash-card__title"><Icon name="lightbulb" />AI coach insights</h3></CardHead>
                        <ul className="dash-insights" id="el-ai-insights-list">
                            {insights.length ? (
                                insights.map((ins, i) => (
                                    <li className={`premium-insight ${ins.type === 'warn' ? 'premium-insight--warn' : 'premium-insight--ok'} text-on-glass`} key={i}>{ins.text}</li>
                                ))
                            ) : (
                                <li className="text-sm text-on-glass-muted">Keep logging — insights appear as patterns form.</li>
                            )}
                        </ul>
                        <div className="dash-card__foot">
                            <p className="dash-mini-label">Forecast</p>
                            <p className="text-sm text-on-glass" id="el-prediction-month">{d.predictions?.month_projection_line}</p>
                            <p className="dash-card__note" id="el-prediction-reduce">{d.predictions?.reduce_hint}</p>
                        </div>
                    </div>
                </div>

                <div className="dash-stack">
                    <MoneyCard />
                    <ReductionCard />
                    <div className="premium-glass-card dash-card js-reveal js-chart-reveal">
                        <CardHead><h3 className="dash-card__title"><Icon name="pie-chart" />Trigger analytics</h3></CardHead>
                        <p className="dash-card__sub">{triggers.top_label}</p>
                        <div className="dash-chart chart-wrap">
                            <ChartCanvas
                                id="chartTriggers"
                                type="doughnut"
                                labels={triggers.items.map((x) => x.label)}
                                data={triggers.items.map((x) => x.count)}
                                dataset={{ backgroundColor: TRIGGER_COLOURS, borderColor: isDark() ? '#1A1A36' : '#FFFFFF', borderWidth: 2 }}
                                options={doughnutOptions}
                            />
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}

/** 6. Achievements. */
export function Achievements() {
    const { d } = useDash();
    const { user } = useAuth();
    const [sharing, setSharing] = useState(false);
    const grid = d.achievement_grid || [];
    const wrap = useRef(null);
    const unlockedKey = grid.filter((b) => b.unlocked).map((b) => b.id).join(',');

    // Cards rise in on arrival and again whenever a new badge is earned.
    useEffect(() => {
        if (!wrap.current || prefersReducedMotion()) return undefined;
        const cards = wrap.current.querySelectorAll('.ach-badge-card');
        if (!cards.length) return undefined;
        const tween = gsap.from(cards, { opacity: 0, y: 24, scale: 0.94, stagger: 0.07, duration: 0.55, ease: 'back.out(1.35)', clearProps: 'opacity,transform' });
        return () => tween.kill();
    }, [unlockedKey]);

    return (
        <section id="section-achievements" className="dash-section premium-glass-card ach-section-panel dash-card js-reveal">
            <header className="ach-section-head">
                <div className="ach-icon-wrap" aria-hidden="true"><Icon name="award" /></div>
                <div className="ach-section-head__titles">
                    <h2 className="dash-section__title">Achievements</h2>
                    <p className="dash-section__sub">Unlock badges as you improve your habits</p>
                </div>
                <button type="button" id="btn-share-milestone" className="sx-btn sx-btn--ghost sx-btn--sm ach-share" onClick={() => setSharing(true)}><Icon name="share" className="w-4 h-4" />Share</button>
            </header>

            <div className="ach-badges-grid" id="el-badges-list" ref={wrap}>
                {grid.map((badge) => (
                    <article className={`ach-badge-card ach-badge-card--${badge.unlocked ? 'unlocked' : 'locked'}`} data-badge-id={badge.id} key={badge.id}>
                        <div className="ach-badge-card__inner">
                            <span className="ach-badge-check" aria-hidden="true"><Icon name="check-circle" /></span>
                            <div className="ach-badge-main-icon" aria-hidden="true"><Icon name={badge.lucide} /></div>
                            <h3 className="ach-badge-name text-on-glass">{badge.title}</h3>
                            <p className="ach-badge-desc">{badge.description}</p>
                            <span className="ach-badge-status">{badge.unlocked ? 'Unlocked' : 'Locked'}</span>
                            <div className="ach-badge-lock-overlay" aria-hidden="true"><Icon name="lock" /></div>
                        </div>
                    </article>
                ))}
            </div>

            <div className="ach-progress-block">
                <p className="ach-progress-label" id="el-achievement-count">{d.achievement_unlocked ?? 0} / {d.achievement_total ?? 6} badges unlocked</p>
                <div className="ach-progress-track">
                    <Fill id="el-achievement-progress" className="ach-progress-fill" tone="" pct={d.achievement_progress_pct} duration={0.95} />
                </div>
            </div>
            <div className="ach-motivation-card">
                <p className="ach-motivation-text" id="el-achievement-motivation">{d.achievement_motivation || ''}</p>
            </div>
            <ShareCard open={sharing} onClose={() => setSharing(false)} cards={sharing ? dashboardShareCards(d, user) : []} />
        </section>
    );
}

/** 7. This month's calendar. */
export function Calendar() {
    const { page, alert } = useDash();
    return (
        <section id="section-calendar" className="dash-section premium-glass-card dash-card js-reveal">
            <header className="dash-card__head dash-card__head--wrap">
                <div>
                    <h2 className="dash-section__title">Calendar — {page.calendarTitle}</h2>
                    <p className="dash-section__sub">Tap a day to see what was logged.</p>
                </div>
                <ul className="cal-legend" aria-label="Colour key">
                    <li><span className="cal-legend__dot cal-green" aria-hidden="true" />Under ~70%</li>
                    <li><span className="cal-legend__dot cal-yellow" aria-hidden="true" />Near limit</li>
                    <li><span className="cal-legend__dot cal-red" aria-hidden="true" />Over</li>
                </ul>
            </header>
            <div className="premium-cal-wrap">
                <div className="cal-weekdays" aria-hidden="true">
                    {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, i) => <span key={i}>{day}</span>)}
                </div>
                <div className="cal-grid-days">
                    {Array.from({ length: page.calendarPad || 0 }, (_, i) => <div className="cal-cell cal-empty" key={`pad-${i}`} />)}
                    {(page.calendarDays || []).map((cd) => {
                        const title = `${cd.date} — ${cd.count} cigs${cd.is_today ? ' — Today' : ''}`;
                        return (
                            <button
                                type="button"
                                key={cd.date}
                                className={`cal-cell cal-${cd.status}${cd.is_today ? ' cal-today' : ''} cursor-pointer cal-day-btn`}
                                title={title}
                                aria-label={`${cd.date}, ${cd.count} cigarettes logged${cd.is_today ? ', Today' : ''}`}
                                aria-current={cd.is_today ? 'date' : undefined}
                                onClick={() => alert(title)}
                            >
                                <span className="cal-day-num tabular-nums">{cd.day}</span>
                                <span className="cal-day-count tabular-nums" aria-hidden="true">{cd.count}</span>
                            </button>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

export function LeaderStrip() {
    return (
        <div className="dash-section dash-leader js-reveal">
            <div>
                <h2 className="dash-card__title"><Icon name="users" />Buddies and leaderboard</h2>
                <p className="dash-card__sub">Cut down with a friend, or see who is improving this week.</p>
            </div>
            <div className="sx-cluster">
                <Link to="/buddies" className="sx-btn sx-btn--ghost"><Icon name="user-plus" className="w-4 h-4" />Buddies</Link>
                <Link to="/leaderboard" className="sx-btn sx-btn--ink">Open leaderboard</Link>
            </div>
        </div>
    );
}
