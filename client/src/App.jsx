import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import AppShell from './components/AppShell.jsx';
import { Splash, PwaStatus, MobileInstallPrompt } from './components/Pwa.jsx';
import { useAuth, isAdmin, isSuperAdmin, forgetUser } from './lib/auth.jsx';
import { setUnauthorizedHandler } from './lib/api.js';
import Landing from './pages/Landing.jsx';
import { Login, Register, ForgotPassword, ResetPassword } from './pages/Auth.jsx';

// Signed-in pages load on demand so the landing and sign-in pages stay light.
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const History = lazy(() => import('./pages/History.jsx'));
const Leaderboard = lazy(() => import('./pages/Leaderboard.jsx'));
const Buddies = lazy(() => import('./pages/Buddies.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const Notifications = lazy(() => import('./pages/Notifications.jsx'));
const NotificationSettings = lazy(() => import('./pages/NotificationSettings.jsx'));
const Privacy = lazy(() => import('./pages/Privacy.jsx'));
const Terms = lazy(() => import('./pages/Terms.jsx'));
const adminPage = (name) => lazy(() => import('./pages/Admin.jsx').then((m) => ({ default: m[name] })));
const AdminUsers = adminPage('AdminUsers');
const AdminTop = adminPage('AdminTop');
const AdminUser = adminPage('AdminUser');
const AdminUserCreate = adminPage('AdminUserCreate');
const AdminUserEdit = adminPage('AdminUserEdit');
const SuperDashboard = adminPage('SuperDashboard');
const SuperAdmins = adminPage('SuperAdmins');

const Loading = () => <p className="text-on-glass-muted" role="status" aria-live="polite">Loading…</p>;

/** Everything inside needs a signed-in account; `allow` narrows it to a role. */
function Protected({ allow }) {
    const { user, signedOut } = useAuth();
    const location = useLocation();
    // A buddy invite opened while signed out is kept for after sign-in.
    if (!user && location.pathname === '/buddies') {
        const code = new URLSearchParams(location.search).get('code');
        try {
            if (code) sessionStorage.setItem('smoklyx-buddy-code', code);
        } catch {
            /* storage is unavailable */
        }
    }
    if (!user) return signedOut ? <Navigate to="/" replace /> : <Navigate to="/login" replace state={{ from: location.pathname }} />;
    if (allow && !allow(user)) return <Navigate to="/dashboard" replace />;
    return <Outlet />;
}

function SignedInFrame() {
    return (
        <AppShell>
            <Suspense fallback={<Loading />}>
                <Outlet />
            </Suspense>
        </AppShell>
    );
}

function NotFound() {
    const { user } = useAuth();
    return <Navigate to={user ? '/dashboard' : '/'} replace />;
}

export default function App() {
    const { ready, setUser } = useAuth();
    const navigate = useNavigate();

    // A session that ends while the app is open sends the person back to sign in.
    useEffect(() => {
        setUnauthorizedHandler(() => {
            forgetUser();
            setUser(null);
            navigate('/login');
        });
        return () => setUnauthorizedHandler(null);
    }, [navigate, setUser]);

    // Tapping a notification brings the app forward and opens the page it points to.
    useEffect(() => {
        const go = (e) => {
            const url = String(e.detail?.url || '');
            if (url.startsWith('/') && !url.startsWith('//')) navigate(url);
        };
        window.addEventListener('smoklyx:navigate', go);
        return () => window.removeEventListener('smoklyx:navigate', go);
    }, [navigate]);

    if (!ready) return <Splash />;

    return (
        <>
            <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password/:token" element={<ResetPassword />} />
                <Route path="/privacy" element={<Suspense fallback={null}><Privacy /></Suspense>} />
                <Route path="/terms" element={<Suspense fallback={null}><Terms /></Suspense>} />

                <Route element={<Protected />}>
                    <Route element={<SignedInFrame />}>
                        <Route path="/dashboard" element={<Dashboard />} />
                        <Route path="/history" element={<History />} />
                        <Route path="/leaderboard" element={<Leaderboard />} />
                        <Route path="/buddies" element={<Buddies />} />
                        <Route path="/profile" element={<Profile />} />
                        <Route path="/notifications" element={<Notifications />} />
                        <Route path="/notifications/settings" element={<NotificationSettings />} />
                        <Route element={<Protected allow={isAdmin} />}>
                            <Route path="/admin" element={<Navigate to="/admin/users" replace />} />
                            <Route path="/admin/users" element={<AdminUsers />} />
                            <Route path="/admin/users/create" element={<AdminUserCreate />} />
                            <Route path="/admin/top-smokers" element={<AdminTop />} />
                            <Route path="/admin/users/:id" element={<AdminUser />} />
                            <Route path="/admin/users/:id/edit" element={<AdminUserEdit />} />
                        </Route>
                        <Route element={<Protected allow={isSuperAdmin} />}>
                            <Route path="/super" element={<SuperDashboard />} />
                            <Route path="/super/admins" element={<SuperAdmins />} />
                        </Route>
                    </Route>
                </Route>

                <Route path="*" element={<NotFound />} />
            </Routes>
            <PwaStatus />
            <MobileInstallPrompt />
        </>
    );
}
