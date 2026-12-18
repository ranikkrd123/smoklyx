import { Link } from 'react-router-dom';
import { usePageData, PageState, useEnter } from '../lib/page.jsx';
import { useTitle } from '../lib/hooks.js';

const rowClass = 'flex justify-between items-center gap-3 text-on-glass text-sm py-2.5 border-b border-ink-100 last:border-0';
const Rank = ({ n }) => <span className="text-on-glass-muted w-8 inline-block tabular-nums">#{n}</span>;

export default function Leaderboard() {
    useTitle('Leaderboard');
    const { data, error } = usePageData('/api/pages/leaderboard');
    const ref = useEnter(!!data, ':scope > *', { stagger: 0.08 });
    if (!data) return <PageState error={error} />;

    return (
        <div className="space-y-8 lb-enter" ref={ref}>
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
                <div>
                    <h1 className="text-3xl text-on-glass">Community leaderboard</h1>
                    <p className="text-on-glass-muted mt-1">Ranked by this week’s logs. Names and weekly totals are visible to other signed-in members.</p>
                </div>
                <Link to="/dashboard" className="sx-btn sx-btn--ghost sx-btn--sm">&larr; Back to dashboard</Link>
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
                <div className="glass-card p-5 card-hover">
                    <h2 className="text-lg font-semibold text-on-glass mb-4">Least cigarettes (this week)</h2>
                    <ol className="space-y-2">
                        {data.least.map((row, i) => (
                            <li className={rowClass} key={row.id}>
                                <span><Rank n={i + 1} /> {row.name}</span>
                                <span className="font-semibold">{row.score}</span>
                            </li>
                        ))}
                    </ol>
                </div>
                <div className="glass-card p-5 card-hover">
                    <h2 className="text-lg font-semibold text-on-glass mb-4">Most improved (vs prior week)</h2>
                    <ol className="space-y-2">
                        {data.improved.length ? (
                            data.improved.map((row, i) => (
                                <li className={rowClass} key={row.id}>
                                    <span><Rank n={i + 1} /> {row.name}</span>
                                    <span className="font-semibold text-emerald-600">−{row.improvement} / day</span>
                                </li>
                            ))
                        ) : (
                            <li className="text-on-glass-muted text-sm">Not enough data yet.</li>
                        )}
                    </ol>
                </div>
            </div>
        </div>
    );
}
