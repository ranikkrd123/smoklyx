import Shepherd from 'shepherd.js';
import gsap from 'gsap';
import 'shepherd.js/dist/css/shepherd.css';
import '../../styles/onboarding-tour.css';
import { api } from '../../lib/api.js';

export const TOUR_STEP_KEY = 'smoklyx_onboarding_step';

const STEPS = [
    ['#dashboard-premium-root', 'bottom', 'Your main dashboard', 'This is your home base — today’s counts, limits, and motivation at a glance.'],
    ['#btn-smoke', 'top', 'Log a cigarette', 'Tap “I Smoked” to record a smoke and pick what triggered it. Honest logs help you improve.'],
    ['#tour-progress-section', 'bottom', 'Daily progress', 'This bar shows how close you are to your daily limit — stay aware, not judged.'],
    ['#gap-tracker-card', 'bottom', 'Time gap tracker', 'See how long you wait between cigarettes today. Longer gaps usually mean more control.'],
    ['#gap-control-card', 'top', 'Gap control mode', 'Set a cooldown goal. We’ll help you wait it out with timers and nudges.'],
    ['#tour-analytics-section', 'top', 'Analytics & patterns', 'Trigger analytics on this page show what sets off your cravings. Open History for weekly trends and hourly patterns.'],
    ['#section-achievements', 'top', 'Achievements', 'Earn badges as you build streaks and hit milestones — small wins add up.'],
    ['#tour-settings-strip', 'bottom', 'Limits & preferences', 'Adjust your daily limit, price per cigarette, goals, and quit mode from these cards and inputs.'],
];

/**
 * The first-visit walkthrough. `onDone` runs once, whether the person finishes or skips.
 * Returns a function that takes the tour down (used when leaving the page).
 */
export function startTour(onDone) {
    let finished = false;
    let pulseEl = null;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const tour = new Shepherd.Tour({
        useModalOverlay: true,
        defaultStepOptions: {
            classes: 'shepherd-theme-smoklyx',
            scrollTo: true,
            scrollToHandler: (el) => el?.scrollIntoView?.({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }),
            cancelIcon: { enabled: true },
        },
    });

    const clearPulse = () => {
        if (pulseEl) {
            gsap.killTweensOf(pulseEl);
            pulseEl.style.removeProperty('box-shadow');
        }
        pulseEl = null;
    };
    const pulse = (selector) => {
        clearPulse();
        const el = document.querySelector(selector);
        if (!el || reduce) return;
        pulseEl = el;
        gsap.fromTo(
            el,
            { boxShadow: '0 0 0 0 rgba(80, 70, 229, 0)' },
            { boxShadow: '0 0 0 3px rgba(80, 70, 229, 0.55), 0 0 32px rgba(67, 56, 202, 0.35)', duration: 0.75, repeat: -1, yoyo: true, ease: 'sine.inOut' },
        );
    };

    const markComplete = () => {
        try {
            localStorage.removeItem(TOUR_STEP_KEY);
        } catch {
            /* private mode */
        }
        api.post('/api/onboarding/complete').catch(() => {});
        onDone?.();
    };
    const finish = () => {
        if (finished) return;
        finished = true;
        clearPulse();
        markComplete();
        tour.complete();
    };

    tour.on('show', (ev) => {
        const step = ev.step;
        if (step?.el && !reduce) gsap.fromTo(step.el, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' });
        const selector = step?.options?.attachTo?.element;
        if (typeof selector === 'string' && selector !== '#tour-completion-anchor') pulse(selector);
        else clearPulse();
        try {
            if (step?.id) localStorage.setItem(TOUR_STEP_KEY, step.id);
        } catch {
            /* private mode */
        }
    });
    tour.on('hide', clearPulse);
    tour.on('cancel', () => {
        if (finished) return;
        finished = true;
        clearPulse();
        markComplete();
    });

    const back = { text: 'Back', classes: 'shepherd-button-secondary', action: () => tour.back() };
    const skip = { text: 'Skip', classes: 'shepherd-button-secondary', action: finish };
    const next = { text: 'Next', action: () => tour.next() };

    STEPS.forEach(([element, on, title, text], i) => {
        tour.addStep({
            id: `tour-${i + 1}`,
            title,
            text: `<p class="shepherd-progress">Step ${i + 1} of ${STEPS.length}</p><p>${text}</p>`,
            attachTo: { element, on },
            buttons: i === 0 ? [skip, next] : [back, skip, next],
        });
    });
    tour.addStep({
        id: `tour-${STEPS.length + 1}`,
        title: 'You’re all set!',
        text: '<p>🎉 You know the basics. Come back anytime — we’re with you on the journey.</p>',
        attachTo: { element: '#tour-completion-anchor', on: 'bottom' },
        buttons: [back, { text: 'Finish', action: finish }],
    });

    const timer = setTimeout(() => {
        let last = null;
        try {
            last = localStorage.getItem(TOUR_STEP_KEY);
        } catch {
            /* private mode */
        }
        if (last && tour.steps.some((s) => s.id === last)) tour.show(last);
        else tour.start();
    }, 400);

    return () => {
        clearTimeout(timer);
        clearPulse();
        // Leaving the page is not the same as finishing: the tour comes back next time.
        finished = true;
        if (tour.isActive()) tour.cancel();
    };
}
