import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { useAlert } from '../components/Alert.jsx';
import { api } from '../lib/api.js';
import { initials } from '../lib/auth.jsx';
import { usePageData, PageState, useEnter } from '../lib/page.jsx';
import { useTitle } from '../lib/hooks.js';
import '../styles/extras.css';

/** An invite opened before signing in is kept here until the person arrives on this page. */
export const BUDDY_CODE_KEY = 'smoklyx-buddy-code';

function trend(b) {
    if (!b.last_week_same_days) return 'No comparison yet';
    const diff = b.week - b.last_week_same_days;
    if (diff === 0) return 'Level with last week';
    return `${Math.abs(diff)} ${diff < 0 ? 'fewer' : 'more'} than last week`;
}

function BuddyCard({ b, mine, onRemove }) {
    return (
        <article className="glass-card p-5 buddy-card">
            <div className="buddy-card__top">
                <span className="buddy-card__avatar" aria-hidden="true">{initials(b.name)}</span>
                <div className="min-w-0 flex-1">
                    <p className="buddy-card__name">{mine ? 'You' : b.name}</p>
                    <p className="text-xs text-on-glass-muted">{b.today_within_limit ? 'Within the limit today' : 'Over the limit today'}</p>
                </div>
                {onRemove ? (
                    <button type="button" className="sx-iconbtn sx-iconbtn--danger" aria-label={`Remove ${b.name}`} title="Remove buddy" onClick={onRemove}><Icon name="x" /></button>
                ) : null}
            </div>
            <dl className="buddy-card__stats">
                <div><dt>Streak</dt><dd className="sx-num">{b.streak} {b.streak === 1 ? 'day' : 'days'}</dd></div>
                <div><dt>This week</dt><dd className="sx-num">{b.week}</dd></div>
            </dl>
            <p className="text-xs text-on-glass-muted">{trend(b)}</p>
        </article>
    );
}

export default function Buddies() {
    useTitle('Buddies');
    const alert = useAlert();
    const { data, error, setData } = usePageData('/api/pages/buddies');
    const [params, setParams] = useSearchParams();
    const [pending, setPending] = useState(null);
    const [copied, setCopied] = useState(false);
    const [busy, setBusy] = useState(false);
    const ref = useEnter(!!data);

    // An invite link lands here with ?code=…; it is accepted only when the person says so.
    useEffect(() => {
        let code = params.get('code');
        if (code) {
            const next = new URLSearchParams(params);
            next.delete('code');
            setParams(next, { replace: true });
        } else {
            try {
                code = sessionStorage.getItem(BUDDY_CODE_KEY);
            } catch {
                /* storage is unavailable */
            }
        }
        try {
            sessionStorage.removeItem(BUDDY_CODE_KEY);
        } catch {
            /* storage is unavailable */
        }
        if (code) setPending(code);
        // Read once, when the page opens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    if (!data) return <PageState error={error} />;
    if (!data.available) return <div className="sx-flash" role="status">Buddies are not set up on this server yet.</div>;

    const link = `${window.location.origin}/buddies?code=${data.code}`;

    const accept = async () => {
        setBusy(true);
        try {
            const out = await api.post('/api/buddies/accept', { code: pending });
            setData(out);
            alert(out.message);
        } catch (err) {
            alert(err.message);
        } finally {
            setPending(null);
            setBusy(false);
        }
    };

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(link);
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        } catch {
            alert(`Copy this link and send it to your friend:\n${link}`);
        }
    };

    const share = () => navigator.share({ title: 'Smokly X', text: 'Be my buddy on Smokly X — we can see each other’s streaks.', url: link }).catch(() => {});

    const reset = async () => {
        if (!window.confirm('Make a new invite link? The old one will stop working. Your current buddies stay.')) return;
        try {
            const out = await api.post('/api/buddies/invite/reset');
            setData((d) => ({ ...d, code: out.code }));
        } catch (err) {
            alert(err.message);
        }
    };

    const remove = async (b) => {
        if (!window.confirm(`Remove ${b.name}? You will stop seeing each other’s numbers.`)) return;
        try {
            setData(await api.delete(`/api/buddies/${b.id}`));
        } catch (err) {
            alert(err.message);
        }
    };

    return (
        <div className="space-y-6" ref={ref}>
            <div>
                <h1 className="text-3xl text-on-glass">Buddies</h1>
                <p className="text-on-glass-muted mt-1">Cut down alongside people you know. Buddies see each other’s streak, this week’s total and whether today is within the limit. Nothing else.</p>
            </div>

            {pending ? (
                <div className="glass-card p-5" role="region" aria-label="Buddy invite">
                    <h2 className="text-lg font-semibold text-on-glass">You have a buddy invite</h2>
                    <p className="text-sm text-on-glass-muted mt-1">Accepting lets the two of you see each other’s streak and weekly total.</p>
                    <div className="buddy-invite__row">
                        <button type="button" className="sx-btn sx-btn--primary" onClick={accept} disabled={busy}><Icon name="user-plus" className="w-4 h-4" />Accept invite</button>
                        <button type="button" className="sx-btn sx-btn--ghost" onClick={() => setPending(null)}>Not now</button>
                    </div>
                </div>
            ) : null}

            <div className="glass-card p-5">
                <h2 className="text-lg font-semibold text-on-glass">Invite a friend</h2>
                <p className="text-sm text-on-glass-muted mt-1">Send this link. When they open it and accept, you become buddies. You can have up to {data.max}.</p>
                <div className="buddy-invite__row">
                    <input className="sx-input sx-input--sm buddy-invite__link" readOnly value={link} aria-label="Your invite link" onFocus={(e) => e.target.select()} />
                    <button type="button" className="sx-btn sx-btn--primary sx-btn--sm" onClick={copy}><Icon name="copy" className="w-4 h-4" />{copied ? 'Copied' : 'Copy link'}</button>
                    {typeof navigator.share === 'function' ? <button type="button" className="sx-btn sx-btn--ghost sx-btn--sm" onClick={share}><Icon name="share" className="w-4 h-4" />Share</button> : null}
                </div>
                <button type="button" className="sx-btn sx-btn--quiet sx-btn--sm mt-2" onClick={reset}>Make a new link</button>
            </div>

            <div className="buddy-grid">
                {data.me ? <BuddyCard b={data.me} mine /> : null}
                {data.buddies.map((b) => <BuddyCard b={b} key={b.id} onRemove={() => remove(b)} />)}
            </div>
            {!data.buddies.length ? <p className="text-on-glass-muted text-sm">No buddies yet. Send your link to someone who is also cutting down.</p> : null}
        </div>
    );
}
