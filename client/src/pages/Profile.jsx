import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import Modal from '../components/Modal.jsx';
import { api } from '../lib/api.js';
import { useAuth, initials } from '../lib/auth.jsx';
import { showFlash, useStore } from '../lib/store.js';
import { themeState, setTheme } from '../lib/theme.js';
import '../styles/extras.css';
import { useEnter } from '../lib/page.jsx';
import { useTitle } from '../lib/hooks.js';
import '../styles/profile-premium.css';

const Err = ({ errors, name }) => (errors?.[name]?.[0] ? <p className="mt-2 text-sm text-red-600" role="alert">{errors[name][0]}</p> : null);

/** A short "Saved." that fades by itself, shown after a successful save. */
function useSaved() {
    const [saved, setSaved] = useState(false);
    const mark = () => {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
    };
    return [saved, mark];
}

function CardHead({ icon, iconClass = '', title, children }) {
    return (
        <div className="flex gap-4 mb-6">
            <div className={`profile-premium-icon ${iconClass}`}><Icon name={icon} className="w-5 h-5" /></div>
            <div className="min-w-0">
                <h2 className="text-lg font-semibold text-on-glass">{title}</h2>
                <p className="text-sm text-on-glass-muted mt-0.5">{children}</p>
            </div>
        </div>
    );
}

function ProfileInfo() {
    const { user, setUser } = useAuth();
    const [form, setForm] = useState({ name: user.name, email: user.email });
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [saved, markSaved] = useSaved();

    const onSubmit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setErrors({});
        try {
            const data = await api.patch('/api/profile', form);
            setUser(data.user);
            markSaved();
        } catch (err) {
            setErrors(Object.keys(err.errors || {}).length ? err.errors : { name: [err.message] });
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className="profile-premium-animate profile-premium-card p-5 sm:p-6">
            <CardHead icon="user" title="Profile information">Update your name and email.</CardHead>
            <form className="space-y-5" onSubmit={onSubmit}>
                <div>
                    <label className="profile-premium-label" htmlFor="name">Name</label>
                    <input id="name" name="name" type="text" className="profile-premium-input" required autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                    <Err errors={errors} name="name" />
                </div>
                <div>
                    <label className="profile-premium-label" htmlFor="email">Email</label>
                    <input id="email" name="email" type="email" className="profile-premium-input" required autoComplete="username" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                    <Err errors={errors} name="email" />
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button type="submit" className="btn-gradient text-sm font-semibold py-2.5 px-6 rounded-full" disabled={busy}>Save changes</button>
                    {saved ? <p className="text-sm font-medium text-emerald-600" role="status">Saved.</p> : null}
                </div>
            </form>
        </section>
    );
}

const EMPTY_PASSWORD = { current_password: '', password: '', password_confirmation: '' };

function PasswordCard() {
    const [form, setForm] = useState(EMPTY_PASSWORD);
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [saved, markSaved] = useSaved();
    const bind = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) });

    const onSubmit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setErrors({});
        try {
            await api.put('/api/auth/password', form);
            setForm(EMPTY_PASSWORD);
            markSaved();
        } catch (err) {
            setErrors(Object.keys(err.errors || {}).length ? err.errors : { current_password: [err.message] });
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className="profile-premium-animate profile-premium-card p-5 sm:p-6">
            <CardHead icon="key" title="Update password">Use a long, unique password. You can change it anytime.</CardHead>
            <form className="space-y-5" onSubmit={onSubmit}>
                <div>
                    <label className="profile-premium-label" htmlFor="update_password_current_password">Current password</label>
                    <input id="update_password_current_password" name="current_password" type="password" className="profile-premium-input" autoComplete="current-password" {...bind('current_password')} />
                    <Err errors={errors} name="current_password" />
                </div>
                <div>
                    <label className="profile-premium-label" htmlFor="update_password_password">New password</label>
                    <input id="update_password_password" name="password" type="password" className="profile-premium-input" autoComplete="new-password" {...bind('password')} />
                    <Err errors={errors} name="password" />
                </div>
                <div>
                    <label className="profile-premium-label" htmlFor="update_password_password_confirmation">Confirm new password</label>
                    <input id="update_password_password_confirmation" name="password_confirmation" type="password" className="profile-premium-input" autoComplete="new-password" {...bind('password_confirmation')} />
                    <Err errors={errors} name="password_confirmation" />
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button type="submit" className="btn-gradient text-sm font-semibold py-2.5 px-6 rounded-full" disabled={busy}>Update password</button>
                    {saved ? <p className="text-sm font-medium text-emerald-600" role="status">Saved.</p> : null}
                </div>
            </form>
        </section>
    );
}

