import '../css/habit-control.css';

function rootEl() {
    return document.getElementById('habit-control-root');
}

function getCsrfHeaders() {
    const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
    return {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-CSRF-TOKEN': csrf,
        'X-Requested-With': 'XMLHttpRequest',
    };
}

/** Laravel JSON errors: { message, errors: { field: [msg] } } */
function formatApiError(err) {
    if (err == null) return 'Request failed';
    if (typeof err === 'string') return err;
    if (typeof err !== 'object') return 'Request failed';
    if (err.message) return String(err.message);
    if (err.errors && typeof err.errors === 'object') {
        const first = Object.values(err.errors)
            .flat()
            .find((m) => m);
        if (first) return String(first);
    }
    return 'Request failed';
}

function applyHabit(h) {
    if (!h) return;
    const scoreEl = document.getElementById('habit-score-label');
    const fill = document.getElementById('habit-score-fill');
    if (scoreEl) scoreEl.textContent = `${h.control_score}/${h.control_score_max || 100}`;
    if (fill) {
        const pct = Math.min(100, h.control_score || 0);
        fill.style.width = `${pct}%`;
        fill.className = 'premium-progress-fill ' + (h.control_score_bar_class || 'safe');
    }

    const risk = h.health_risk || {};
    const arc = document.getElementById('habit-gauge-arc');
    const riskLabel = document.getElementById('habit-risk-label');
    if (arc) {
        const pct = Math.min(100, risk.pct || 0);
        const len = 151;
        arc.setAttribute('stroke-dashoffset', String(len - (pct / 100) * len));
        arc.setAttribute('class', 'habit-gauge-arc habit-gauge-arc--' + (risk.level || 'low'));
    }
    if (riskLabel && risk.label) riskLabel.textContent = risk.label;

    const micro = document.getElementById('habit-micro-text');
    if (micro && h.micro_goal && h.micro_goal.text) micro.textContent = h.micro_goal.text;

    const freezeBtn = document.getElementById('habit-btn-freeze');
    if (freezeBtn) {
        freezeBtn.disabled = !h.streak_freeze_eligible;
    }
    const freezeBal = document.getElementById('habit-freeze-balance');
    if (freezeBal) {
        freezeBal.textContent = '(' + (h.streak_freezes_balance ?? 0) + ')';
    }

    const goalsList = document.getElementById('habit-goals-list');
    if (goalsList && Array.isArray(h.goals_active)) {
        goalsList.innerHTML = h.goals_active
            .map(
                (g) =>
                    `<li><span>${escapeHtml(g.goal)}</span>` +
                    `<button type="button" class="habit-goal-done" data-goal-id="${g.id}">Done</button></li>`
            )
            .join('');
    }

    const spark = document.getElementById('habit-score-spark');
    if (spark && Array.isArray(h.score_history)) {
        spark.innerHTML = h.score_history
            .map((pt) => {
                const sh = Math.min(100, parseInt(pt.score, 10) || 0);
                return `<div class="habit-spark-col" title="${escapeHtml(pt.date)} — ${sh}"><span class="habit-spark-bar" style="height:${Math.max(4, sh)}%"></span></div>`;
            })
            .join('');
    }

    const chWrap = document.getElementById('habit-challenges-list');
    if (chWrap && Array.isArray(h.challenges)) {
        chWrap.innerHTML = h.challenges
            .map((ch) => {
                const startBtn =
                    !ch.started ?
                        `<button type="button" class="habit-challenge-start sx-link-btn mt-2" data-challenge-key="${escapeHtml(ch.key)}">Start</button>`
                    :   '';
                return (
                    `<div class="habit-challenge-row" data-challenge-key="${escapeHtml(ch.key)}">` +
                    `<div class="habit-challenge-row__top"><span>${escapeHtml(ch.label)}</span>` +
                    `<span class="sx-num">${ch.progress}/${ch.target}</span></div>` +
                    `<div class="premium-progress-track"><div class="premium-progress-fill safe habit-challenge-bar" style="width:${Math.min(100, ch.pct)}%"></div></div>` +
                    `<p class="dash-card__note">${escapeHtml(ch.description)}</p>${startBtn}</div>`
                );
            })
            .join('');
    }

    const tiers = document.getElementById('habit-reward-tiers');
    if (tiers && Array.isArray(h.reward_tiers)) {
        tiers.innerHTML = h.reward_tiers
            .map(
                (t) =>
                    `<li><span>${escapeHtml(t.icon)} ${escapeHtml(t.label)}</span>` +
                    `<span class="sx-num">${t.progress_pct}%</span></li>`
            )
            .join('');
    }

    if (window.lucide && typeof lucide.createIcons === 'function') {
        lucide.createIcons();
    }
}

