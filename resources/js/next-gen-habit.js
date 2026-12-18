import '../css/next-gen-habit.css';
const RING_LEN = 2 * Math.PI * 52;

const MICRO = [
    "🔥 You're stronger than the urge",
    '⏳ Just a little more…',
    '💪 Control is building',
];

function getCsrfHeaders() {
    const token = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
    return {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-CSRF-TOKEN': token || '',
        'X-Requested-With': 'XMLHttpRequest',
    };
}

function parseBootstrap() {
    const el = document.getElementById('next-gen-bootstrap');
    if (!el?.textContent) return {};
    try {
        return JSON.parse(el.textContent);
    } catch {
        return {};
    }
}

function formatDuration(ms) {
    if (ms <= 0) return '0:00';
    const s = Math.ceil(ms / 1000);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function showToast(msg) {
    if (typeof window.showModal === 'function') {
        window.showModal(msg);
    } else {
        window.alert(msg);
    }
}

function runConfetti(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);
    const pieces = Array.from({ length: 80 }, () => ({
        x: Math.random() * w,
        y: Math.random() * -h,
        vy: 2 + Math.random() * 4,
        vx: -2 + Math.random() * 4,
        c: `hsl(${Math.random() * 360},80%,60%)`,
        s: 4 + Math.random() * 6,
    }));
    let frames = 0;
    function tick() {
        ctx.clearRect(0, 0, w, h);
        pieces.forEach((p) => {
            p.x += p.vx;
            p.y += p.vy;
            if (p.y > h) p.y = -10;
            ctx.fillStyle = p.c;
            ctx.fillRect(p.x, p.y, p.s, p.s);
        });
        frames++;
        if (frames < 120) requestAnimationFrame(tick);
    }
    tick();
}

let ngAudioCtx = null;

function getNgAudioContext() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!ngAudioCtx || ngAudioCtx.state === 'closed') {
        ngAudioCtx = new Ctx();
    }
    return ngAudioCtx;
}

/** Soft chime; requires resumed AudioContext (mobile starts suspended until user gesture). */
function maybePlaySuccessTone() {
    const ctx = getNgAudioContext();
    if (!ctx) return;

    const play = () => {
        try {
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.connect(g);
            g.connect(ctx.destination);
            o.frequency.value = 523.25;
            g.gain.value = 0.08;
            o.start();
            setTimeout(() => {
                try {
                    o.stop();
                } catch {
                    /* ignore */
                }
            }, 220);
        } catch {
            /* ignore */
        }
    };

    try {
        if (ctx.state === 'suspended') {
            void ctx.resume().then(play);
        } else {
            play();
        }
    } catch {
        /* ignore */
    }
}

const MIND_RESET_SOUND_LS = 'smoklyx-mind-reset-sound';

let mindResetAudio = null;
let mindResetFallbackOsc = null;
let mindResetFallbackGain = null;
let mindResetOscFadeTimer = null;

function stopMindResetOscFallback() {
    if (mindResetOscFadeTimer) {
        clearTimeout(mindResetOscFadeTimer);
        mindResetOscFadeTimer = null;
    }
    const osc = mindResetFallbackOsc;
    const g = mindResetFallbackGain;
    mindResetFallbackOsc = null;
    mindResetFallbackGain = null;
    if (!osc && !g) return;
    try {
        const actx = g?.context;
        if (g && actx && actx.state !== 'closed') {
            const now = actx.currentTime;
            g.gain.cancelScheduledValues(now);
            const v = g.gain.value;
            g.gain.setValueAtTime(Math.max(0.001, Math.min(v, 0.12)), now);
            g.gain.linearRampToValueAtTime(0, now + 0.22);
        }
    } catch {
        /* ignore */
    }
    mindResetOscFadeTimer = setTimeout(() => {
        mindResetOscFadeTimer = null;
        try {
            osc?.stop();
            osc?.disconnect();
        } catch {
            /* ignore */
        }
        try {
            g?.disconnect();
        } catch {
            /* ignore */
        }
    }, 280);
}

