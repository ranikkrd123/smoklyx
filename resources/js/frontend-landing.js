import '../css/frontend-landing.css';

function runLucide() {
    if (window.lucide && typeof lucide.createIcons === 'function') {
        lucide.createIcons({ attrs: { 'stroke-width': 2 } });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    runLucide();

    // Content is fully visible without JS; this only adds a soft rise on arrival.
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!window.gsap || reduce) return;

    gsap.from('.fe-hero-reveal', { y: 18, opacity: 0, duration: 0.6, stagger: 0.07, ease: 'power2.out', clearProps: 'all' });

    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
        (entries, obs) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                obs.unobserve(entry.target);
                gsap.from(entry.target, { y: 22, opacity: 0, duration: 0.55, ease: 'power2.out', clearProps: 'all' });
            });
        },
        { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
    );
    document.querySelectorAll('.fe-reveal').forEach((el) => io.observe(el));
});
