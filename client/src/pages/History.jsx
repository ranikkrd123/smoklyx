import ChartCanvas, { chartCommon } from '../components/ChartCanvas.jsx';
import { usePageData, PageState, useEnter, money, monthDay } from '../lib/page.jsx';
import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import Journal from '../components/Journal.jsx';
import ShareCard, { weekShareCard } from '../components/ShareCard.jsx';
import { useTitle } from '../lib/hooks.js';
import '../styles/extras.css';

const countScales = { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { stepSize: 1 } } };
const HOUR_LABELS = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`);

function Stat({ label, children }) {
    return (
        <div className="glass-card p-5 card-hover">
            <p className="text-xs font-semibold tracking-wider text-on-glass-muted uppercase">{label}</p>
            {children}
        </div>
    );
}

function Tile({ label, value, hint }) {
    return (
        <div className="week-sum__tile">
            <p className="week-sum__label">{label}</p>
            <p className="week-sum__value sx-num">{value}</p>
            {hint ? <p className="week-sum__hint">{hint}</p> : null}
        </div>
    );
}

/** This week so far beside the same days of last week. */
function WeekSummary({ s }) {
    const [sharing, setSharing] = useState(false);
    if (!s) return null;
    const w = s.this_week;
    const card = weekShareCard(s);
    return (
        <section className="glass-card p-4 sm:p-5" aria-labelledby="week-sum-title">
            <div className="week-sum__head">
                <div>
                    <h2 className="text-xs font-semibold tracking-wider text-on-glass-muted uppercase" id="week-sum-title">This week so far</h2>
                    <p className={`week-sum__headline${s.delta < 0 ? ' week-sum__headline--good' : ''}`}>{s.headline}</p>
                </div>
                {card ? <button type="button" className="sx-btn sx-btn--ghost sx-btn--sm" onClick={() => setSharing(true)}><Icon name="share" className="w-4 h-4" />Share</button> : null}
            </div>
            <div className="week-sum__grid">
                <Tile label="Cigarettes" value={w.total} hint={`${s.last_week_same_days} by this day last week`} />
                <Tile label="Spent" value={money(w.money, 0)} hint={s.money_delta < 0 ? `${money(-s.money_delta, 0)} less than last week` : s.money_delta > 0 ? `${money(s.money_delta, 0)} more than last week` : 'Same as last week'} />
                <Tile label="Longest gap" value={w.longest_gap_label} hint={s.last_week.longest_gap_seconds ? `${s.last_week.longest_gap_label} last week` : null} />
                {w.days_within_limit !== null ? <Tile label="Days within limit" value={`${w.days_within_limit} of ${w.days_counted}`} /> : null}
                <Tile label="Hardest hour" value={w.peak_hour_label || '—'} hint={w.top_trigger ? `Top trigger: ${w.top_trigger}` : null} />
                {w.best_day ? <Tile label="Best day" value={w.best_day.label} hint={`${w.best_day.count} logged`} /> : null}
            </div>
            {card ? <ShareCard open={sharing} onClose={() => setSharing(false)} cards={[card]} /> : null}
        </section>
    );
}

export default function History() {
    useTitle('Analytics');
    const { data, error } = usePageData('/api/pages/history');
    const ref = useEnter(!!data);
    if (!data) return <PageState error={error} />;

    return (
        <div className="space-y-6 hist-enter" ref={ref}>
            <h1 className="text-3xl text-on-glass">History &amp; analytics</h1>
            <p className="text-on-glass-muted -mt-3">Trends for the last week and when you usually smoke.</p>

            <WeekSummary s={data.weekSummary} />

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Stat label="Week total"><p className="text-3xl font-serif font-medium text-on-glass mt-1 tabular-nums">{data.weekTotal}</p></Stat>
                <Stat label="Month total"><p className="text-3xl font-serif font-medium text-on-glass mt-1 tabular-nums">{data.monthTotal}</p></Stat>
                <Stat label="Life lost (month)">
                    <p className="text-on-glass text-sm mt-2">{data.lifeMonth.minutes} min · {data.lifeMonth.hours} hrs · {data.lifeMonth.days} days</p>
                </Stat>
                <Stat label="Spent (month)"><p className="text-3xl font-serif font-medium text-on-glass mt-1 tabular-nums">{money(data.moneyMonth)}</p></Stat>
            </div>

            <div className="grid lg:grid-cols-2 gap-4">
                <div className="glass-card p-4 sm:p-5 card-hover hist-chart-card">
                    <h3 className="text-sm font-semibold text-on-glass mb-2">Last 7 days</h3>
                    <div className="h-56 sm:h-64 hist-chart">
                        <ChartCanvas
                            id="hLine"
                            type="line"
                            labels={data.lineChart.map((r) => monthDay(r.date))}
                            data={data.lineChart.map((r) => r.count)}
                            dataset={{ borderColor: '#5046E5', backgroundColor: 'rgba(80, 70, 229, 0.15)', fill: true, tension: 0.4, borderWidth: 2 }}
                            options={{ ...chartCommon, scales: countScales }}
                        />
                    </div>
                </div>
                <div className="glass-card p-4 sm:p-5 card-hover hist-chart-card">
                    <h3 className="text-sm font-semibold text-on-glass mb-2">This week</h3>
                    <div className="h-56 sm:h-64 hist-chart">
                        <ChartCanvas
                            id="hBar"
                            type="bar"
                            labels={data.barChart.labels}
                            data={data.barChart.data}
                            dataset={{ backgroundColor: 'rgba(67, 56, 202, 0.55)', borderRadius: 8 }}
                            options={{ ...chartCommon, scales: countScales }}
                        />
                    </div>
                </div>
            </div>

            <div className="glass-card p-4 sm:p-5 card-hover hist-chart-card">
                <h3 className="text-sm font-semibold text-on-glass mb-2">Hourly pattern (30d)</h3>
                <p className="text-xs text-on-glass-muted mb-2">{data.hourly.peak_label}</p>
                <div className="h-56 sm:h-64 hist-chart">
                    <ChartCanvas
                        id="hHourly"
                        type="bar"
                        labels={HOUR_LABELS}
                        data={data.hourly.hours}
                        dataset={{ backgroundColor: 'rgba(52, 178, 138, 0.55)', borderRadius: 4 }}
                        options={{
                            ...chartCommon,
                            scales: { x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } }, y: { beginAtZero: true, ticks: { stepSize: 1 } } },
                        }}
                    />
                </div>
            </div>

            <Journal />
        </div>
    );
}
