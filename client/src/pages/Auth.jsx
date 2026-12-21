import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import gsap from 'gsap';
import Icon from '../components/Icon.jsx';
import Brand from '../components/Brand.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useBodyClass, useTitle, prefersReducedMotion } from '../lib/hooks.js';
import '../styles/register-premium.css';

const DEFAULT_ASIDE = {
    eyebrow: 'One day at a time',
    title: 'You don’t have to quit today. You just have to notice.',
    text: 'Count honestly, stretch the gaps, and let the numbers come down at your pace.',
};

/** Sign-in pages are a quiet two-column sheet: a reassuring note on one side, the form on the other. */
function AuthShell({ aside = DEFAULT_ASIDE, children }) {
    useBodyClass('auth-premium-body antialiased');
    const root = useRef(null);

    // One gentle entrance; nothing loops or keeps moving afterwards.
    useEffect(() => {
        if (prefersReducedMotion()) return undefined;
        const ctx = gsap.context(() => {
            gsap.from('.reg-card-animate', { y: 18, duration: 0.5, ease: 'power2.out', clearProps: 'transform' });
            gsap.from('.reg-visual-headline', { y: 12, duration: 0.6, ease: 'power2.out', delay: 0.05, clearProps: 'transform' });
        }, root);
        return () => ctx.revert();
    }, []);

    return (
        <div className="sx-auth" ref={root}>
            <aside className="sx-auth__aside">
                <Link to="/" className="sx-brand sx-auth__brand" aria-label="Smokly X"><Brand /></Link>
                <div className="sx-auth__note reg-visual-headline">
                    <p className="sx-eyebrow">{aside.eyebrow}</p>
                    <h1 className="sx-auth__headline">{aside.title}</h1>
                    <p className="sx-auth__sub reg-visual-subtext">{aside.text}</p>
                </div>
                <ul className="sx-auth__points">
                    <li><Icon name="mouse-pointer-click" /><span>Log a cigarette in one tap</span></li>
                    <li><Icon name="heart" /><span>No guilt, no lectures</span></li>
                    <li><Icon name="smartphone" /><span>Works on any phone, installs like an app</span></li>
                </ul>
            </aside>
            <main id="main" className="sx-auth__main">
                <Link to="/" className="sx-brand sx-auth__brand-mobile" aria-label="Smokly X"><Brand /></Link>
                <div className="sx-auth__card reg-card-animate">{children}</div>
                <p className="sx-auth__back"><Link to="/">&larr; Back to home</Link></p>
                <p className="sx-auth__legal"><Link to="/privacy">Privacy policy</Link> · <Link to="/terms">Terms of service</Link></p>
            </main>
        </div>
    );
}

const FieldError = ({ errors, name }) => (errors?.[name]?.[0] ? <p className="sx-error" role="alert">{errors[name][0]}</p> : null);

/** Password input with a show/hide button. */
function PasswordField({ id, label, autoComplete, hint, value, onChange, errors }) {
    const [show, setShow] = useState(false);
    return (
        <div className="sx-field">
            <label className="sx-label" htmlFor={id}>{label}</label>
            <div className="sx-inputwrap">
                <input id={id} className="sx-input" type={show ? 'text' : 'password'} name={id} required autoComplete={autoComplete} aria-describedby={hint ? `${id}-hint` : undefined} value={value} onChange={(e) => onChange(e.target.value)} />
                <button type="button" className="sx-inputwrap__btn" aria-pressed={show ? 'true' : 'false'} aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((s) => !s)}>
                    <Icon name={show ? 'eye-off' : 'eye'} />
                </button>
            </div>
            {hint ? <p className="sx-help" id={`${id}-hint`}>{hint}</p> : null}
            <FieldError errors={errors} name={id} />
        </div>
    );
}

// Sign-in with Google comes back to this page with a short code when it does not work out.
const SIGNIN_ERRORS = {
    google_cancelled: 'Google sign-in was cancelled. You can try again whenever you like.',
    google_expired: 'That sign-in took too long or was opened in another tab. Please try again.',
    google_failed: 'Google sign-in did not go through. Please try again.',
    google_invalid: 'We could not confirm your Google account. Please try again.',
    google_unverified: 'Your email address has not been verified with Google yet. Verify it with Google, or log in with your password.',
    google_no_email: 'Your Google account did not share an email address, so we cannot sign you in with it.',
    google_other_account: 'This email is already linked to a different Google account. Log in with your password instead.',
    google_unavailable: 'We could not reach Google just now. Please try again in a moment.',
    google_setup: 'Google sign-in is not available right now. Please log in with your email and password.',
    google_off: 'Google sign-in is not available right now. Please log in with your email and password.',
    account_disabled: 'This account has been disabled.',
    signin_failed: 'We could not sign you in just now. Please try again in a moment.',
};
const signinError = (code) => (code ? SIGNIN_ERRORS[code] || SIGNIN_ERRORS.google_failed : null);