function DeleteCard() {
    const { setUser } = useAuth();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [password, setPassword] = useState('');
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);

    const close = () => {
        setOpen(false);
        setPassword('');
        setErrors({});
    };

    const onSubmit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setErrors({});
        try {
            await api.delete('/api/profile', { password });
            setUser(null);
            navigate('/');
        } catch (err) {
            setErrors(Object.keys(err.errors || {}).length ? err.errors : { password: [err.message] });
            setBusy(false);
        }
    };

    return (
        <section className="profile-premium-animate profile-premium-card profile-premium-danger-zone p-5 sm:p-6">
            <div className="flex gap-4 mb-4">
                <div className="profile-premium-icon !bg-red-100 !text-red-700"><Icon name="trash-2" className="w-5 h-5" /></div>
                <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-on-glass">Delete account</h2>
                    <p className="text-sm text-on-glass-muted mt-0.5">Permanently remove your account and associated data. This cannot be undone.</p>
                </div>
            </div>
            <button type="button" className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-100 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-500/25 transition-colors" onClick={() => setOpen(true)}>
                <Icon name="alert-triangle" className="w-4 h-4 shrink-0" />
                Delete account
            </button>

            <Modal open={open} onClose={close} id="confirm-user-deletion" labelledBy="delete-account-title">
                <form className="modal-glass w-full max-w-lg p-6 sm:p-8" onSubmit={onSubmit}>
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-100 text-red-700 mb-4"><Icon name="alert-circle" className="w-6 h-6" /></div>
                    <h2 className="text-lg font-semibold text-on-glass" id="delete-account-title">Are you sure?</h2>
                    <p className="mt-2 text-sm text-on-glass-muted leading-relaxed">
                        Once your account is deleted, all of its resources and data will be permanently deleted. Enter your password to confirm.
                    </p>
                    <div className="mt-6">
                        <label htmlFor="delete_password" className="profile-premium-label">Password</label>
                        <input id="delete_password" name="password" type="password" className="profile-premium-input" placeholder="Current password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
                        <Err errors={errors} name="password" />
                    </div>
                    <div className="mt-8 flex flex-wrap justify-end gap-3">
                        <button type="button" className="rounded-xl border border-ink-200 bg-ink-50 px-4 py-2.5 text-sm font-medium text-on-glass hover:bg-ink-100 transition-colors" onClick={close}>Cancel</button>
                        <button type="submit" className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition-colors" disabled={busy}>Delete forever</button>
                    </div>
                </form>
            </Modal>
        </section>
    );
}

