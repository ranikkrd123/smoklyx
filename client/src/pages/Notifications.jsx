import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import {
    AlarmClock, Bell, BellRing, ChartColumn, CheckCheck, Clock, Gauge, Heart, Hourglass, Inbox, Mail, MailOpen, Megaphone,
    Moon, MoonStar, Settings, Sun, Sunrise, Target, Timer, Trash2, TriangleAlert, Trophy,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useStore } from '../lib/store.js';
import { notifState, applyCounts, CATEGORIES, timeAgo, dayLabel } from '../lib/notifications.js';
import { useTitle, prefersReducedMotion } from '../lib/hooks.js';
import '../styles/notifications.css';

const TYPE_ICONS = {
    limit_75: Gauge, limit_90: Gauge, limit_reached: Gauge, limit_exceeded: TriangleAlert,
    gap_almost: Timer, gap_achieved: Target, gap_reminder: Clock,
    morning: Sunrise, afternoon: Sun, evening: Moon,
    delay_completed: Hourglass, delay_encouragement: Trophy, quit_goal: Heart,
    weekly_report: ChartColumn, test: BellRing, announcement: Megaphone,
};
const CATEGORY_ICONS = { limit: Gauge, gap: Timer, reminder: AlarmClock, quit: Hourglass, report: ChartColumn, system: Bell };
const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));
const icon = { strokeWidth: 2, 'aria-hidden': true, focusable: false };

function Item({ n, onOpen, onToggle, onDelete }) {
    const Glyph = TYPE_ICONS[n.type] || CATEGORY_ICONS[n.category] || Bell;
    return (
        <li className={`nx-glass nx-item${n.read ? '' : ' nx-item--unread'}`} data-id={n.id}>
            <button type="button" className="nx-item__main" onClick={() => onOpen(n)}>
                <span className="nx-item__icon" data-cat={n.category}><Glyph {...icon} /></span>
                <span className="nx-item__body">
                    <span className="nx-item__head">
                        <span className="nx-item__title">{n.title}</span>
                        <span className="nx-item__time">{timeAgo(n.sent_at)}</span>
                    </span>
                    <span className="nx-item__msg" style={{ display: 'block' }}>{n.message}</span>
                    <span className="nx-item__meta">
                        {n.read ? null : <span className="nx-dot" role="img" aria-label="Unread" />}
                        <span className="nx-tag">{CATEGORY_LABELS[n.category] || 'Update'}</span>
                        {n.push === 'quiet' ? <span className="nx-tag nx-tag--quiet"><MoonStar {...icon} />Held during quiet hours</span> : null}
                    </span>
                </span>
            </button>
            <span className="nx-item__actions">
                <button type="button" className="nx-iconbtn" aria-label={n.read ? 'Mark as unread' : 'Mark as read'} title={n.read ? 'Mark as unread' : 'Mark as read'} onClick={() => onToggle(n)}>
                    {n.read ? <Mail {...icon} /> : <MailOpen {...icon} />}
                </button>
                <button type="button" className="nx-iconbtn nx-iconbtn--danger" aria-label="Delete notification" title="Delete" onClick={(e) => onDelete(n, e.currentTarget.closest('.nx-item'))}>
                    <Trash2 {...icon} />
                </button>
            </span>
        </li>
    );
}

/** Group a newest-first list under "Today", "Yesterday" and dates. */
function byDay(items) {
    const groups = [];
    for (const n of items) {
        const label = dayLabel(n.sent_at);
        const last = groups[groups.length - 1];
        if (last && last.label === label) last.items.push(n);
        else groups.push({ label, items: [n] });
    }
    return groups;
}

