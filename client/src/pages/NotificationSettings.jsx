import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import {
    ArrowLeft, Bell, BellOff, BellRing, CalendarClock, ChartColumn, Check, CircleAlert, CircleCheck, Download, EllipsisVertical, Gauge, Globe,
    Heart, Laptop, Mail, MonitorDown, Sparkles, TriangleAlert, Moon, MoonStar, Send, Share, Smartphone, SquarePlus, Sun, Sunrise, Timer, Trash2, Vibrate, Volume2, VolumeX,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useStore } from '../lib/store.js';
import { pwaState, pushStatus, subscribePush, unsubscribePush, promptInstall, installMode } from '../lib/pwa.js';
import { refreshSummary, timeAgo } from '../lib/notifications.js';
import { useTitle, prefersReducedMotion } from '../lib/hooks.js';
import { useAuth } from '../lib/auth.jsx';
import '../styles/notifications.css';

const icon = { strokeWidth: 2, 'aria-hidden': true, focusable: false };

function Switch({ checked, onChange, label, disabled }) {
    return <button type="button" role="switch" className="nx-switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} />;
}

function Card({ Icon, title, sub, children }) {
    return (
        <section className="nx-glass nx-card">
            <div className="nx-card__head">
                <span className="nx-card__icon"><Icon {...icon} /></span>
                <div>
                    <h2 className="nx-card__title">{title}</h2>
                    {sub ? <p className="nx-card__sub">{sub}</p> : null}
                </div>
            </div>
            {children}
        </section>
    );
}

function Row({ Icon, label, hint, off, children }) {
    return (
        <div className={`nx-row${off ? ' is-off' : ''}`}>
            <span className="nx-row__icon"><Icon {...icon} /></span>
            <span className="nx-row__text">
                <span className="nx-row__label">{label}</span>
                {hint ? <span className="nx-row__hint">{hint}</span> : null}
            </span>
            {children}
        </div>
    );
}

const WHY_NOT = {
    denied: 'Notifications are blocked for this site. Open your browser\u2019s site settings (the padlock or tune icon next to the address), allow notifications, then try again.',
    dismissed: 'The permission question was closed. Tap the button again and choose Allow.',
    'not-configured': 'Push is not set up on this server yet.',
    failed: 'This browser could not create a push subscription. Check your connection and try again.',
};

