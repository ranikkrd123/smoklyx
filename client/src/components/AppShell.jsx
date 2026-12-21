import { useEffect, useLayoutEffect, useRef } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import Icon from './Icon.jsx';
import Brand from './Brand.jsx';
import { useAuth, isAdmin, isSuperAdmin, initials } from '../lib/auth.jsx';
import { useStore, dashActions, flash } from '../lib/store.js';
import { pwaState, promptInstall } from '../lib/pwa.js';
import { useBodyClass, prefersReducedMotion } from '../lib/hooks.js';
import { notifState, useNotificationSync } from '../lib/notifications.js';

function InstallButton() {
    const { canInstall } = useStore(pwaState);
    return (
        <button type="button" id="pwa-install-btn" className={`sx-iconbtn${canInstall ? ' is-visible' : ''}`} aria-label="Install app" title="Install app" onClick={() => promptInstall()}>
            <Icon name="download" />
            <span className="sx-topbar__install-label">Install app</span>
        </button>
    );
}

/** The bell: how many notifications are unread, and the way into the notification center. */
function BellButton() {
    const { available, unread, bump } = useStore(notifState);
    const ref = useRef(null);
    // A small ring when something new arrives.
    useEffect(() => {
        if (!bump || !ref.current || prefersReducedMotion()) return;
        gsap.fromTo(ref.current.querySelector('svg'), { rotate: 0 }, { keyframes: { rotate: [0, -18, 14, -10, 6, 0] }, duration: 0.7, ease: 'power2.out', transformOrigin: '50% 10%' });
        const badge = ref.current.querySelector('.sx-bell__badge');
        if (badge) gsap.fromTo(badge, { scale: 0.4 }, { scale: 1, duration: 0.45, ease: 'back.out(2.4)' });
    }, [bump]);
    if (!available) return null;
    const label = unread > 0 ? `Notifications, ${unread} unread` : 'Notifications';
    return (
        <NavLink to="/notifications" className="sx-iconbtn sx-bell" aria-label={label} title="Notifications" ref={ref}>
            <Icon name="bell" />
            {unread > 0 ? <span className="sx-bell__badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span> : null}
        </NavLink>
    );
}

const navLinkProps = { className: 'sx-navlink' };

/** One bar for every screen size. Below 1024px the links live in the bottom bar instead. */
export function TopBar() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const dash = useStore(dashActions);
    const { pathname } = useLocation();

    const onLogout = async () => {
        await logout();
        navigate('/');
    };

    return (
        <header id="premium-nav" className="sx-topbar">
            <div className="sx-topbar__inner">
                <Link to={user ? '/dashboard' : '/'} className="sx-brand" aria-label="Smokly X">
                    <Brand />
                </Link>

                <nav className="sx-topbar__links" aria-label="Primary">
                    {user ? (
                        <>
                            <NavLink to="/dashboard" {...navLinkProps}>Dashboard</NavLink>
                            <NavLink to="/history" {...navLinkProps}>Analytics</NavLink>
                            <NavLink to="/leaderboard" {...navLinkProps}>Leaderboard</NavLink>
                            <NavLink to="/buddies" {...navLinkProps}>Buddies</NavLink>
                            {isAdmin(user) ? (
                                <Link to="/admin/users" className="sx-navlink" aria-current={pathname.startsWith('/admin') ? 'page' : undefined}>Admin</Link>
                            ) : null}
                            {isSuperAdmin(user) ? (
                                <Link to="/super" className="sx-navlink" aria-current={pathname.startsWith('/super') ? 'page' : undefined}>Super</Link>
                            ) : null}
                        </>
                    ) : (
                        <>
                            <a href="/#features" className="sx-navlink">Features</a>
                            <a href="/#how-it-works" className="sx-navlink">How it works</a>
                        </>
                    )}
                </nav>

                <div className="sx-topbar__actions">
                    {user ? (
                        <>
                            {dash.active ? (
                                <>
                                    <div className="sx-topbar__quick" id="nav-dash-actions-desktop">
                                        <button type="button" className="sx-btn sx-btn--ghost sx-btn--sm js-btn-panic" aria-label="Quit Now" onClick={() => dash.startPanic?.()}>
                                            <Icon name="wind" className="w-4 h-4" />
                                            <span>Pause</span>
                                        </button>
                                        <button
                                            type="button"
                                            className={`sx-btn sx-btn--primary sx-btn--sm js-btn-smoke${dash.smokeLocked ? ' opacity-50 cursor-not-allowed' : ''}`}
                                            aria-label="I Smoked"
                                            aria-disabled={dash.smokeLocked ? 'true' : 'false'}
                                            onClick={(e) => dash.openSmoke?.(e.currentTarget)}
                                        >
                                            <Icon name="plus" className="w-4 h-4" />
                                            <span>Log</span>
                                        </button>
                                    </div>
                                    <button type="button" className="sx-iconbtn sx-topbar__mind js-nav-mind-reset" aria-label="Mind reset" title="Mind reset" onClick={() => dash.openMind?.()}>
                                        <Icon name="brain" />
                                    </button>
                                </>
                            ) : null}
                            <InstallButton />
                            <BellButton />
                            <NavLink to="/profile" className="sx-avatar" title={user.name} aria-label={`Profile: ${user.name}`}>{user.avatar_url ? <img className="sx-avatar__img" src={user.avatar_url} alt="" referrerPolicy="no-referrer" /> : initials(user.name)}</NavLink>
                            <button type="button" className="sx-iconbtn sx-iconbtn--danger" aria-label="Log out" title="Log out" onClick={onLogout}>
                                <Icon name="log-out" />
                            </button>
                        </>
                    ) : (
                        <>
                            <InstallButton />
                            <Link to="/login" className="sx-navlink">Log in</Link>
                            <Link to="/register" className="sx-btn sx-btn--primary sx-btn--sm">Start free</Link>
                        </>
                    )}
                </div>
            </div>
        </header>
    );
}

