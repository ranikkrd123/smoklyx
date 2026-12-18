import '../css/register-premium.css';
import './pwa';

function runLucide() {
    if (window.lucide && typeof lucide.createIcons === 'function') {
        lucide.createIcons({ attrs: { 'stroke-width': 2 } });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    runLucide();

    // "Show password" toggles
    document.querySelectorAll('[data-sx-reveal]').forEach((btn) => {
        const input = document.getElementById(btn.getAttribute('data-sx-reveal'));
        if (!input) return;
        btn.addEventListener('click', () => {
            const show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            btn.setAttribute('aria-pressed', show ? 'true' : 'false');
            btn.querySelector('[data-sx-reveal-on]')?.classList.toggle('hidden', !show);
            btn.querySelector('[data-sx-reveal-off]')?.classList.toggle('hidden', show);
        });
    });

    // One gentle entrance; nothing loops or keeps moving afterwards.
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (window.gsap && !reduce) {
        const card = document.querySelector('.reg-card-animate');
        const note = document.querySelector('.reg-visual-headline');
        if (card) gsap.from(card, { y: 18, duration: 0.5, ease: 'power2.out', clearProps: 'transform' });
        if (note) gsap.from(note, { y: 12, duration: 0.6, ease: 'power2.out', delay: 0.05, clearProps: 'transform' });
    }
});
