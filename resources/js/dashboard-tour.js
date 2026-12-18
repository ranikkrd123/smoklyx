import Shepherd from 'shepherd.js';
import 'shepherd.js/dist/css/shepherd.css';
import '../css/onboarding-tour.css';

const LS_KEY = 'smoklyx_onboarding_step';

function getConfig() {
    return window.__ST_ONBOARDING__ || null;
}

function getTargetElement(selector) {
    if (!selector || typeof selector !== 'string') return null;
    return document.querySelector(selector);
}

async function markComplete(url, csrf) {
    try {
        await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-CSRF-TOKEN': csrf,
                'X-Requested-With': 'XMLHttpRequest',
            },
            body: '{}',
            credentials: 'same-origin',
        });
    } catch (e) {
        /* non-blocking */
    }
    localStorage.removeItem(LS_KEY);
}

function initTour() {
    const cfg = getConfig();
    if (!cfg?.enabled) return;

    const s = cfg.strings;
    let pulseEl = null;
    let tourFinished = false;

    const tour = new Shepherd.Tour({
        useModalOverlay: true,
        defaultStepOptions: {
            classes: 'shepherd-theme-smoklyx',
            scrollTo: true,
            scrollToHandler(el) {
                el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
            },
            cancelIcon: { enabled: true },
        },
    });

    function clearPulse() {
        if (pulseEl && window.gsap) {
            window.gsap.killTweensOf(pulseEl);
            pulseEl.style.removeProperty('box-shadow');
        }
        pulseEl = null;
    }

    function pulseTarget(selector) {
        clearPulse();
        const el = getTargetElement(selector);
        if (!el || !window.gsap) return;
        pulseEl = el;
        window.gsap.fromTo(
            el,
            { boxShadow: '0 0 0 0 rgba(200, 97, 58, 0)' },
            {
                boxShadow:
                    '0 0 0 3px rgba(200, 97, 58, 0.55), 0 0 32px rgba(168, 77, 43, 0.35)',
                duration: 0.75,
                repeat: -1,
                yoyo: true,
                ease: 'sine.inOut',
            }
        );
    }

    tour.on('show', (ev) => {
        const step = ev.step;
        const tip = step?.el;
        if (window.gsap && tip) {
            window.gsap.fromTo(
                tip,
                { opacity: 0, y: 14 },
                { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }
            );
        }
        const attach = step?.options?.attachTo;
        const sel = attach && typeof attach.element === 'string' ? attach.element : null;
        if (sel && sel !== '#tour-completion-anchor') {
            pulseTarget(sel);
        } else {
            clearPulse();
        }
        if (step?.id) {
            localStorage.setItem(LS_KEY, step.id);
        }
    });

    tour.on('hide', () => {
        clearPulse();
    });

    async function finishTour() {
        if (tourFinished) return;
        tourFinished = true;
        clearPulse();
        await markComplete(cfg.completeUrl, cfg.csrf);
        tour.complete();
    }

    tour.on('cancel', () => {
        if (tourFinished) return;
        tourFinished = true;
        clearPulse();
        void markComplete(cfg.completeUrl, cfg.csrf);
    });

    const totalSteps = 8;

    const progress = (n) => {
        const txt = s.stepIndicator.replace(':current', String(n)).replace(':total', String(totalSteps));
        return `<p class="shepherd-progress">${txt}</p>`;
    };

    const steps = [
        {
            id: 'tour-1',
            title: s.step1Title,
            text: progress(1) + `<p>${s.step1Text}</p>`,
            attachTo: { element: '#dashboard-premium-root', on: 'bottom' },
            buttons: [
                {
                    text: s.skip,
                    classes: 'shepherd-button-secondary',
                    action() {
                        finishTour();
                    },
                },
                {
                    text: s.next,
                    action() {
                        tour.next();
                    },
                },
            ],
        },
        {
            id: 'tour-2',
            title: s.step2Title,
            text: progress(2) + `<p>${s.step2Text}</p>`,
            attachTo: { element: '#btn-smoke', on: 'top' },
            buttons: [
                {
                    text: s.back,
                    classes: 'shepherd-button-secondary',
                    action() {
                        tour.back();
                    },
                },
                {
                    text: s.skip,
                    classes: 'shepherd-button-secondary',
                    action() {
                        finishTour();
                    },
                },
                {
                    text: s.next,
                    action() {
                        tour.next();
                    },
                },
            ],
        },
        {
            id: 'tour-3',
            title: s.step3Title,
            text: progress(3) + `<p>${s.step3Text}</p>`,
            attachTo: { element: '#tour-progress-section', on: 'bottom' },
            buttons: [
                {
                    text: s.back,
                    classes: 'shepherd-button-secondary',
                    action() {
                        tour.back();
                    },
                },
                {
                    text: s.skip,
                    classes: 'shepherd-button-secondary',
                    action() {
                        finishTour();
                    },
                },
                {
                    text: s.next,
                    action() {
                        tour.next();
                    },
                },
            ],
        },
        {
            id: 'tour-4',
            title: s.step4Title,
            text: progress(4) + `<p>${s.step4Text}</p>`,
            attachTo: { element: '#gap-tracker-card', on: 'bottom' },
            buttons: [
                {
                    text: s.back,
                    classes: 'shepherd-button-secondary',
                    action() {
                        tour.back();
                    },
                },
                {
                    text: s.skip,
                    classes: 'shepherd-button-secondary',
                    action() {
                        finishTour();
                    },
                },
                {
                    text: s.next,
                    action() {
                        tour.next();
                    },
                },
            ],
        },
        {
            id: 'tour-5',
            title: s.step5Title,
            text: progress(5) + `<p>${s.step5Text}</p>`,
            attachTo: { element: '#gap-control-card', on: 'top' },
            buttons: [
                {
                    text: s.back,
                    classes: 'shepherd-button-secondary',
                    action() {
                        tour.back();
                    },
                },
                {
                    text: s.skip,
                    classes: 'shepherd-button-secondary',
                    action() {
                        finishTour();
                    },
                },
                {
                    text: s.next,
                    action() {
                        tour.next();
                    },
                },
            ],
        },
        {
            id: 'tour-6',
            title: s.step6Title,
            text: progress(6) + `<p>${s.step6Text}</p>`,
            attachTo: { element: '#tour-analytics-section', on: 'top' },
            buttons: [
                {
                    text: s.back,
                    classes: 'shepherd-button-secondary',
                    action() {
                        tour.back();
                    },
                },
                {
                    text: s.skip,
                    classes: 'shepherd-button-secondary',
                    action() {
                        finishTour();
                    },
                },
                {
                    text: s.next,
                    action() {
                        tour.next();
                    },
                },
            ],
        },
        {
            id: 'tour-7',
            title: s.step7Title,
            text: progress(7) + `<p>${s.step7Text}</p>`,
            attachTo: { element: '#section-achievements', on: 'top' },
            buttons: [
                {
                    text: s.back,
                    classes: 'shepherd-button-secondary',
                    action() {
                        tour.back();
                    },
                },
                {
                    text: s.skip,
                    classes: 'shepherd-button-secondary',
                    action() {
                        finishTour();
                    },
                },
                {
                    text: s.next,
                    action() {
                        tour.next();
                    },
                },
            ],
        },
        {
            id: 'tour-8',
            title: s.step8Title,
            text: progress(8) + `<p>${s.step8Text}</p>`,
            attachTo: { element: '#tour-settings-strip', on: 'bottom' },
            buttons: [
                {
                    text: s.back,
                    classes: 'shepherd-button-secondary',
                    action() {
                        tour.back();
                    },
                },
                {
                    text: s.skip,
                    classes: 'shepherd-button-secondary',
                    action() {
                        finishTour();
                    },
                },
                {
                    text: s.next,
                    action() {
                        tour.next();
                    },
                },
            ],
        },
        {
            id: 'tour-9',
            title: s.doneTitle,
            text: `<p>${s.doneText}</p>`,
            attachTo: { element: '#tour-completion-anchor', on: 'bottom' },
            buttons: [
                {
                    text: s.back,
                    classes: 'shepherd-button-secondary',
                    action() {
                        tour.back();
                    },
                },
                {
                    text: s.finish,
                    action() {
                        finishTour();
                    },
                },
            ],
        },
    ];

    steps.forEach((step) => tour.addStep(step));

    function startTour() {
        const last = localStorage.getItem(LS_KEY);
        const validIds = steps.map((x) => x.id);
        if (last && validIds.includes(last)) {
            tour.show(last);
        } else {
            tour.start();
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            setTimeout(startTour, 400);
        });
    } else {
        setTimeout(startTour, 400);
    }
}

initTour();