export function Footer() {
    const { user } = useAuth();
    return (
        <footer className="sx-footer">
            <div className="sx-footer__inner">
                <p className="sx-footer__motto">Track mindfully. Improve gradually.</p>
                <nav className="sx-footer__links" aria-label="Footer">
                    {user ? (
                        <>
                            <Link to="/dashboard">Dashboard</Link>
                            <Link to="/history">Analytics</Link>
                            <Link to="/leaderboard">Leaderboard</Link>
                            <Link to="/buddies">Buddies</Link>
                            <Link to="/notifications">Notifications</Link>
                            <Link to="/profile">Profile</Link>
                        </>
                    ) : (
                        <>
                            <Link to="/">Home</Link>
                            <Link to="/login">Log in</Link>
                            <Link to="/register">Create account</Link>
                        </>
                    )}
                    <Link to="/privacy">Privacy policy</Link>
                    <Link to="/terms">Terms of service</Link>
                </nav>
                <p className="sx-footer__note">
                    &copy; {new Date().getFullYear()} Smokly X · A self-tracking tool, not medical advice. If you want help quitting, talk to a doctor.
                </p>
            </div>
        </footer>
    );
}

/** Which bottom-bar tab matches the page. Profile and leaderboard light none of them. */
function dockKey(pathname, hash) {
    if (pathname.startsWith('/history')) return 'analytics';
    if (pathname.startsWith('/admin') || pathname.startsWith('/super')) return 'admin';
    if (pathname === '/dashboard') {
        const h = hash.toLowerCase();
        if (h.includes('section-calendar')) return 'calendar';
        if (h.includes('section-achievements')) return 'achievements';
        return 'dashboard';
    }
    return '';
}

