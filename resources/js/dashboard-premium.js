import '../css/dashboard-premium.css';
import './habit-dashboard.js';

function onReady(fn) {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', fn);
    } else {
        fn();
    }
}

onReady(() => {
    const root = document.getElementById('dashboard-premium-root');
    if (!root) return;

    const gsap = window.gsap;
    if (!gsap) return;

    const nav = document.getElementById('premium-nav');
    if (nav) {
        gsap.from(nav, { y: -12, opacity: 1, duration: 0.35, ease: 'power2.out' });
    }

    const progressFill = document.getElementById('progress-fill');
    if (progressFill) {
        const targetW = progressFill.style.width || '0%';
        progressFill.style.width = '0%';
        gsap.to(progressFill, {
            width: targetW,
            duration: 1.05,
            ease: 'power2.out',
            delay: 0.12,
        });
    }

    const reductionBar = document.getElementById('el-reduction-bar');
    if (reductionBar && reductionBar.style.width && reductionBar.style.width !== '0%') {
        const rw = reductionBar.style.width;
        reductionBar.style.width = '0%';
        gsap.to(reductionBar, { width: rw, duration: 0.85, ease: 'power2.out', delay: 0.35 });
    }

    const achSection = root.querySelector('#section-achievements');
    if (achSection) {
        const achBar = document.getElementById('el-achievement-progress');
        if (achBar) {
            const raw = achBar.getAttribute('data-width-pct') || '0';
            const target = `${Math.min(100, parseFloat(raw, 10) || 0)}%`;
            achBar.style.width = '0%';
            gsap.to(achBar, { width: target, duration: 1.05, ease: 'power2.out', delay: 0.35 });
        }
        const achCards = achSection.querySelectorAll('.ach-badge-card');
        if (achCards.length) {
            gsap.from(achCards, {
                opacity: 0,
                y: 28,
                stagger: 0.08,
                duration: 0.55,
                ease: 'power2.out',
                delay: 0.15,
            });
        }
    }

    /**
     * Scroll-in reveals without ScrollTrigger (avoids removeChild errors when the dashboard
     * updates the DOM via applyDashboard).
     */
    function observeReveal(selector, yOffset, duration, delayForIndex) {
        const els = gsap.utils.toArray(selector);
        if (!els.length || typeof IntersectionObserver === 'undefined') {
            els.forEach((el, i) => {
                gsap.from(el, {
                    y: yOffset,
                    duration,
                    ease: 'power2.out',
                    delay: delayForIndex(i),
                });
            });
            return;
        }
        const io = new IntersectionObserver(
            (entries, obs) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    const el = entry.target;
                    obs.unobserve(el);
                    const i = els.indexOf(el);
                    gsap.from(el, {
                        y: yOffset,
                        duration,
                        ease: 'power2.out',
                        delay: delayForIndex(i),
                    });
                });
            },
            { root: null, rootMargin: '0px 0px -56px 0px', threshold: 0.02 },
        );
        els.forEach((el) => io.observe(el));
    }

    observeReveal('.js-reveal', 18, 0.4, (i) => Math.min(i * 0.02, 0.18));
    observeReveal('.js-chart-reveal', 20, 0.45, () => 0);

});
