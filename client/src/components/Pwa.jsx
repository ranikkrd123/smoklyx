import { useEffect, useState } from 'react';
import { useStore } from '../lib/store.js';
import { useAuth } from '../lib/auth.jsx';
import { BrandMark } from './Brand.jsx';
import Icon from './Icon.jsx';
import {
    pwaState, promptInstall, subscribePush, resyncPush, getVapidKey, pushSupport, bannerSnoozed, snoozeBanner, isMobileViewport, isStandalone,
    isLikelyIOS, hasDeferredInstall, IOS_HINT,
} from '../lib/pwa.js';
import '../styles/pwa.css';

/** The short branded screen shown once per browser session while the app loads. */
export function Splash() {
    const [phase, setPhase] = useState(() => (sessionStorage.getItem('smoklyx-splash-dismissed') ? 'gone' : 'show'));
    useEffect(() => {
        if (phase !== 'show') return undefined;
        const t1 = setTimeout(() => {
            sessionStorage.setItem('smoklyx-splash-dismissed', '1');
            setPhase('hide');
        }, 700);
        const t2 = setTimeout(() => setPhase('gone'), 1250);
        return () => {
            clearTimeout(t1);
            clearTimeout(t2);
        };
    }, [phase]);
    if (phase === 'gone') return null;
    return (
        <div id="pwa-splash" className={`pwa-splash${phase === 'hide' ? ' pwa-splash--hide' : ''}`} aria-hidden="true">
            <div className="pwa-splash__inner">
                <div className="pwa-splash__logo"><BrandMark /></div>
                <p className="pwa-splash__name">Smokly X</p>
            </div>
        </div>
    );
}

/** Offline notice and short confirmations. */
export function PwaStatus() {
    const { online, toast, pending, syncing, justSynced } = useStore(pwaState);
    // Logs saved on this device: how many are waiting, when they are going out, and when they have arrived.
    const pill = syncing
        ? { cls: ' is-visible is-syncing', icon: 'refresh-cw', text: 'Syncing your offline logs…' }
        : pending > 0
          ? { cls: ' is-visible', icon: 'cloud-off', text: `${pending} ${pending === 1 ? 'log' : 'logs'} waiting to sync` }
          : justSynced
            ? { cls: ' is-visible is-done', icon: 'check-circle', text: 'All logs synced' }
            : { cls: '', icon: 'check-circle', text: '' };
    return (
        <>
            <div id="pwa-sync-pill" role="status" className={pill.cls.trim()}>
                <Icon name={pill.icon} />
                {pill.text}
            </div>
            <div id="pwa-offline-bar" role="status" className={online ? '' : 'is-visible'}>
                You&apos;re offline, but tracking still works — we&apos;ll sync when you&apos;re back.
            </div>
            <div id="pwa-push-toast" role="status" className={toast ? 'is-visible' : ''}>{toast}</div>
        </>
    );
}

const SHEET_SEEN_KEY = 'smoklyx-install-sheet-seen';

/** On phones, a signed-in person is offered the home-screen app once in a while. */
export function MobileInstallPrompt() {
    const { user } = useAuth();
    const { swReady } = useStore(pwaState);
    const [open, setOpen] = useState(false);
    const [shown, setShown] = useState(false);
    const [canPush, setCanPush] = useState(false);

    useEffect(() => {
        // Offered once per visit at most, and never pushed: "Maybe later" puts it away for ten days.
        if (!user || !swReady || !isMobileViewport() || isStandalone() || bannerSnoozed() || sessionStorage.getItem(SHEET_SEEN_KEY)) return undefined;
        let cancelled = false;
        // Offer notifications only where they can be switched on and are not on already.
        getVapidKey().then((k) => !cancelled && setCanPush(!!k && pushSupport() === 'ok' && Notification.permission === 'default'));
        const t = setTimeout(() => {
            if (cancelled) return;
            sessionStorage.setItem(SHEET_SEEN_KEY, '1');
            setOpen(true);
            requestAnimationFrame(() => setShown(true));
        }, 2800);
        return () => {
            cancelled = true;
            clearTimeout(t);
        };
    }, [user, swReady]);

    // If this person allowed notifications on this device before, make sure the server still has it.
    useEffect(() => {
        if (!user || !swReady) return undefined;
        const t = setTimeout(() => {
            resyncPush();
        }, 4000);
        return () => clearTimeout(t);
    }, [user, swReady]);

    if (!open || !user) return null;
    const later = () => {
        snoozeBanner(10);
        setShown(false);
        setTimeout(() => setOpen(false), 320);
    };
    return (
        <div id="pwa-mobile-prompt" className={`pwa-mobile-prompt${shown ? ' is-visible' : ''}`} role="dialog" aria-modal="false" aria-labelledby="pwa-mobile-prompt-title">
            <div className="pwa-mobile-prompt__card">
                <h2 id="pwa-mobile-prompt-title" className="pwa-mobile-prompt__title">Install Smokly X</h2>
                <p className="pwa-mobile-prompt__body">Add the app to your home screen and turn on notifications for reminders and nudges.</p>
                {isLikelyIOS() && !hasDeferredInstall() ? <p className="pwa-mobile-prompt__hint">{IOS_HINT}</p> : null}
                <div className="pwa-mobile-prompt__actions">
                    <button type="button" className="pwa-mobile-prompt__btn pwa-mobile-prompt__btn--primary" onClick={() => promptInstall()}>Install app</button>
                    {canPush ? (
                        <button type="button" className="pwa-mobile-prompt__btn pwa-mobile-prompt__btn--secondary" onClick={() => subscribePush().then((r) => r.ok && setCanPush(false))}>Enable notifications</button>
                    ) : null}
                    <button type="button" className="pwa-mobile-prompt__btn pwa-mobile-prompt__btn--ghost" onClick={later}>Maybe later</button>
                </div>
            </div>
        </div>
    );
}