/** Phone and tablet navigation. The log button sits inside the bar so nothing floats over content. */
export function MobileDock() {
    const { user } = useAuth();
    const { pathname, hash } = useLocation();
    const navigate = useNavigate();
    const dash = useStore(dashActions);
    const dockRef = useRef(null);
    const active = dockKey(pathname, hash);

    useLayoutEffect(() => {
        const dock = dockRef.current;
        if (!dock) return undefined;
        const place = () => {
            const track = dock.querySelector('.mobile-bottom-dock__track');
            const ind = dock.querySelector('.mobile-nav-indicator');
            const el = dock.querySelector('.mobile-nav-item--active');
            if (!track || !ind) return;
            ind.style.opacity = el ? '1' : '0';
            if (!el) return;
            const tr = track.getBoundingClientRect();
            const er = el.getBoundingClientRect();
            const width = Math.min(48, Math.max(28, er.width * 0.55));
            gsap.to(ind, { width, x: er.left - tr.left + er.width / 2 - width / 2, duration: 0.4, ease: 'power3.out' });
        };
        place();
        const ro = new ResizeObserver(place);
        ro.observe(dock);
        return () => ro.disconnect();
    }, [active, user?.role]);

    const onFab = (e) => {
        const fab = e.currentTarget;
        gsap.timeline().to(fab, { scale: 1.18, duration: 0.11, ease: 'power2.out' }).to(fab, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.55)' });
        if (dash.active && dash.openSmoke) dash.openSmoke(null);
        else navigate('/dashboard?openSmoke=1');
    };

    const item = (key, to, icon, label) => (
        <Link to={to} className={`mobile-nav-item${active === key ? ' mobile-nav-item--active' : ''}`} data-nav-key={key} aria-current={active === key ? 'page' : undefined}>
            <Icon name={icon} />
            <span>{label}</span>
        </Link>
    );

    return (
        <div id="mobile-bottom-dock" className="mobile-bottom-dock" role="navigation" aria-label="Main navigation" ref={dockRef}>
            <div className="mobile-bottom-dock__inner">
                <div className="mobile-bottom-dock__track">
                    <span className="mobile-nav-indicator" aria-hidden="true" />
                    {item('dashboard', '/dashboard', 'home', 'Home')}
                    {item('analytics', '/history', 'bar-chart-3', 'Trends')}
                    <div className="mobile-smoke-fab-wrap" id="mobile-smoke-fab-wrap">
                        <button type="button" id="mobile-smoke-fab" className="mobile-smoke-fab" aria-label="I Smoked" onClick={onFab}>
                            <Icon name="plus" />
                        </button>
                    </div>
                    {item('calendar', '/dashboard#section-calendar', 'calendar', 'Calendar')}
                    {item('achievements', '/dashboard#section-achievements', 'award', 'Badges')}
                    {isAdmin(user) ? item('admin', isSuperAdmin(user) ? '/super' : '/admin/users', 'shield', 'Admin') : null}
                </div>
            </div>
        </div>
    );
}

function Flash() {
    const message = useStore(flash);
    const { pathname } = useLocation();
    const shown = useRef(false);
    const onItsPage = !!message && message.path === pathname;
    // A notice is shown on the page it was raised for and cleared once the person moves on.
    useEffect(() => {
        if (!message) {
            shown.current = false;
        } else if (onItsPage) {
            shown.current = true;
        } else if (shown.current) {
            shown.current = false;
            flash.set(null);
        }
    }, [message, onItsPage]);
    if (!onItsPage) return null;
    return (
        <div className={`sx-flash${message.error ? ' sx-flash--error' : ''}`} role={message.error ? 'alert' : 'status'}>
            {message.text}
        </div>
    );
}

/** After moving to a new page, start at the top, or at the section named in the address. */
function ScrollManager() {
    const { pathname, hash } = useLocation();
    useEffect(() => {
        if (hash) {
            // The target may still be loading; try for a moment.
            let tries = 0;
            const go = () => {
                const el = document.getElementById(hash.slice(1));
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                else if (tries++ < 20) setTimeout(go, 100);
            };
            go();
        } else {
            window.scrollTo(0, 0);
        }
    }, [pathname, hash]);
    return null;
}

/** The signed-in frame: top bar, page, footer and the bottom bar on smaller screens. */
export default function AppShell({ children }) {
    useBodyClass('glass-body antialiased has-mobile-dock');
    const { user } = useAuth();
    useNotificationSync(user?.id);
    return (
        <>
            <a href="#main" className="sx-skip-link">Skip to content</a>
            <ScrollManager />
            <TopBar />
            <main id="main" className="glass-page">
                <Flash />
                {children}
            </main>
            <Footer />
            <MobileDock />
        </>
    );
}

export { ScrollManager };