/** Push on this particular browser: its state, how to switch it, and what to do when it cannot. */
function ThisDevice({ configured, devices, setDevices }) {
    const { swReady } = useStore(pwaState);
    const [status, setStatus] = useState(null);
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState(null);
    const [thisKey, setThisKey] = useState(null);

    const refresh = useCallback(async () => setStatus(await pushStatus()), []);
    // The server names each device by a fingerprint of its push address; work out this browser's.
    const endpoint = status?.endpoint || null;
    useEffect(() => {
        let cancelled = false;
        if (!endpoint || !window.crypto?.subtle) {
            setThisKey(null);
            return undefined;
        }
        window.crypto.subtle
            .digest('SHA-256', new TextEncoder().encode(endpoint))
            .then((digest) => !cancelled && setThisKey([...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')))
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [endpoint]);
    useEffect(() => {
        refresh();
    }, [refresh, swReady]);

    const reloadDevices = async () => {
        try {
            setDevices((await api.get('/api/notification-preferences')).devices);
        } catch {
            /* the list refreshes on the next visit */
        }
    };

    const enable = async () => {
        setBusy(true);
        setNote(null);
        const result = await subscribePush({ ask: true });
        if (!result.ok) setNote({ error: true, text: WHY_NOT[result.reason] || WHY_NOT.failed });
        await Promise.all([refresh(), reloadDevices()]);
        setBusy(false);
    };
    const disable = async () => {
        setBusy(true);
        setNote(null);
        await unsubscribePush();
        await Promise.all([refresh(), reloadDevices()]);
        setBusy(false);
    };
    const test = async () => {
        setBusy(true);
        setNote(null);
        try {
            const data = await api.post('/api/push/test');
            setDevices(data.devices);
            setNote(data.ok ? { text: 'Sent. It should appear within a few seconds.' } : { error: true, text: 'The push service did not accept the message. Turn notifications off and on again on this device.' });
            refreshSummary();
        } catch (err) {
            setNote({ error: true, text: err.message });
        }
        await refresh();
        setBusy(false);
    };
    const removeDevice = async (id) => {
        try {
            setDevices((await api.delete(`/api/push/devices/${id}`)).devices);
        } catch (err) {
            setNote({ error: true, text: err.message });
        }
        refresh();
    };

    const support = status?.support;
    const here = status?.subscribed;
    let banner;
    if (!status) banner = { tone: 'off', Icon: Bell, text: 'Checking this device\u2026' };
    else if (!configured) banner = { tone: 'warn', Icon: CircleAlert, text: 'Push is not switched on for this site yet' };
    else if (support === 'ios-install') banner = { tone: 'warn', Icon: Smartphone, text: 'Add Smokly X to your Home Screen first' };
    else if (support === 'insecure') banner = { tone: 'warn', Icon: CircleAlert, text: 'Notifications need a secure (https) address' };
    else if (support === 'unsupported') banner = { tone: 'off', Icon: BellOff, text: 'This browser cannot receive push notifications' };
    else if (status.permission === 'denied') banner = { tone: 'warn', Icon: BellOff, text: 'Notifications are blocked in this browser' };
    else if (here) banner = { tone: 'on', Icon: CircleCheck, text: 'On for this device' };
    else banner = { tone: 'off', Icon: BellOff, text: 'Off for this device' };

    return (
        <Card Icon={BellRing} title="This device" sub="Push reaches you even when Smokly X is closed.">
            <div className={`nx-status nx-status--${banner.tone}`} role="status">
                <banner.Icon {...icon} />
                {banner.text}
            </div>

            {status && !configured ? <p className="nx-help">The site owner has not added the push keys yet. Your alerts are still collected in the notification center.</p> : null}
            {configured && support === 'ios-install' ? (
                <>
                    <p className="nx-help">On iPhone and iPad, Apple only delivers web notifications to apps on the Home Screen (iOS 16.4 or newer).</p>
                    <ol className="nx-steps">
                        <li><span>Open this site in Safari and tap <Share {...icon} /> <strong>Share</strong>.</span></li>
                        <li><span>Choose <SquarePlus {...icon} /> <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</span></li>
                        <li><span>Open Smokly X from the Home Screen, come back to this page and turn notifications on.</span></li>
                    </ol>
                </>
            ) : null}
            {configured && support === 'unsupported' ? <p className="nx-help">Your alerts are still collected in the notification center whenever you open the app. For push, use a current version of Chrome, Edge, Firefox or Safari.</p> : null}
            {configured && support === 'ok' && status.permission === 'denied' ? <p className="nx-help">{WHY_NOT.denied}</p> : null}

            {configured && support === 'ok' && status.permission !== 'denied' ? (
                <div className="nx-actions">
                    {here ? (
                        <>
                            <button type="button" className="nx-btn nx-btn--primary" onClick={test} disabled={busy}><Send {...icon} />Send a test</button>
                            <button type="button" className="nx-btn nx-btn--soft" onClick={disable} disabled={busy}><BellOff {...icon} />Turn off here</button>
                        </>
                    ) : (
                        <button type="button" className="nx-btn nx-btn--primary" onClick={enable} disabled={busy || !swReady}><Bell {...icon} />Turn on notifications</button>
                    )}
                </div>
            ) : null}
            {note ? <p className={`nx-help${note.error ? ' text-red-700' : ''}`} role={note.error ? 'alert' : 'status'}>{note.text}</p> : null}

            {devices.length ? (
                <ul className="nx-devices" aria-label="Your devices">
                    {devices.map((d) => {
                        const mine = !!thisKey && d.key === thisKey;
                        const Glyph = /iPhone|iPad|Android/.test(d.name) ? Smartphone : Laptop;
                        return (
                            <li key={d.id} className="nx-device">
                                <span className="nx-row__icon"><Glyph {...icon} /></span>
                                <span className="nx-row__text">
                                    <span className="nx-device__name">
                                        {d.name}
                                        {mine ? <span className="nx-tag nx-device__this">This device</span> : null}
                                    </span>
                                    <span className="nx-device__meta">{d.last_success_at ? `Last reached ${timeAgo(`${d.last_success_at.replace(' ', 'T')}Z`).toLowerCase()}` : 'Not reached yet'}</span>
                                </span>
                                <button type="button" className="nx-iconbtn nx-iconbtn--danger" aria-label={`Remove ${d.name}`} title="Remove" onClick={() => (mine ? disable() : removeDevice(d.id))}>
                                    <Trash2 {...icon} />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            ) : null}
        </Card>
    );
}

/** How to put the app on the Home Screen or desktop. The browser's own dialog only opens when the button is tapped. */
function InstallCard() {
    const { canInstall } = useStore(pwaState);
    const [mode, setMode] = useState(() => installMode());
    useEffect(() => setMode(installMode()), [canInstall]);

    return (
        <Card Icon={MonitorDown} title="Install the app" sub="Opens full screen from your Home Screen or desktop, and works offline.">
            {mode === 'installed' ? (
                <div className="nx-status nx-status--on" role="status"><CircleCheck {...icon} />You are using the installed app</div>
            ) : mode === 'prompt' ? (
                <div className="nx-actions">
                    <button type="button" className="nx-btn nx-btn--primary" onClick={async () => { await promptInstall(); setMode(installMode()); }}><Download {...icon} />Install Smokly X</button>
                </div>
            ) : mode === 'ios' ? (
                <ol className="nx-steps">
                    <li><span>In Safari, tap <Share {...icon} /> <strong>Share</strong> at the bottom of the screen.</span></li>
                    <li><span>Scroll and choose <SquarePlus {...icon} /> <strong>Add to Home Screen</strong>.</span></li>
                    <li><span>Tap <strong>Add</strong>. Smokly X appears with your other apps.</span></li>
                </ol>
            ) : mode === 'android' || mode === 'android-firefox' ? (
                <ol className="nx-steps">
                    <li><span>Tap the browser menu <EllipsisVertical {...icon} />.</span></li>
                    <li><span>Choose <strong>{mode === 'android' ? 'Install app' : 'Install'}</strong> (or <strong>Add to Home screen</strong>).</span></li>
                    <li><span>Confirm. Smokly X appears with your other apps.</span></li>
                </ol>
            ) : mode === 'mac-safari' ? (
                <ol className="nx-steps">
                    <li><span>In Safari, open the <strong>File</strong> menu (or tap <Share {...icon} /> Share).</span></li>
                    <li><span>Choose <strong>Add to Dock</strong>.</span></li>
                </ol>
            ) : mode === 'unsupported' ? (
                <p className="nx-help">Firefox on a computer cannot install web apps. Smokly X works the same in a tab, or you can install it from Chrome or Edge.</p>
            ) : (
                <ol className="nx-steps">
                    <li><span>Look for the install icon <MonitorDown {...icon} /> at the right of the address bar, or open the browser menu <EllipsisVertical {...icon} />.</span></li>
                    <li><span>Choose <strong>Install Smokly X</strong> (in Edge: <strong>Apps</strong>, then <strong>Install this site as an app</strong>).</span></li>
                </ol>
            )}
        </Card>
    );
}

const TOGGLES = [
    { key: 'daily_limit_alerts', Icon: Gauge, label: 'Daily limit alerts', hint: 'At 75% and 90% of your limit, when you reach it, and if you go over. Once each per day.' },
    { key: 'target_gap_alerts', Icon: Timer, label: 'Target gap alerts', hint: 'When your cooldown target is nearly reached, and when you hit it.' },
    { key: 'morning_reminder', Icon: Sunrise, label: 'Morning motivation', hint: 'Yesterday\u2019s count and a thought to start the day.' },
    { key: 'afternoon_reminder', Icon: Sun, label: 'Afternoon check-in', hint: 'Where you stand against today\u2019s limit.' },
    { key: 'evening_reminder', Icon: Moon, label: 'Evening summary', hint: 'Your count, longest gap and spend for the day.' },
    { key: 'quit_reminders', Icon: Heart, label: 'Quit & delay reminders', hint: 'When a delay timer finishes, and a daily reminder of your reason for quitting.' },
    { key: 'weekly_report', Icon: ChartColumn, label: 'Weekly report', hint: 'Every Monday morning: last week against the week before, and money saved.' },
];
const TIMES = [
    { key: 'morning_time', toggle: 'morning_reminder', Icon: Sunrise, label: 'Morning motivation' },
    { key: 'afternoon_time', toggle: 'afternoon_reminder', Icon: Sun, label: 'Afternoon check-in' },
    { key: 'evening_time', toggle: 'evening_reminder', Icon: Moon, label: 'Evening summary' },
    { key: 'quit_goal_time', toggle: 'quit_reminders', Icon: Heart, label: 'Quit goal reminder' },
];
const SOUNDS = [
    { key: 'default', Icon: Vibrate, label: 'Sound & vibration' },
    { key: 'sound', Icon: Volume2, label: 'Sound only' },
    { key: 'silent', Icon: VolumeX, label: 'Silent' },
];

const clock12 = (hhmm) => {
    const [h, m] = String(hhmm || '00:00').split(':').map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};
const listed = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

/** What the person's own log says about their day, and the reminders that follow from it. */
function SmartCard({ insights, prefs, all, save }) {
    if (!insights) return null;
    if (!insights.enough) {
        return (
            <Card Icon={Sparkles} title="Smart reminders" sub="Reminders that fit the way you actually smoke.">
                <p className="nx-note">
                    Keep logging for about a week and Smokly X will learn your pattern: your toughest hours, and the best times to remind you.
                    {insights.days ? ` So far: ${insights.days} of ${insights.needed_days} days.` : ''}
                </p>
            </Card>
        );
    }
    const s = insights.suggested;
    const applied = prefs.morning_time === s.morning_time && prefs.evening_time === s.evening_time;
    return (
        <Card Icon={Sparkles} title="Smart reminders" sub={`Learned from your last ${insights.days} days of logging.`}>
            <p className="nx-insight">
                Your first cigarette is usually around <strong>{clock12(insights.first_time)}</strong> and your last around <strong>{clock12(insights.last_time)}</strong>.
                {insights.risk_hours.length ? <> Your toughest {insights.risk_hours.length === 1 ? 'hour is' : 'hours are'} <strong>{listed(insights.risk_hours.map((h) => h.label))}</strong>.</> : ' No single hour stands out.'}
            </p>
            <Row Icon={TriangleAlert} label="High-risk time alerts" hint={insights.risk_hours.length ? 'A nudge 15 minutes before your toughest hours, up to twice a day' : 'Nothing to warn about yet; this starts once an hour stands out'} off={!all}>
                <Switch checked={!!prefs.risk_alerts} onChange={(v) => save({ risk_alerts: v })} label="High-risk time alerts" disabled={!all} />
            </Row>
            <Row Icon={CalendarClock} label="Suggested schedule" hint={`Morning at ${clock12(s.morning_time)}, just before your first. Evening summary at ${clock12(s.evening_time)}, after your last.`} off={!all}>
                <button type="button" className="nx-btn nx-btn--soft" disabled={!all || applied} onClick={() => save({ morning_time: s.morning_time, evening_time: s.evening_time })}>
                    {applied ? <><Check {...icon} />In use</> : 'Use these times'}
                </button>
            </Row>
        </Card>
    );
}

const EMAIL_TOGGLES = [
    { key: 'email_weekly_report', Icon: ChartColumn, label: 'Weekly report', hint: 'Monday morning: last week against the week before' },
    { key: 'email_reminders', Icon: CalendarClock, label: 'Daily reminders', hint: 'The morning, afternoon and evening check-ins you have switched on' },
    { key: 'email_alerts', Icon: Gauge, label: 'Limit alerts', hint: 'When you reach or pass your daily limit' },
];

/** The same notifications, sent to the person's inbox. Each kind has its own switch. */
function EmailCard({ configured, prefs, all, save }) {
    const { user } = useAuth();
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState(null);

    const test = async () => {
        setBusy(true);
        setNote(null);
        try {
            const res = await api.post('/api/email/test');
            setNote({ kind: 'ok', text: `Sent to ${res.to}. It can take a minute to arrive; check spam if you do not see it.` });
        } catch (err) {
            setNote({ kind: 'error', text: err.message });
        } finally {
            setBusy(false);
        }
    };

    if (!configured) {
        return (
            <Card Icon={Mail} title="Email" sub="Notifications in your inbox.">
                <p className="nx-note">Email is not set up on this server yet.</p>
            </Card>
        );
    }
    return (
        <Card Icon={Mail} title="Email" sub={`Sent to ${user?.email || 'your account email'}. Every email has a link to stop them.`}>
            {EMAIL_TOGGLES.map((t) => (
                <Row key={t.key} Icon={t.Icon} label={t.label} hint={t.hint} off={!all}>
                    <Switch checked={!!prefs[t.key]} onChange={(v) => save({ [t.key]: v })} label={`${t.label} by email`} disabled={!all} />
                </Row>
            ))}
            <div className="nx-actions">
                <button type="button" className="nx-btn nx-btn--soft" onClick={test} disabled={busy}>
                    <Send {...icon} />
                    {busy ? 'Sending…' : 'Send a test email'}
                </button>
            </div>
            {note ? <p className={`nx-note${note.kind === 'error' ? ' nx-note--error' : ' nx-note--ok'}`} role={note.kind === 'error' ? 'alert' : 'status'}>{note.text}</p> : null}
        </Card>
    );
}

function timeZones(current) {
    let list = [];
    try {
        list = Intl.supportedValuesOf('timeZone');
    } catch {
        list = ['UTC', 'Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Tokyo', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Australia/Sydney'];
    }
    return list.includes(current) ? list : [current, ...list];
}

export default function NotificationSettings() {
    useTitle('Notification settings');
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [saved, setSaved] = useState(null);
    const rootRef = useRef(null);
    const savedTimer = useRef(null);
    const deviceZone = useMemo(() => {
        try {
            return Intl.DateTimeFormat().resolvedOptions().timeZone;
        } catch {
            return 'UTC';
        }
    }, []);

    useEffect(() => {
        let cancelled = false;
        api.get('/api/notification-preferences')
            .then((res) => !cancelled && setData(res))
            .catch((err) => !cancelled && setError(err.message));
        return () => {
            cancelled = true;
            clearTimeout(savedTimer.current);
        };
    }, []);

    const ready = !!data;
    useLayoutEffect(() => {
        if (!ready || prefersReducedMotion() || !rootRef.current) return undefined;
        const tween = gsap.from(rootRef.current.querySelectorAll(':scope > .nx-glass, :scope > .nx-hero'), { opacity: 0, y: 18, duration: 0.45, stagger: 0.06, ease: 'power3.out', clearProps: 'opacity,transform' });
        return () => tween.kill();
    }, [ready]);

    const flash = (kind, text) => {
        setSaved({ kind, text });
        clearTimeout(savedTimer.current);
        savedTimer.current = setTimeout(() => setSaved(null), kind === 'error' ? 4000 : 1600);
    };

    /** Every change is saved as it is made. If the server refuses it, the old value comes back. */
    const save = async (changes) => {
        const before = data.prefs;
        setData((d) => ({ ...d, prefs: { ...d.prefs, ...changes } }));
        try {
            const res = await api.patch('/api/notification-preferences', changes);
            setData((d) => ({ ...d, prefs: res.prefs, email_configured: res.email_configured }));
            flash('ok', 'Saved');
            if ('sound' in changes) refreshSummary();
        } catch (err) {
            setData((d) => ({ ...d, prefs: before }));
            flash('error', err.message);
        }
    };

    if (error) return <div className="nx"><p className="nx-glass nx-note nx-note--error" role="alert">{error}</p></div>;
    if (!data) return <div className="nx" aria-busy="true"><div className="nx-skeleton" /><div className="nx-skeleton" /><div className="nx-skeleton" /></div>;

    const p = data.prefs;
    const all = p.notification_enabled;

    return (
        <div className="nx" ref={rootRef}>
            <Link to="/notifications" className="nx-back"><ArrowLeft {...icon} />Notifications</Link>

            <header className="nx-hero">
                <div className="nx-hero__top">
                    <span className="nx-hero__icon">{all ? <Bell {...icon} /> : <BellOff {...icon} />}</span>
                    <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                        <p className="nx-hero__eyebrow">Settings</p>
                        <h1 className="nx-hero__title">Notifications</h1>
                        <p className="nx-hero__sub">{all ? 'Choose what reaches you, and when.' : 'Everything is paused. Nothing will be sent or collected.'}</p>
                    </div>
                    <Switch checked={all} onChange={(v) => save({ notification_enabled: v })} label="All notifications" />
                </div>
            </header>

            <ThisDevice configured={data.push_configured} devices={data.devices} setDevices={(list) => setData((d) => ({ ...d, devices: list }))} />

            <Card Icon={Bell} title="What to send" sub="Each kind can be switched on its own.">
                {TOGGLES.map((t) => (
                    <Row key={t.key} Icon={t.Icon} label={t.label} hint={t.hint} off={!all}>
                        <Switch checked={p[t.key]} onChange={(v) => save({ [t.key]: v })} label={t.label} disabled={!all} />
                    </Row>
                ))}
            </Card>

            <SmartCard insights={data.insights} prefs={p} all={all} save={save} />

            <EmailCard configured={data.email_configured} prefs={p} all={all} save={save} />

            <Card Icon={CalendarClock} title="Your schedule" sub="Reminders arrive at these times on your own clock.">
                {TIMES.map((t) => {
                    const off = !all || !p[t.toggle];
                    return (
                        <Row key={t.key} Icon={t.Icon} label={t.label} hint={off ? 'Switched off above' : null} off={off}>
                            <input type="time" className="nx-time" aria-label={`${t.label} time`} value={p[t.key]} disabled={off} onChange={(e) => e.target.value && save({ [t.key]: e.target.value })} />
                        </Row>
                    );
                })}
            </Card>

            <Card Icon={MoonStar} title="Quiet hours" sub="No sounds or pop-ups in this window. Alerts still wait for you in the notification center.">
                <Row Icon={MoonStar} label="Use quiet hours" hint={p.quiet_hours_enabled ? `From ${p.quiet_hours_start} to ${p.quiet_hours_end}` : 'Notifications can arrive at any hour'} off={!all}>
                    <Switch checked={p.quiet_hours_enabled} onChange={(v) => save({ quiet_hours_enabled: v })} label="Quiet hours" disabled={!all} />
                </Row>
                <div className={`nx-row nx-row--stack${!all || !p.quiet_hours_enabled ? ' is-off' : ''}`}>
                    <span className="nx-row__icon"><Moon {...icon} /></span>
                    <div className="nx-range">
                        <label htmlFor="quiet-start">From</label>
                        <input id="quiet-start" type="time" className="nx-time" value={p.quiet_hours_start} disabled={!all || !p.quiet_hours_enabled} onChange={(e) => e.target.value && save({ quiet_hours_start: e.target.value })} />
                        <label htmlFor="quiet-end">to</label>
                        <input id="quiet-end" type="time" className="nx-time" value={p.quiet_hours_end} disabled={!all || !p.quiet_hours_enabled} onChange={(e) => e.target.value && save({ quiet_hours_end: e.target.value })} />
                    </div>
                </div>
            </Card>

            <Card Icon={Globe} title="Time zone" sub="Decides when your morning, your evening and your quiet hours are.">
                <Row Icon={Globe} label="Follow this device" hint={p.timezone_auto ? `Currently ${p.timezone.replace(/_/g, ' ')}` : `This device is in ${deviceZone.replace(/_/g, ' ')}`}>
                    <Switch checked={p.timezone_auto} onChange={(v) => save(v ? { timezone_auto: true, timezone: deviceZone } : { timezone_auto: false })} label="Follow this device's time zone" />
                </Row>
                {p.timezone_auto ? null : (
                    <div className="nx-row nx-row--stack">
                        <label htmlFor="tz" className="nx-row__label" style={{ flex: '0 0 100%' }}>Time zone</label>
                        <select id="tz" className="nx-select" value={p.timezone} onChange={(e) => save({ timezone: e.target.value })}>
                            {timeZones(p.timezone).map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
                        </select>
                    </div>
                )}
            </Card>

            <Card Icon={Volume2} title="Sound" sub="How a notification announces itself. Your phone’s own volume and Do Not Disturb still apply.">
                <div className="nx-seg" role="radiogroup" aria-label="Notification sound">
                    {SOUNDS.map((s) => (
                        <button type="button" key={s.key} role="radio" className="nx-seg__btn" aria-checked={p.sound === s.key} onClick={() => p.sound !== s.key && save({ sound: s.key })}>
                            <s.Icon {...icon} />
                            {s.label}
                        </button>
                    ))}
                </div>
            </Card>

            <InstallCard />

            <div className="nx-saved" aria-live="polite">
                <span className={`nx-saved__pill${saved ? ' is-visible' : ''}${saved?.kind === 'error' ? ' nx-saved__pill--error' : ''}`}>
                    {saved?.kind === 'error' ? <CircleAlert {...icon} /> : <Check {...icon} />}
                    {saved?.text || 'Saved'}
                </span>
            </div>
        </div>
    );
}
