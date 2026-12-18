import ChartCanvas, { chartCommon } from '../components/ChartCanvas.jsx';
import { usePageData, PageState, useEnter, money, monthDay } from '../lib/page.jsx';
import { useTitle } from '../lib/hooks.js';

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

export default function History() {
    useTitle('Analytics');
    const { data, error } = usePageData('/api/pages/history');
    const ref = useEnter(!!data);
    if (!data) return <PageState error={error} />;

    return (
        <div className="space-y-6 hist-enter" ref={ref}>
            <h1 className="text-3xl text-on-glass">History &amp; analytics</h1>
            <p className="text-on-glass-muted -mt-3">Trends for the last week and when you usually smoke.</p>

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
                            dataset={{ borderColor: '#C8613A', backgroundColor: 'rgba(200, 97, 58, 0.15)', fill: true, tension: 0.4, borderWidth: 2 }}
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
                            dataset={{ backgroundColor: 'rgba(168, 77, 43, 0.55)', borderRadius: 8 }}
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
                        dataset={{ backgroundColor: 'rgba(128, 158, 124, 0.55)', borderRadius: 4 }}
                        options={{
                            ...chartCommon,
                            scales: { x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } }, y: { beginAtZero: true, ticks: { stepSize: 1 } } },
                        }}
                    />
                </div>
            </div>
        </div>
    );
}
