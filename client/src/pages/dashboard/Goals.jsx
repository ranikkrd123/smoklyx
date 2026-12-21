import { useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { useDash, Fill, CardHead } from './shared.jsx';

/** Today's small goal and the list of goals the person has taken on. */
function MicroGoals() {
    const { d, send } = useDash();
    const h = d.habit || {};
    const microText = h.micro_goal?.text || '';
    return (
        <div>
            <p className="dash-mini-label">Today’s small goal</p>
            <p className="dash-card__lead" id="habit-micro-text">{microText}</p>
            <button type="button" id="habit-btn-adopt-goal" className="sx-link-btn mt-2" onClick={() => microText.trim() && send('post', '/api/habit/goal', { goal: microText.trim() })}>Add to my goals</button>
            <ul className="habit-goals" id="habit-goals-list">
                {(h.goals_active || []).map((g) => (
                    <li key={g.id}>
                        <span>{g.goal}</span>
                        <button type="button" className="habit-goal-done" onClick={() => send('post', `/api/habit/goal/${g.id}/complete`)}>Done</button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** A date to quit by, turned into a daily target that comes down gradually. */
function ReductionPlan() {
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
        <div className="dash-card__foot" id="reduction-card">
            <p className="dash-mini-label">Reduction plan</p>
            <p className="dash-card__sub">I want to quit in X days — we set gradual daily targets.</p>
            <div className="dash-form-row">
                <div className="sx-field">
                    <label className="dash-mini-label" htmlFor="input-quit-days">Days</label>
                    <input type="number" min="7" max="730" inputMode="numeric" id="input-quit-days" placeholder="30" className="sx-input sx-input--sm dash-num-input sx-num" value={days} onChange={(e) => setDays(e.target.value)} />
                </div>
                <button type="button" id="btn-start-plan" className="sx-btn sx-btn--primary sx-btn--sm" onClick={start}>Start plan</button>
                {r.active ? <button type="button" id="btn-stop-plan" className="sx-link-btn sx-link-btn--danger" onClick={() => send('delete', '/api/reduction-plan')}>Stop plan</button> : null}
            </div>
            <p className="dash-card__lead" id="el-reduction-line">{line}</p>
            <div className="premium-progress-track mt-3">
                <Fill id="el-reduction-bar" pct={pct} tone={over ? 'danger' : 'safe'} duration={0.85} />
            </div>
        </div>
    );
}

function Challenges() {
    const { d, send } = useDash();
    const list = d.habit?.challenges || [];
    if (!list.length) return null;
    return (
        <div className="dash-card__foot">
            <p className="dash-mini-label">Challenges</p>
            <div className="mt-3" id="habit-challenges-list">
                {list.map((ch) => (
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
    );
}

/** Everything the person is aiming at, in one place: today's small goal, the plan to cut down, and challenges. */
export default function GoalsCard() {
    return (
        <div className="premium-glass-card habit-glass-card dash-card js-reveal" id="goals-card">
            <CardHead><h3 className="dash-card__title"><Icon name="target" />Goals</h3></CardHead>
            <MicroGoals />
            <ReductionPlan />
            <Challenges />
        </div>
    );
}