export default function Profile() {
    useTitle('Profile');
    const { user, setUser } = useAuth();
    const navigate = useNavigate();
    const ref = useEnter(true, '.profile-premium-animate');
    const theme = useStore(themeState);

    const restartTour = async () => {
        const data = await api.post('/api/onboarding/restart');
        setUser({ ...user, is_onboarded: false });
        try {
            localStorage.removeItem('smoklyx_onboarding_step');
        } catch {
            /* private mode */
        }
        showFlash(data.status, { path: '/dashboard' });
        navigate('/dashboard');
    };

    return (
        <div className="profile-premium-root mx-auto space-y-6 sm:space-y-8 pb-4" ref={ref}>
            <div className="profile-premium-animate profile-premium-hero p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5">
                <div className="profile-premium-avatar" aria-hidden="true">{user.avatar_url ? <img className="sx-avatar__img" src={user.avatar_url} alt="" referrerPolicy="no-referrer" /> : initials(user.name)}</div>
                <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-widest text-indigo-700 mb-1">Account</p>
                    <h1 className="text-2xl sm:text-3xl text-on-glass">{user.name}</h1>
                    <p className="text-sm text-on-glass-muted mt-1 truncate">{user.email}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                        <Link to="/dashboard" className="inline-flex items-center gap-2 rounded-full border border-ink-200 bg-ink-50 px-3 py-1.5 text-xs font-medium text-on-glass hover:bg-ink-100 transition-colors">
                            <Icon name="layout-dashboard" className="w-3.5 h-3.5" />
                            Back to dashboard
                        </Link>
                    </div>
                </div>
            </div>

            <div className="space-y-5 sm:space-y-6">
                <ProfileInfo />
                <PasswordCard />
                <DeleteCard />
            </div>

            <div className="profile-premium-animate profile-premium-card p-5 sm:p-6">
                <div className="flex gap-4">
                    <div className="profile-premium-icon"><Icon name="moon" className="w-5 h-5" /></div>
                    <div className="min-w-0 flex-1">
                        <h2 className="text-base font-semibold text-on-glass" id="appearance-title">Appearance</h2>
                        <p className="text-sm text-on-glass-muted mt-1">Light, dark, or the same as this device. Saved on this device only.</p>
                        <div className="theme-seg mt-4" role="radiogroup" aria-labelledby="appearance-title">
                            {[['light', 'Light'], ['dark', 'Dark'], ['system', 'Device']].map(([key, label]) => (
                                <button type="button" key={key} role="radio" aria-checked={theme === key} className="theme-seg__btn" onClick={() => setTheme(key)}>{label}</button>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            <div className="profile-premium-animate profile-premium-card p-5 sm:p-6">
                <div className="flex gap-4">
                    <div className="profile-premium-icon"><Icon name="file-down" className="w-5 h-5" /></div>
                    <div className="min-w-0 flex-1">
                        <h2 className="text-base font-semibold text-on-glass">Your data</h2>
                        <p className="text-sm text-on-glass-muted mt-1">Download everything you have logged as a spreadsheet file (CSV): daily totals, every cigarette with its trigger, mood and note, and other nicotine. Useful to show a doctor.</p>
                        <a href="/api/export.csv" download className="mt-4 inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-ink-50 px-4 py-2.5 text-sm font-medium text-on-glass hover:bg-ink-100 transition-colors">
                            <Icon name="download" className="w-4 h-4" />
                            Download my data
                        </a>
                    </div>
                </div>
            </div>

            <div className="profile-premium-animate profile-premium-card p-5 sm:p-6">
                <div className="flex gap-4">
                    <div className="profile-premium-icon"><Icon name="bell" className="w-5 h-5" /></div>
                    <div className="min-w-0 flex-1">
                        <h2 className="text-base font-semibold text-on-glass">Notifications</h2>
                        <p className="text-sm text-on-glass-muted mt-1">Limit alerts, reminders, quiet hours and the devices that receive them.</p>
                        <Link to="/notifications/settings" className="mt-4 inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-ink-50 px-4 py-2.5 text-sm font-medium text-on-glass hover:bg-ink-100 transition-colors">
                            <Icon name="settings" className="w-4 h-4" />
                            Notification settings
                        </Link>
                    </div>
                </div>
            </div>

            <div className="profile-premium-animate profile-premium-card p-5 sm:p-6">
                <div className="flex gap-4">
                    <div className="profile-premium-icon !bg-amber-100 !text-amber-700"><Icon name="sparkles" className="w-5 h-5" /></div>
                    <div className="min-w-0 flex-1">
                        <h2 className="text-base font-semibold text-on-glass">Guided tour</h2>
                        <p className="text-sm text-on-glass-muted mt-1">Run the dashboard walkthrough again. You will be redirected to the dashboard when the tour starts.</p>
                        <button type="button" className="mt-4 inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-ink-50 px-4 py-2.5 text-sm font-medium text-on-glass hover:bg-ink-100 transition-colors" onClick={restartTour}>
                            <Icon name="play-circle" className="w-4 h-4" />
                            Restart tour
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