function startMindResetOscillatorFallback() {
    stopMindResetOscFallback();
    const ctx = getNgAudioContext();
    if (!ctx) return;
    const arm = () => {
        try {
            const osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.value = 196;
            const g = ctx.createGain();
            g.gain.value = 0;
            osc.connect(g);
            g.connect(ctx.destination);
            const now = ctx.currentTime;
            g.gain.linearRampToValueAtTime(0.055, now + 0.45);
            osc.start(now);
            mindResetFallbackOsc = osc;
            mindResetFallbackGain = g;
        } catch {
            /* ignore */
        }
    };
    try {
        if (ctx.state === 'suspended') {
            void ctx.resume().then(arm);
        } else {
            arm();
        }
    } catch {
        /* ignore */
    }
}

function parseMindTracks() {
    const el = document.getElementById('ng-mind-tracks');
    if (!el?.textContent) return [];
    try {
        const arr = JSON.parse(el.textContent);
        return Array.isArray(arr) ? arr.filter((u) => typeof u === 'string' && u.length > 0) : [];
    } catch {
        return [];
    }
}

function pickMindTrackIndex(tracks, mode) {
    if (!tracks.length) return -1;
    if (mode === 'random') {
        return Math.floor(Math.random() * tracks.length);
    }
    const i = parseInt(mode, 10);
    if (Number.isFinite(i) && i >= 0 && i < tracks.length) {
        return i;
    }
    return 0;
}

function stopMindResetAmbient() {
    const a = mindResetAudio;
    mindResetAudio = null;
    if (!a) return;
    try {
        a.pause();
        a.removeAttribute('src');
        a.load();
    } catch {
        /* ignore */
    }
}

/**
 * Loop MP3 ambience until Exit. `pick` = 'random' | '0' | '1' | '2' from select, or omit to read #ng-mind-track-pick.
 */
function startMindResetAmbient(pick) {
    stopMindResetAmbient();
    const tracks = parseMindTracks();
    if (!tracks.length) {
        startMindResetOscillatorFallback();
        return;
    }

    const sel = document.getElementById('ng-mind-track-pick');
    const mode = pick != null ? pick : sel?.value || 'random';
    const idx = pickMindTrackIndex(tracks, mode);
    if (idx < 0) {
        startMindResetOscillatorFallback();
        return;
    }

    const url = tracks[idx];
    const audio = new Audio(url);
    audio.loop = true;
    audio.volume = 0.45;
    mindResetAudio = audio;
    audio.addEventListener(
        'error',
        () => {
            if (mindResetAudio !== audio) return;
            mindResetAudio = null;
            try {
                audio.pause();
            } catch {
                /* ignore */
            }
            startMindResetOscillatorFallback();
        },
        { once: true },
    );
    void audio.play().catch(() => {
        startMindResetOscillatorFallback();
    });
}

