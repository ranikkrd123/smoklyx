import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler } from './api.js';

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
            setGoogleEnabled(!!data.google_enabled);
            return data.user;
        } catch {
            setUser(null);
            return null;
        } finally {
            setReady(true);
        }
    }, []);

    useEffect(() => {
        refresh();
        // A session that ended (or an account that was disabled) drops back to the sign-in page.
        setUnauthorizedHandler(() => setUser(null));
        return () => setUnauthorizedHandler(null);
    }, [refresh]);

    const logout = useCallback(async () => {
        try {
            await api.post('/api/auth/logout');
        } finally {
            setSignedOut(true);
            setUser(null);
        }
    }, []);

    useEffect(() => {
        if (user) setSignedOut(false);
    }, [user]);

    const value = useMemo(() => ({ user, setUser, ready, refresh, logout, googleEnabled, signedOut }), [user, ready, refresh, logout, googleEnabled, signedOut]);
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

export const isSuperAdmin = (u) => u?.role === 'super_admin';
/** Admins and super admins both reach the admin area. */
export const isAdmin = (u) => u?.role === 'admin' || u?.role === 'super_admin';

export function initials(name) {
    const parts = String(name || '').trim().split(/\s+/);
    const out = ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase();
    return out || '?';
}