function escapeHtml(s) {
    const d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
}

window.applyHabit = applyHabit;

function openModal(el) {
    if (!el) return;
    el.classList.remove('hidden');
    el.classList.add('flex');
    if (window.gsap) {
        const g = el.querySelector('.modal-glass');
        if (g) gsap.fromTo(g, { scale: 0.9, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.32, ease: 'back.out(1.4)' });
    }
}

function closeModal(el) {
    if (!el) return;
    el.classList.add('hidden');
    el.classList.remove('flex');
}

let cravingTimers = [];
let cravingGsapTween = null;

function clearCravingSession() {
    cravingTimers.forEach(clearInterval);
    cravingTimers = [];
    if (cravingGsapTween && cravingGsapTween.kill) cravingGsapTween.kill();
    cravingGsapTween = null;
}

function startCravingSession(modal, circle, totalSec = 60) {
    clearCravingSession();
    const msgs = [
        typeof window.__cravingMsg1 === 'string' ? window.__cravingMsg1 : 'This urge will pass. Stay strong 💪',
        typeof window.__cravingMsg2 === 'string' ? window.__cravingMsg2 : 'Delay it. You\'re in control.',
    ];
    let msgIdx = 0;
    const motivate = document.getElementById('craving-motivate');
    const phaseLabel = document.getElementById('craving-phase-label');
    const phaseHint = document.getElementById('craving-phase-hint');
    const sessionTimer = document.getElementById('craving-session-timer');

    const cycle = [
        { name: 'Inhale', sec: 4, hint: 'Breathe in slowly' },
        { name: 'Hold', sec: 4, hint: 'Hold gently' },
        { name: 'Exhale', sec: 6, hint: 'Let it go' },
    ];

    let sessionLeft = totalSec;
    let phaseIndex = 0;
    let phaseLeft = cycle[0].sec;

    function setMsg() {
        if (motivate) motivate.textContent = msgs[msgIdx % msgs.length];
        msgIdx++;
    }
    setMsg();

    function runPhaseAnimation(scaleTo, durationSec) {
        if (!window.gsap || !circle) return;
        cravingGsapTween = gsap.to(circle, {
            scale: scaleTo,
            duration: durationSec,
            ease: phaseIndex === 2 ? 'power2.in' : 'power2.out',
        });
    }

    function tickPhase() {
        const ph = cycle[phaseIndex];
        if (phaseLabel) phaseLabel.textContent = ph.name;
        if (phaseHint) phaseHint.textContent = ph.hint;
        const inhale = ph.name === 'Inhale';
        const exhale = ph.name === 'Exhale';
        if (inhale) runPhaseAnimation(1.25, ph.sec);
        else if (exhale) runPhaseAnimation(0.92, ph.sec);
        else runPhaseAnimation(1.25, ph.sec);
    }

    tickPhase();

    const iv = setInterval(() => {
        sessionLeft -= 1;
        if (sessionTimer) {
            const m = Math.floor(Math.max(0, sessionLeft) / 60);
            const s = Math.max(0, sessionLeft) % 60;
            sessionTimer.textContent = m + ':' + String(s).padStart(2, '0');
        }
        phaseLeft -= 1;
        if (phaseLeft <= 0) {
            phaseIndex = (phaseIndex + 1) % cycle.length;
            phaseLeft = cycle[phaseIndex].sec;
            tickPhase();
            setMsg();
        }
        if (sessionLeft <= 0) {
            clearInterval(iv);
            if (phaseLabel) phaseLabel.textContent = 'Done';
            if (phaseHint) phaseHint.textContent = 'Nice work — the wave passed.';
            if (window.gsap && circle) gsap.to(circle, { scale: 1, duration: 0.5 });
        }
    }, 1000);
    cravingTimers.push(iv);
}