function initNextGenHabit() {
    const root = document.getElementById('next-gen-habit-root');
    if (!root) return;

    let delayTimer = null;
    let microTimer = null;
    let microIdx = 0;
    let mindTween = null;

    const ringProg = document.getElementById('ng-delay-ring-prog');
    const countdownEl = document.getElementById('ng-delay-countdown');
    const microEl = document.getElementById('ng-delay-micro');
    const statusLine = document.getElementById('ng-delay-status-line');
    const streakEl = document.getElementById('ng-delay-streak');
    const rateEl = document.getElementById('ng-delay-rate');
    const attemptsEl = document.getElementById('ng-delay-attempts');
    const avgEl = document.getElementById('ng-delay-avg');
    const aiLine = document.getElementById('ng-delay-ai-line');

    const interruptModal = document.getElementById('ng-delay-interrupt-modal');
    const successModal = document.getElementById('ng-delay-success-modal');
    const failModal = document.getElementById('ng-delay-fail-modal');
    const whyModal = document.getElementById('ng-why-modal');
    const mindModal = document.getElementById('ng-mind-modal');
    const breathOrb = document.getElementById('ng-breath-orb');

    function setDelayChipsDisabled(on) {
        root.querySelectorAll('.js-ng-delay-start, .js-ng-delay-custom, .js-ng-delay-lock-hour').forEach((b) => {
            b.disabled = !!on;
        });
    }

    function stopDelayUi() {
        if (delayTimer) clearInterval(delayTimer);
        delayTimer = null;
        if (microTimer) clearInterval(microTimer);
        microTimer = null;
        setDelayChipsDisabled(false);
        if (ringProg) {
            ringProg.style.strokeDashoffset = String(RING_LEN);
        }
        if (countdownEl) countdownEl.textContent = '—';
        if (microEl) microEl.textContent = '';
        if (statusLine) statusLine.textContent = window.__ngStrIdle || '';
    }

    function tickDelay(data) {
        const until = data.delay_locked_until;
        const started = data.delay_started_at;
        const plannedMin = data.delay_planned_minutes;
        if (!until || !started || !plannedMin) {
            stopDelayUi();
            return;
        }
        const end = new Date(until).getTime();
        const start = new Date(started).getTime();
        const total = Math.max(1, end - start);

        function frame() {
            const now = Date.now();
            const left = end - now;
            const elapsed = Math.min(total, Math.max(0, now - start));
            const pct = Math.min(100, (elapsed / total) * 100);
            if (ringProg) {
                ringProg.style.strokeDasharray = String(RING_LEN);
                ringProg.style.strokeDashoffset = String(RING_LEN * (1 - pct / 100));
            }
            if (countdownEl) {
                const strong = window.__ngStrStayStrong || 'Stay strong';
                countdownEl.textContent = `${strong} — ${formatDuration(left)}`;
            }
            if (left <= 0) {
                clearInterval(delayTimer);
                delayTimer = null;
                postJson(root.dataset.delayComplete || '', {}).then((payload) => {
                    if (payload && typeof window.applyDashboard === 'function') {
                        window.applyDashboard(payload);
                    }
                    openSuccess(payload);
                }).catch(() => {});
            }
        }

        stopDelayUi();
        setDelayChipsDisabled(true);
        frame();
        delayTimer = setInterval(frame, 1000);

        microIdx = 0;
        if (microEl) microEl.textContent = MICRO[microIdx % MICRO.length];
        if (microTimer) clearInterval(microTimer);
        microTimer = setInterval(() => {
            microIdx++;
            if (microEl) microEl.textContent = MICRO[microIdx % MICRO.length];
        }, 12000);
    }

    function postJson(url, body) {
        return fetch(url, {
            method: 'POST',
            headers: getCsrfHeaders(),
            credentials: 'same-origin',
            body: JSON.stringify(body),
        }).then((r) =>
            r.json().then((data) => {
                if (!r.ok) {
                    const err = new Error(data.message || r.statusText);
                    err.data = data;
                    throw err;
                }
                return data;
            }),
        );
    }

    function openSuccess(payload) {
        const xp = payload?.delay_xp_gained;
        const el = document.getElementById('ng-success-xp');
        if (el) {
            el.textContent =
                xp != null
                    ? `+${xp} XP · ${window.__ngStrStreak || 'Streak'} ${payload?.delay_streak ?? ''}`.trim()
                    : '';
        }
        successModal?.classList.remove('hidden');
        successModal?.classList.add('flex');
        const cv = document.getElementById('ng-confetti-canvas');
        runConfetti(cv);
        maybePlaySuccessTone();
        if (window.gsap && successModal) {
            window.gsap.from(successModal.querySelector('.modal-glass'), {
                scale: 0.92,
                opacity: 0,
                duration: 0.4,
                ease: 'back.out(1.4)',
            });
        }
    }

    function closeModal(el) {
        el?.classList.add('hidden');
        el?.classList.remove('flex');
    }

    window.applyNextGenDashboard = function applyNextGenDashboard(data) {
        if (!data) return;

        window.__ngLatest = Object.assign(window.__ngLatest || {}, {
            daily_spend: data.daily_spend,
            monthly_spend: data.monthly_spend,
            personal_goal: data.personal_goal,
        });

        const xp = data.xp_level;
        if (xp) {
            const lv = document.getElementById('ng-xp-level');
            const tit = document.getElementById('ng-xp-title');
            const bar = document.getElementById('ng-xp-bar');
            const tot = document.getElementById('ng-xp-total');
            if (lv) lv.textContent = String(xp.level ?? 1);
            if (tit) tit.textContent = xp.title || '';
            if (bar) {
                const p = Math.min(100, Number(xp.progress_pct) || 0);
                if (window.gsap) window.gsap.to(bar, { width: `${p}%`, duration: 0.6, ease: 'power2.out' });
                else bar.style.width = `${p}%`;
            }
            if (tot) tot.textContent = String(xp.total_xp ?? 0);
        }

        const da = data.delay_analytics;
        if (da) {
            if (rateEl) rateEl.textContent = String(da.success_rate_pct ?? 0);
            if (attemptsEl) attemptsEl.textContent = String(da.attempts ?? 0);
            if (avgEl) avgEl.textContent = String(da.avg_planned_minutes ?? '—');
            if (aiLine) aiLine.textContent = da.delay_feedback_line || '';
        }

        const hd = data.habit_dna;
        if (hd) {
            const ht = document.getElementById('ng-habit-type');
            const sg = document.getElementById('ng-habit-suggestion');
            if (ht) ht.textContent = hd.habit_label || '—';
            if (sg) sg.textContent = hd.suggestion || '';
        }

        const fp = data.future_projection;
        if (fp) {
            const fl = document.getElementById('ng-future-line');
            if (fl) fl.textContent = fp.line || '';
        }

        const wr = data.weekly_review;
        if (wr) {
            const wl = document.getElementById('ng-weekly-line');
            if (wl) wl.textContent = wr.summary_line || '';
        }

        if (data.personal_goal !== undefined) {
            const ta = document.getElementById('ng-personal-goal-input');
            if (ta && document.activeElement !== ta) ta.value = data.personal_goal || '';
        }

        if (data.delay_streak_count !== undefined && streakEl) {
            streakEl.textContent = String(data.delay_streak_count);
        }

        if (data.delay_locked_until) {
            tickDelay(data);
        } else {
            stopDelayUi();
        }

        if (data.delay_completed) {
            openSuccess(data);
        }
        if (data.delay_broke) {
            failModal?.classList.remove('hidden');
            failModal?.classList.add('flex');
        }
    };

    function startMinutes(mins) {
        const m = Math.max(1, Math.min(480, parseInt(mins, 10) || 0));
        if (!m) {
            showToast(window.__ngStrEnterMinutes || 'Enter minutes');
            return;
        }
        postJson(root.dataset.delayStart || '', { minutes: m })
            .then((payload) => {
                if (typeof window.applyDashboard === 'function') window.applyDashboard(payload);
            })
            .catch((e) => showToast(e.data?.message || e.message || 'Error'));
    }

    root.querySelectorAll('.js-ng-delay-start').forEach((btn) => {
        btn.addEventListener('click', () => startMinutes(btn.getAttribute('data-minutes')));
    });
    root.querySelector('.js-ng-delay-lock-hour')?.addEventListener('click', () => startMinutes(60));
    root.querySelector('.js-ng-delay-custom')?.addEventListener('click', () => {
        const v = document.getElementById('ng-custom-mins')?.value;
        startMinutes(v);
    });

    document.getElementById('ng-save-goal')?.addEventListener('click', () => {
        const body = document.getElementById('ng-personal-goal-input')?.value?.trim() || '';
        if (!body) {
            showToast(window.__ngStrGoalEmpty || 'Write something first');
            return;
        }
        postJson(root.dataset.personalGoal || '', { body })
            .then((payload) => {
                if (typeof window.applyDashboard === 'function') window.applyDashboard(payload);
            })
            .catch(() => showToast('Error'));
    });

    document.getElementById('ng-btn-why')?.addEventListener('click', () => {
        const boot = Object.assign(parseBootstrap(), window.__ngLatest || {});
        const money = document.getElementById('ng-why-money');
        const goal = document.getElementById('ng-why-goal');
        if (money) {
            money.textContent = `${window.__ngStrToday || 'Today'} ₹${Number(boot.daily_spend || 0).toFixed(2)} · ${window.__ngStrMonth || 'Month'} ₹${Number(boot.monthly_spend || 0).toFixed(2)}`;
        }
        if (goal) goal.textContent = boot.personal_goal || window.__ngStrNoGoalYet || '—';
        whyModal?.classList.remove('hidden');
        whyModal?.classList.add('flex');
    });
    document.getElementById('ng-why-close')?.addEventListener('click', () => closeModal(whyModal));

    function openMindModal() {
        mindModal?.classList.remove('hidden');
        mindModal?.classList.add('flex');
        const selOpen = document.getElementById('ng-mind-track-pick');
        const savedOpen = localStorage.getItem(MIND_RESET_SOUND_LS);
        if (selOpen && savedOpen && [...selOpen.options].some((o) => o.value === savedOpen)) {
            selOpen.value = savedOpen;
        }
        if (window.gsap && breathOrb) {
            mindTween?.kill();
            mindTween = window.gsap.to(breathOrb, {
                scale: 1.25,
                duration: 4,
                yoyo: true,
                repeat: -1,
                ease: 'sine.inOut',
            });
        }
        startMindResetAmbient();
    }

    const mindTrackPick = document.getElementById('ng-mind-track-pick');
    if (mindTrackPick) {
        const saved = localStorage.getItem(MIND_RESET_SOUND_LS);
        if (saved && [...mindTrackPick.options].some((o) => o.value === saved)) {
            mindTrackPick.value = saved;
        }
        mindTrackPick.addEventListener('change', () => {
            localStorage.setItem(MIND_RESET_SOUND_LS, mindTrackPick.value);
            const modalOpen = mindModal && !mindModal.classList.contains('hidden');
            if (modalOpen) {
                startMindResetAmbient(mindTrackPick.value);
            }
        });
    }

    document.getElementById('ng-btn-mind')?.addEventListener('click', openMindModal);
    document.querySelectorAll('.js-nav-mind-reset').forEach((btn) => {
        btn.addEventListener('click', openMindModal);
    });
    document.getElementById('ng-mind-close')?.addEventListener('click', () => {
        stopMindResetAmbient();
        mindTween?.kill();
        mindTween = null;
        if (breathOrb) breathOrb.style.transform = '';
        closeModal(mindModal);
    });

    document.getElementById('ng-interrupt-continue')?.addEventListener('click', () => closeModal(interruptModal));
    document.getElementById('ng-interrupt-break')?.addEventListener('click', () => {
        closeModal(interruptModal);
        postJson(root.dataset.delayBreak || '', {})
            .then((payload) => {
                if (typeof window.applyDashboard === 'function') window.applyDashboard(payload);
            })
            .catch(() => {});
    });

    document.getElementById('ng-success-close')?.addEventListener('click', () => closeModal(successModal));
    document.getElementById('ng-fail-close')?.addEventListener('click', () => closeModal(failModal));

    const initial = parseBootstrap();
    window.applyNextGenDashboard(initial);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNextGenHabit);
} else {
    initNextGenHabit();
}