function GoogleButton({ label = 'Continue with Google' }) {
    const { googleEnabled } = useAuth();
    if (!googleEnabled) return null;
    return (
        <>
            <div className="sx-auth__divider" role="separator"><span>or</span></div>
            <a href="/api/auth/google" className="sx-btn sx-btn--ghost sx-btn--lg sx-btn--block">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.600-.2-2.300H12v4.400h6.500a5.500 5.500 0 0 1-2.400 3.600v3h3.900c2.300-2.100 3.500-5.200 3.500-8.700Z"/><path fill="#34A853" d="M12 24c3.200 0 6-1.100 8-2.900l-3.900-3c-1.100.7-2.500 1.200-4.100 1.200-3.100 0-5.800-2.100-6.700-5H1.300v3.100A12 12 0 0 0 12 24Z"/><path fill="#FBBC05" d="M5.300 14.300a7.200 7.200 0 0 1 0-4.600V6.600H1.300a12 12 0 0 0 0 10.800l4-3.100Z"/><path fill="#EA4335" d="M12 4.800c1.800 0 3.300.6 4.600 1.800l3.400-3.400A12 12 0 0 0 1.300 6.600l4 3.100c.900-2.900 3.600-4.900 6.700-4.900Z"/></svg>
                <span>{label}</span>
            </a>
        </>
    );
}

/** Shared form state: values, field errors and a busy flag while the request is out. */
function useAuthForm(initial) {
    const [values, setValues] = useState(initial);
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const set = (name) => (v) => setValues((s) => ({ ...s, [name]: v }));
    const submit = (fn) => async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setErrors({});
        try {
            await fn(values);
        } catch (err) {
            setErrors(Object.keys(err.errors || {}).length ? err.errors : { email: [err.message] });
        } finally {
            setBusy(false);
        }
    };
    return { values, set, errors, busy, submit };
}

/** Signed-in people have no business on the sign-in pages. */
function useRedirectIfSignedIn() {
    const { user } = useAuth();
    return user ? <Navigate to="/dashboard" replace /> : null;
}

export function Login() {
    useTitle('Log in');
    const { setUser } = useAuth();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const f = useAuthForm({ email: '', password: '', remember: true });
    const redirect = useRedirectIfSignedIn();
    if (redirect) return redirect;

    const notice = params.get('status');
    const oauthError = signinError(params.get('error'));
    const onSubmit = f.submit(async (v) => {
        const data = await api.post('/api/auth/login', v);
        setUser(data.user);
        navigate('/dashboard');
    });

    return (
        <AuthShell aside={{ eyebrow: 'Welcome back', title: 'Good to see you again.', text: 'Whatever today looked like, logging it is the win. Let’s pick up where you left off.' }}>
            <p className="sx-eyebrow">Welcome back</p>
            <h2 className="sx-auth__title">Log in</h2>
            <p className="sx-auth__lead">Sign in to continue your journey.</p>
            {notice ? <p className="sx-flash" role="status">{notice}</p> : null}
            {oauthError ? <p className="sx-flash sx-flash--error" role="alert">{oauthError}</p> : null}

            <form id="login-premium-form" className="sx-auth__form" onSubmit={onSubmit} noValidate={false}>
                <div className="sx-field">
                    <label className="sx-label" htmlFor="email">Email</label>
                    <input id="email" className="sx-input" type="email" name="email" required autoFocus autoComplete="username" inputMode="email" placeholder="you@example.com" value={f.values.email} onChange={(e) => f.set('email')(e.target.value)} />
                    <FieldError errors={f.errors} name="email" />
                </div>
                <PasswordField id="password" label="Password" autoComplete="current-password" value={f.values.password} onChange={f.set('password')} errors={f.errors} />
                <div className="sx-auth__row">
                    <label className="sx-check" htmlFor="remember_me">
                        <input id="remember_me" type="checkbox" name="remember" checked={f.values.remember} onChange={(e) => f.set('remember')(e.target.checked)} />
                        <span>Keep me signed in</span>
                    </label>
                    <Link className="sx-auth__link" to="/forgot-password">Forgot password?</Link>
                </div>
                <button type="submit" className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block" disabled={f.busy}>Log in</button>
            </form>

            <GoogleButton />
            <p className="sx-auth__switch">Need an account? <Link to="/register">Create account</Link></p>
        </AuthShell>
    );
}

