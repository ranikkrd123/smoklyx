import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler } from './api.js';
import { setQueueOwner, unsubscribePush, flushOutbox } from './pwa.js';
import { resetNotifications } from './notifications.js';

// The last signed-in person is remembered on the device so the app can open with no
// connection (to log a cigarette offline). It is only a name to show: every request is
// still checked against the sign-in cookie by the server.
const USER_KEY = 'smoklyx-user';
export const DASH_CACHE_KEY = 'smoklyx-dashboard';
function remember(user) {
    try {
        if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
        else {
            localStorage.removeItem(USER_KEY);
            localStorage.removeItem(DASH_CACHE_KEY);
        }
    } catch {
        /* private mode */
    }
}
function remembered() {
    try {
        return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
        return null;
    }
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [ready, setReady] = useState(false);
    const [googleEnabled, setGoogleEnabled] = useState(false);
    // True right after a deliberate sign-out, so the person lands on the home page, not the sign-in form.
    const [signedOut, setSignedOut] = useState(false);

    const refresh = useCallback(async () => {
        try {
            const data = await api.get('/api/auth/me');
            setUser(data.user);
            remember(data.user);
            setGoogleEnabled(!!data.google_enabled);
            return data.user;
        } catch (err) {
            // No connection: carry on as the person who was last signed in here.
            const offlineUser = err?.status === 0 ? remembered() : null;
            setUser(offlineUser);
            return offlineUser;
        } finally {
            setReady(true);
        }
    }, []);

    useEffect(() => {
        refresh();
        // A session that ended (or an account that was disabled) drops back to the sign-in page.
        setUnauthorizedHandler(() => {
            remember(null);
            setUser(null);
        });
        return () => setUnauthorizedHandler(null);
    }, [refresh]);

    const logout = useCallback(async () => {
        try {
            // This browser stops receiving the account's notifications before the session ends.
            await unsubscribePush({ remember: false });
            await api.post('/api/auth/logout');
        } finally {
            remember(null);
            resetNotifications();
            setSignedOut(true);
            setUser(null);
        }
    }, []);

    useEffect(() => {
        if (ready && user) remember(user);
    }, [ready, user]);

    useEffect(() => {
        if (user) setSignedOut(false);
        // Offline logs are tied to the account they were saved for.
        setQueueOwner(user?.id ?? null);
        if (user) flushOutbox();
    }, [user]);

    const value = useMemo(() => ({ user, setUser, ready, refresh, logout, googleEnabled, signedOut }), [user, ready, refresh, logout, googleEnabled, signedOut]);
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** The session ended: forget who was signed in on this device. */
export const forgetUser = () => remember(null);

export const isSuperAdmin = (u) => u?.role === 'super_admin';
/** Admins and super admins both reach the admin area. */
export const isAdmin = (u) => u?.role === 'admin' || u?.role === 'super_admin';

export function initials(name) {
    const parts = String(name || '').trim().split(/\s+/);
    const out = ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase();
    return out || '?';
}
