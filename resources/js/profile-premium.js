import '../css/profile-premium.css';

function runLucide() {
    if (window.lucide && typeof lucide.createIcons === 'function') {
        lucide.createIcons({ attrs: { 'stroke-width': 2 } });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    runLucide();
    if (window.gsap) {
        gsap.from('.profile-premium-animate', {
            opacity: 0,
            y: 20,
            duration: 0.5,
            stagger: 0.07,
            ease: 'power2.out',
        });
    }
});