async function postJson(url, body) {
    const r = await fetch(url, {
        method: 'POST',
        headers: getCsrfHeaders(),
        credentials: 'same-origin',
        body: JSON.stringify(body || {}),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw data;
    return data;
}

function bindHabitUi() {
    const r = rootEl();
    if (!r) return;

    const cravingModal = document.getElementById('craving-modal');
    const circle = document.getElementById('craving-breath-circle');
    document.getElementById('habit-btn-craving')?.addEventListener('click', () => {
        openModal(cravingModal);
        if (circle && window.gsap) gsap.set(circle, { scale: 1 });
        startCravingSession(cravingModal, circle, 60);
    });
    document.getElementById('habit-btn-breathe')?.addEventListener('click', () => {
        openModal(cravingModal);
        if (circle && window.gsap) gsap.set(circle, { scale: 1 });
        startCravingSession(cravingModal, circle, 60);
    });
    document.getElementById('craving-close')?.addEventListener('click', () => {
        clearCravingSession();
        closeModal(cravingModal);
    });

    document.getElementById('habit-btn-focus')?.addEventListener('click', async () => {
        const raw = window.prompt(
            typeof window.__focusPrompt === 'string' ? window.__focusPrompt : 'Focus lock minutes (5–180)',
            '25'
        );
        const mins = Math.min(180, Math.max(5, parseInt(raw, 10) || 25));
        try {
            const data = await postJson(r.dataset.focusUrl, { minutes: mins });
            if (typeof window.applyDashboard === 'function') window.applyDashboard(data);
        } catch (e) {
            window.alert((e && e.message) || 'Focus mode failed');
        }
    });

    document.getElementById('habit-btn-freeze')?.addEventListener('click', async () => {
        try {
            const data = await postJson(r.dataset.freezeUrl, {});
            if (typeof window.applyDashboard === 'function') window.applyDashboard(data);
            if (data.message) window.alert(data.message);
        } catch (e) {
            window.alert(formatApiError(e) || 'Freeze not available');
        }
    });

    const refModal = document.getElementById('reflection-modal');
    const refLine = document.getElementById('reflection-cigs-line');
    document.getElementById('habit-btn-reflection')?.addEventListener('click', () => {
        const n = parseInt(r.dataset.todayCount || '0', 10);
        if (refLine) refLine.textContent = window.__reflectionLine ? window.__reflectionLine.replace(':n', String(n)) : `You smoked ${n} today.`;
        openModal(refModal);
    });
    document.getElementById('reflection-cancel')?.addEventListener('click', () => closeModal(refModal));

    let selectedFeeling = null;
    document.querySelectorAll('.reflection-feel').forEach((btn) => {
        btn.addEventListener('click', () => {
            selectedFeeling = btn.getAttribute('data-feeling');
        });
    });

    document.getElementById('reflection-save')?.addEventListener('click', async () => {
        const note = document.getElementById('reflection-note')?.value || '';
        try {
            const data = await postJson(r.dataset.reflectionUrl, { feeling: selectedFeeling, note });
            closeModal(refModal);
            if (typeof window.applyDashboard === 'function') window.applyDashboard(data);
        } catch {
            window.alert('Save failed');
        }
    });

    document.getElementById('habit-btn-adopt-goal')?.addEventListener('click', async () => {
        const t = document.getElementById('habit-micro-text')?.textContent?.trim();
        if (!t) return;
        try {
            const data = await postJson(r.dataset.goalUrl, { goal: t });
            if (typeof window.applyDashboard === 'function') window.applyDashboard(data);
        } catch (e) {
            window.alert(formatApiError(e) || 'Could not add goal');
        }
    });

    document.getElementById('habit-challenges-list')?.addEventListener('click', async (e) => {
        const b = e.target.closest('.habit-challenge-start');
        if (!b) return;
        const key = b.getAttribute('data-challenge-key');
        try {
            const data = await postJson(r.dataset.challengeUrl, { challenge_key: key });
            if (typeof window.applyDashboard === 'function') window.applyDashboard(data);
        } catch (err) {
            window.alert((err && err.message) || 'Could not start');
        }
    });

    document.getElementById('habit-goals-list')?.addEventListener('click', async (e) => {
        const b = e.target.closest('.habit-goal-done');
        if (!b) return;
        const id = b.getAttribute('data-goal-id');
        try {
            const data = await postJson(`/api/habit/goal/${id}/complete`, {});
            if (typeof window.applyDashboard === 'function') window.applyDashboard(data);
        } catch (e) {
            window.alert(formatApiError(e) || 'Could not complete goal');
        }
    });

    const coachPanel = document.getElementById('habit-coach-panel');
    document.getElementById('habit-coach-toggle')?.addEventListener('click', () => {
        coachPanel?.classList.toggle('hidden');
    });

    document.getElementById('habit-coach-send')?.addEventListener('click', async () => {
        const input = document.getElementById('habit-coach-input');
        const msg = input?.value?.trim();
        if (!msg) return;
        const thread = document.getElementById('habit-coach-thread');
        if (thread) {
            thread.innerHTML += `<div class="habit-coach-msg"><strong>You:</strong> ${escapeHtml(msg)}</div>`;
        }
        input.value = '';
        try {
            const res = await postJson(r.dataset.coachUrl, { message: msg });
            if (thread && res.reply) {
                thread.innerHTML += `<div class="habit-coach-msg habit-coach-msg--coach"><strong>Coach:</strong> ${escapeHtml(res.reply)}</div>`;
            }
        } catch (e) {
            thread.innerHTML += `<div class="sx-error">${escapeHtml(formatApiError(e))}</div>`;
        }
    });
}

function onReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
}

onReady(bindHabitUi);