export default function Notifications() {
    useTitle('Notifications');
    const navigate = useNavigate();
    const { unread, bump } = useStore(notifState);
    const [filter, setFilter] = useState({ category: null, unreadOnly: false });
    const [state, setState] = useState({ items: null, next: null, counts: {}, error: null });
    const [busy, setBusy] = useState(false);
    const listRef = useRef(null);
    const heroRef = useRef(null);
    const animateNext = useRef(true);
    const request = useRef(0);

    const query = useCallback(
        (before) => {
            const q = new URLSearchParams();
            if (filter.category) q.set('category', filter.category);
            if (filter.unreadOnly) q.set('unread', '1');
            if (before) q.set('before', String(before));
            return `/api/notifications${q.toString() ? `?${q}` : ''}`;
        },
        [filter],
    );

    const load = useCallback(
        async ({ animate = false } = {}) => {
            const mine = ++request.current;
            try {
                const data = await api.get(query());
                if (mine !== request.current) return;
                animateNext.current = animate;
                setState({ items: data.items, next: data.next_before, counts: data.unread_by_category || {}, error: null });
                applyCounts(data);
            } catch (err) {
                if (mine === request.current) setState((s) => ({ ...s, items: s.items ?? [], error: err.message }));
            }
        },
        [query],
    );

    // A new filter starts a fresh list.
    useEffect(() => {
        setState((s) => ({ ...s, items: null }));
        load({ animate: true });
    }, [load]);

    // Something arrived while this page is open.
    const firstBump = useRef(bump);
    useEffect(() => {
        if (bump !== firstBump.current) load();
    }, [bump, load]);

    useLayoutEffect(() => {
        if (!state.items || !animateNext.current || prefersReducedMotion() || !listRef.current) return undefined;
        animateNext.current = false;
        const rows = listRef.current.querySelectorAll('.nx-item, .nx-day');
        if (!rows.length) return undefined;
        const tween = gsap.from(rows, { opacity: 0, y: 16, duration: 0.42, stagger: 0.04, ease: 'power3.out', clearProps: 'opacity,transform' });
        return () => tween.kill();
    }, [state.items]);

    useLayoutEffect(() => {
        if (prefersReducedMotion() || !heroRef.current) return undefined;
        const tween = gsap.from(heroRef.current, { opacity: 0, y: -14, scale: 0.98, duration: 0.5, ease: 'power3.out', clearProps: 'opacity,transform' });
        return () => tween.kill();
    }, []);

    const patchItem = (id, changes) => setState((s) => ({ ...s, items: s.items?.map((n) => (n.id === id ? { ...n, ...changes } : n)) }));
    const takeCounts = (data) => {
        applyCounts(data);
        setState((s) => ({ ...s, counts: data.unread_by_category || s.counts }));
    };

    const setRead = async (n, read) => {
        patchItem(n.id, { read });
        try {
            takeCounts(await api.post(`/api/notifications/${n.id}/read`, { read }));
        } catch {
            patchItem(n.id, { read: n.read });
        }
    };

    const open = (n) => {
        if (!n.read) setRead(n, true);
        if (n.url && n.url !== '/notifications') navigate(n.url);
    };

    const remove = async (n, el) => {
        const drop = () => setState((s) => ({ ...s, items: s.items?.filter((x) => x.id !== n.id) }));
        if (el && !prefersReducedMotion()) {
            gsap.to(el, { opacity: 0, x: 40, height: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0, duration: 0.32, ease: 'power2.in', onComplete: drop });
        } else {
            drop();
        }
        try {
            takeCounts(await api.delete(`/api/notifications/${n.id}`));
        } catch {
            load();
        }
    };

    const markAll = async () => {
        setBusy(true);
        try {
            takeCounts(await api.post('/api/notifications/read-all', filter.category ? { category: filter.category } : {}));
            if (filter.unreadOnly) await load();
            else setState((s) => ({ ...s, items: s.items?.map((n) => (!filter.category || n.category === filter.category ? { ...n, read: true } : n)) }));
        } finally {
            setBusy(false);
        }
    };

    const more = async () => {
        if (!state.next) return;
        setBusy(true);
        try {
            const data = await api.get(query(state.next));
            setState((s) => ({ ...s, items: [...(s.items || []), ...data.items], next: data.next_before, counts: data.unread_by_category || s.counts }));
        } finally {
            setBusy(false);
        }
    };

    const items = state.items;
    const unreadHere = filter.category ? state.counts[filter.category] || 0 : unread;
    const chip = (key, label, count, pressed, onClick) => (
        <button type="button" key={key} className="nx-chip" aria-pressed={pressed} onClick={onClick}>
            {label}
            {count > 0 ? <span className="nx-chip__n" aria-label={`${count} unread`}>{count > 99 ? '99+' : count}</span> : null}
        </button>
    );

    return (
        <div className="nx">
            <header className="nx-hero" ref={heroRef}>
                <div className="nx-hero__top">
                    <span className="nx-hero__icon"><Bell {...icon} /></span>
                    <div>
                        <p className="nx-hero__eyebrow">Notification center</p>
                        <h1 className="nx-hero__title">{unread > 0 ? `${unread} unread` : 'All caught up'}</h1>
                        <p className="nx-hero__sub">Limit alerts, gap wins, reminders and your weekly report, all in one place.</p>
                    </div>
                </div>
                <div className="nx-hero__actions">
                    <button type="button" className="nx-btn nx-btn--glass" onClick={markAll} disabled={busy || unreadHere === 0}>
                        <CheckCheck {...icon} />
                        {filter.category ? `Mark ${CATEGORY_LABELS[filter.category].toLowerCase()} as read` : 'Mark all as read'}
                    </button>
                    <Link to="/notifications/settings" className="nx-btn nx-btn--glass">
                        <Settings {...icon} />
                        Settings
                    </Link>
                </div>
            </header>

            <div className="nx-glass nx-filters" role="group" aria-label="Filter notifications">
                {chip('all', 'All', unread, !filter.category, () => setFilter((f) => ({ ...f, category: null })))}
                {CATEGORIES.map((c) => chip(c.key, c.label, state.counts[c.key] || 0, filter.category === c.key, () => setFilter((f) => ({ ...f, category: f.category === c.key ? null : c.key }))))}
                {chip('unread', 'Unread only', 0, filter.unreadOnly, () => setFilter((f) => ({ ...f, unreadOnly: !f.unreadOnly })))}
            </div>

            {state.error ? <p className="nx-glass nx-note nx-note--error" role="alert">{state.error}</p> : null}

            <div ref={listRef} aria-live="polite" aria-busy={items === null}>
                {items === null ? (
                    <div className="nx-list" aria-hidden="true">
                        <div className="nx-skeleton" />
                        <div className="nx-skeleton" />
                        <div className="nx-skeleton" />
                    </div>
                ) : items.length === 0 ? (
                    <div className="nx-glass nx-empty">
                        <span className="nx-empty__icon"><Inbox {...icon} /></span>
                        <h2>{filter.unreadOnly ? 'Nothing unread' : filter.category ? `No ${CATEGORY_LABELS[filter.category].toLowerCase()} notifications yet` : 'No notifications yet'}</h2>
                        <p>Alerts and reminders will appear here as they are sent. You choose which ones in settings.</p>
                    </div>
                ) : (
                    byDay(items).map((group) => (
                        <section key={group.label} aria-label={group.label}>
                            <h2 className="nx-day">{group.label}</h2>
                            <ul className="nx-list">
                                {group.items.map((n) => (
                                    <Item key={n.id} n={n} onOpen={open} onToggle={(x) => setRead(x, !x.read)} onDelete={remove} />
                                ))}
                            </ul>
                        </section>
                    ))
                )}
            </div>

            {state.next ? (
                <div className="nx-more">
                    <button type="button" className="nx-btn nx-btn--soft" onClick={more} disabled={busy}>Show older</button>
                </div>
            ) : null}
        </div>
    );
}
