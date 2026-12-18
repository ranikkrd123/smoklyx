function onReady(fn) {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', fn);
    } else {
        fn();
    }
}

function getDashboardUrl() {
    return document.getElementById('mobile-bottom-dock')?.dataset?.dashboardUrl || document.body?.dataset?.dashboardUrl || '/dashboard';
}

function syncMobileNavActive() {
    const dock = document.getElementById('mobile-bottom-dock');
    if (!dock) return;

    const path = window.location.pathname;
    const hash = (window.location.hash || '').toLowerCase();
    let dashPath;
    try {
        dashPath = new URL(getDashboardUrl(), window.location.origin).pathname;
    } catch {
        dashPath = '/dashboard';
    }

    // An empty value means "no tab is current" (profile, leaderboard).
    let key = dock.dataset.initialActive ?? 'dashboard';
    if (path.includes('/history')) {
        key = 'analytics';
    } else if (path.includes('/admin') || path.includes('/super')) {
        key = 'admin';
    } else if (path === dashPath || path.endsWith('/dashboard')) {
        if (hash.includes('section-calendar')) key = 'calendar';
        else if (hash.includes('section-achievements')) key = 'achievements';
        else key = 'dashboard';
    }

    const items = dock.querySelectorAll('.mobile-nav-item[data-nav-key]');
    let activeEl = null;
    items.forEach((el) => {
        const k = el.getAttribute('data-nav-key');
        const on = k === key;
        el.classList.toggle('mobile-nav-item--active', on);
        if (on) activeEl = el;
    });

    moveNavIndicator(dock, activeEl);
}

function moveNavIndicator(dock, activeEl) {
    const track = dock.querySelector('.mobile-bottom-dock__track');
    const ind = dock.querySelector('.mobile-nav-indicator');
    if (!track || !ind) return;
    ind.style.opacity = activeEl ? '1' : '0';
    if (!activeEl) return;

    const tr = track.getBoundingClientRect();
    const er = activeEl.getBoundingClientRect();
    const indW = Math.min(48, Math.max(28, er.width * 0.55));
    const x = er.left - tr.left + er.width / 2 - indW / 2;

    if (window.gsap) {
        gsap.to(ind, {
            width: indW,
            x,
            duration: 0.4,
            ease: 'power3.out',
        });
    } else {
        ind.style.width = `${indW}px`;
        ind.style.transform = `translateX(${x}px)`;
    }
}

function initSmokeFab() {
    const fab = document.getElementById('mobile-smoke-fab');
    if (!fab || !window.gsap) return;

    fab.addEventListener('click', (e) => {
        if (fab.disabled) return;
        e.preventDefault();
        gsap
            .timeline()
            .to(fab, { scale: 1.18, duration: 0.11, ease: 'power2.out' })
            .to(fab, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.55)' });

        const dashPath = new URL(getDashboardUrl(), window.location.origin).pathname;
        const onDashboard = window.location.pathname === dashPath || window.location.pathname.endsWith('/dashboard');
        const btn = document.getElementById('btn-smoke') || document.querySelector('.js-btn-smoke');

        if (onDashboard && btn) {
            btn.click();
        } else {
            window.location.href = `${getDashboardUrl()}?openSmoke=1`;
        }
    });
}

onReady(() => {
    const dock = document.getElementById('mobile-bottom-dock');
    if (!dock) return;

    syncMobileNavActive();
    requestAnimationFrame(() => requestAnimationFrame(() => syncMobileNavActive()));
    window.addEventListener('hashchange', syncMobileNavActive);
    window.addEventListener('popstate', syncMobileNavActive);

    const ro = new ResizeObserver(() => syncMobileNavActive());
    ro.observe(dock);

    dock.querySelectorAll('.mobile-nav-item').forEach((link) => {
        link.addEventListener(
            'pointerdown',
            () => {
                if (!window.gsap) return;
                gsap.fromTo(link, { scale: 0.94 }, { scale: 1.06, duration: 0.28, ease: 'back.out(1.35)' });
            },
            { passive: true }
        );
    });

    initSmokeFab();

    if (window.lucide && typeof lucide.createIcons === 'function') {
        lucide.createIcons({ attrs: { 'stroke-width': 2 } });
    }
});