export function Register() {
    useTitle('Create account');
    const { setUser } = useAuth();
    const navigate = useNavigate();
    const f = useAuthForm({ name: '', email: '', password: '', password_confirmation: '' });
    const redirect = useRedirectIfSignedIn();
    if (redirect) return redirect;

    const onSubmit = f.submit(async (v) => {
        const data = await api.post('/api/auth/register', v);
        setUser(data.user);
        navigate('/dashboard');
    });

    return (
        <AuthShell>
            <p className="sx-eyebrow">Start your journey today</p>
            <h2 className="sx-auth__title">Create account</h2>
            <p className="sx-auth__lead">Takes about a minute. Free, and you track on your own terms.</p>

            <form id="register-premium-form" className="sx-auth__form" onSubmit={onSubmit}>
                <div className="sx-field">
                    <label className="sx-label" htmlFor="name">Name</label>
                    <input id="name" className="sx-input" type="text" name="name" required autoFocus autoComplete="name" placeholder="Your name" value={f.values.name} onChange={(e) => f.set('name')(e.target.value)} />
                    <FieldError errors={f.errors} name="name" />
                </div>
                <div className="sx-field">
                    <label className="sx-label" htmlFor="email">Email</label>
                    <input id="email" className="sx-input" type="email" name="email" required autoComplete="username" inputMode="email" placeholder="you@example.com" value={f.values.email} onChange={(e) => f.set('email')(e.target.value)} />
                    <FieldError errors={f.errors} name="email" />
                </div>
                <PasswordField id="password" label="Password" autoComplete="new-password" hint="At least 8 characters." value={f.values.password} onChange={f.set('password')} errors={f.errors} />
                <PasswordField id="password_confirmation" label="Confirm Password" autoComplete="new-password" value={f.values.password_confirmation} onChange={f.set('password_confirmation')} errors={f.errors} />
                <button type="submit" className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block" disabled={f.busy}>Create Account</button>
                <p className="sx-auth__agree">By creating an account you agree to our <Link to="/terms">terms of service</Link> and <Link to="/privacy">privacy policy</Link>.</p>
                <p className="sx-auth__fine">Small steps = Big change</p>
            </form>

            <GoogleButton label="Sign up with Google" />
            <p className="sx-auth__switch">Already have an account? <Link to="/login">Log in</Link></p>
        </AuthShell>
    );
}

const RECOVERY_ASIDE = { eyebrow: 'Password recovery', title: 'It happens to everyone.', text: 'We’ll email you a link to choose a new password. Your log stays exactly as you left it.' };

export function ForgotPassword() {
    useTitle('Forgot password');
    const [status, setStatus] = useState(null);
    const f = useAuthForm({ email: '' });
    const onSubmit = f.submit(async (v) => {
        setStatus(null);
        setStatus((await api.post('/api/auth/forgot-password', v)).status);
    });

    return (
        <AuthShell aside={RECOVERY_ASIDE}>
            <p className="sx-eyebrow">Password recovery</p>
            <h2 className="sx-auth__title">Forgot password?</h2>
            <p className="sx-auth__lead">No problem. Enter your email and we will send you a reset link.</p>
            {status ? <p className="sx-flash" role="status">{status}</p> : null}

            <form id="forgot-password-premium-form" className="sx-auth__form" onSubmit={onSubmit}>
                <div className="sx-field">
                    <label className="sx-label" htmlFor="email">Email</label>
                    <input id="email" className="sx-input" type="email" name="email" required autoFocus autoComplete="username" inputMode="email" placeholder="you@example.com" value={f.values.email} onChange={(e) => f.set('email')(e.target.value)} />
                    <FieldError errors={f.errors} name="email" />
                </div>
                <button type="submit" className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block" disabled={f.busy}>Email Password Reset Link</button>
            </form>

            <p className="sx-auth__switch"><Link to="/login">Back to log in</Link></p>
        </AuthShell>
    );
}

export function ResetPassword() {
    useTitle('Reset password');
    const { token } = useParams();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const f = useAuthForm({ email: params.get('email') || '', password: '', password_confirmation: '' });
    const onSubmit = f.submit(async (v) => {
        const data = await api.post('/api/auth/reset-password', { ...v, token });
        navigate(`/login?status=${encodeURIComponent(data.status)}`);
    });

    return (
        <AuthShell aside={RECOVERY_ASIDE}>
            <p className="sx-eyebrow">Password recovery</p>
            <h2 className="sx-auth__title">Choose a new password</h2>
            <p className="sx-auth__lead">Pick something you have not used before.</p>

            <form className="sx-auth__form" onSubmit={onSubmit}>
                <div className="sx-field">
                    <label className="sx-label" htmlFor="email">Email</label>
                    <input id="email" className="sx-input" type="email" name="email" required autoComplete="username" inputMode="email" value={f.values.email} onChange={(e) => f.set('email')(e.target.value)} />
                    <FieldError errors={f.errors} name="email" />
                </div>
                <PasswordField id="password" label="Password" autoComplete="new-password" hint="At least 8 characters." value={f.values.password} onChange={f.set('password')} errors={f.errors} />
                <PasswordField id="password_confirmation" label="Confirm Password" autoComplete="new-password" value={f.values.password_confirmation} onChange={f.set('password_confirmation')} errors={f.errors} />
                <button type="submit" className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block" disabled={f.busy}>Reset Password</button>
            </form>

            <p className="sx-auth__switch"><Link to="/login">Back to log in</Link></p>
        </AuthShell>
    );
}
