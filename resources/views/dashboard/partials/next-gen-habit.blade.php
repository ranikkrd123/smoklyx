@php
    $ng = [
        'xp_level' => $d['xp_level'] ?? [],
        'delay_analytics' => $d['delay_analytics'] ?? [],
        'habit_dna' => $d['habit_dna'] ?? [],
        'future_projection' => $d['future_projection'] ?? [],
        'weekly_review' => $d['weekly_review'] ?? [],
        'personal_goal' => $d['personal_goal'] ?? null,
        'delay_locked_until' => $d['delay_locked_until'] ?? null,
        'delay_started_at' => $d['delay_started_at'] ?? null,
        'delay_planned_minutes' => $d['delay_planned_minutes'] ?? null,
        'delay_streak_count' => $d['delay_streak_count'] ?? 0,
        'nextgen_options' => $d['nextgen_options'] ?? [],
        'daily_spend' => $d['daily_spend'] ?? 0,
        'monthly_spend' => $d['monthly_spend'] ?? 0,
    ];
    $ngMindFiles = [
        'emand_edroff-cosmic-connection-471909.mp3',
        'metriko-cosmic-exploration-soundscape-364796.mp3',
        'metriko-cosmic-tranquility-364767.mp3',
    ];
    /** Always /music/*.mp3 → public/music/ (never public/build — Vite owns that folder). */
    $ngMindTracks = array_map(fn (string $file) => asset('music/'.$file), $ngMindFiles);
@endphp

<div
    id="next-gen-habit-root"
    class="nextgen-grid"
    data-delay-start="{{ url('/api/nextgen/delay/start') }}"
    data-delay-complete="{{ url('/api/nextgen/delay/complete') }}"
    data-delay-break="{{ url('/api/nextgen/delay/break') }}"
    data-personal-goal="{{ url('/api/nextgen/personal-goal') }}"
>
    <div class="nextgen-glass">
        <div class="dash-card__head">
            <h3 class="dash-card__title"><i data-lucide="timer" aria-hidden="true"></i>{{ __('Delay control') }}</h3>
            <span class="sx-pill sx-pill--clay">{{ __('Core') }}</span>
        </div>
        <p class="dash-card__sub">{{ __('Pick a delay, beat the craving — logging stays off until you finish or break the session.') }}</p>

        <div class="nextgen-delay-ring-wrap" id="ng-delay-ring-wrap">
            <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle class="nextgen-delay-ring-bg" cx="60" cy="60" r="52"/>
                <circle id="ng-delay-ring-prog" class="nextgen-delay-ring-prog" cx="60" cy="60" r="52"
                    stroke-dasharray="326.73" stroke-dashoffset="326.73"/>
            </svg>
            <div class="nextgen-delay-center">
                <p class="nextgen-delay-eyebrow">{{ __('Stay strong') }}</p>
                <p class="nextgen-delay-count sx-num" id="ng-delay-countdown">—</p>
                <p class="nextgen-delay-micro" id="ng-delay-micro"></p>
            </div>
        </div>

        <p class="nextgen-delay-status" id="ng-delay-status-line">{{ __('Start a delay to train your pause muscle.') }}</p>

        <div class="nextgen-btn-row">
            <button type="button" class="nextgen-chip js-ng-delay-start" data-minutes="5">5 {{ __('min') }}</button>
            <button type="button" class="nextgen-chip js-ng-delay-start" data-minutes="10">10 {{ __('min') }}</button>
            <button type="button" class="nextgen-chip js-ng-delay-start" data-minutes="15">15 {{ __('min') }}</button>
            <button type="button" class="nextgen-chip js-ng-delay-lock-hour">{{ __('Lock 1h') }}</button>
        </div>
        <div class="nextgen-custom">
            <label for="ng-custom-mins" class="sx-visually-hidden">{{ __('Custom min') }}</label>
            <input type="number" min="1" max="480" inputmode="numeric" id="ng-custom-mins" placeholder="{{ __('Custom min') }}" class="sx-input sx-input--sm sx-num">
            <button type="button" class="nextgen-chip js-ng-delay-custom">{{ __('Start custom') }}</button>
        </div>
        <p class="nextgen-delay-meta">
            {{ __('Delay streak') }}: <strong class="sx-num" id="ng-delay-streak">{{ (int) ($d['delay_streak_count'] ?? 0) }}</strong>
            · {{ __('Success rate') }}: <strong class="sx-num" id="ng-delay-rate">{{ (int) ($d['delay_analytics']['success_rate_pct'] ?? 0) }}%</strong>
            (<span id="ng-delay-attempts">{{ (int) ($d['delay_analytics']['attempts'] ?? 0) }}</span> {{ __('attempts') }}, {{ __('avg') }} <span id="ng-delay-avg">{{ $d['delay_analytics']['avg_planned_minutes'] ?? '—' }}</span> {{ __('min') }})
        </p>
        <p class="nextgen-delay-ai" id="ng-delay-ai-line">{{ $d['delay_analytics']['delay_feedback_line'] ?? '' }}</p>
    </div>

    <div class="nextgen-side">
        <div class="nextgen-glass">
            <div class="dash-card__head">
                <h3 class="dash-card__title"><i data-lucide="sparkles" aria-hidden="true"></i>{{ __('XP & level') }}</h3>
                <span class="nextgen-xp-title" id="ng-xp-title">{{ $d['xp_level']['title'] ?? __('Beginner') }}</span>
            </div>
            <div class="nextgen-xp-head">
                <span>{{ __('Level') }} <strong class="sx-num" id="ng-xp-level">{{ (int) ($d['xp_level']['level'] ?? 1) }}</strong></span>
                <span>{{ __('Total XP') }}: <span id="ng-xp-total" class="sx-num">{{ (int) ($d['xp_level']['total_xp'] ?? 0) }}</span></span>
            </div>
            <div class="nextgen-xp-track">
                <div class="nextgen-xp-fill" id="ng-xp-bar" style="width: {{ (float) ($d['xp_level']['progress_pct'] ?? 0) }}%"></div>
            </div>
        </div>

        <div class="nextgen-glass">
            <div class="dash-card__head">
                <h3 class="dash-card__title"><i data-lucide="dna" aria-hidden="true"></i>{{ __('Habit DNA') }}</h3>
            </div>
            <p class="dash-card__lead"><span id="ng-habit-label">{{ __('Your habit type:') }}</span> <span class="nextgen-xp-title" id="ng-habit-type">{{ $d['habit_dna']['habit_label'] ?? '—' }}</span></p>
            <p class="dash-card__note" id="ng-habit-suggestion">{{ $d['habit_dna']['suggestion'] ?? '' }}</p>
        </div>

        <div class="nextgen-glass">
            <div class="dash-card__head">
                <h3 class="dash-card__title"><i data-lucide="trending-up" aria-hidden="true"></i>{{ __('Future projection') }}</h3>
            </div>
            <p class="dash-card__note" id="ng-future-line">{{ $d['future_projection']['line'] ?? '' }}</p>
        </div>

        <div class="nextgen-glass">
            <div class="dash-card__head">
                <h3 class="dash-card__title"><i data-lucide="calendar-range" aria-hidden="true"></i>{{ __('Weekly review') }}</h3>
            </div>
            <p class="dash-card__note" id="ng-weekly-line">{{ $d['weekly_review']['summary_line'] ?? '' }}</p>
        </div>
    </div>

    <div class="nextgen-glass nextgen-grid__full">
        <div class="dash-card__head">
            <h3 class="dash-card__title"><i data-lucide="heart-handshake" aria-hidden="true"></i>{{ __('Why I want to quit') }}</h3>
        </div>
        <p class="dash-card__sub"><label for="ng-personal-goal-input">{{ __('Daily reminder — your words, not ours.') }}</label></p>
        <textarea id="ng-personal-goal-input" rows="2" maxlength="2000" class="sx-input mt-3"
            placeholder="{{ __('e.g. For my kids, for my lungs, to save for a trip…') }}">{{ $d['personal_goal'] ?? '' }}</textarea>
        <button type="button" id="ng-save-goal" class="sx-link-btn mt-3">{{ __('Save reminder') }}</button>
        <div class="nextgen-reasons">
            <button type="button" id="ng-btn-why" class="nextgen-chip nextgen-chip--wide"><i data-lucide="help-circle" class="w-4 h-4" aria-hidden="true"></i>{{ __('Why not smoke?') }}</button>
            <button type="button" id="ng-btn-mind" class="nextgen-chip nextgen-chip--wide"><i data-lucide="brain" class="w-4 h-4" aria-hidden="true"></i>{{ __('Mind reset') }}</button>
        </div>
    </div>
</div>

<div id="ng-delay-interrupt-modal" class="fixed inset-0 z-[70] hidden items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
    <div class="modal-glass max-w-md w-full p-6 text-center">
        <p class="text-lg font-semibold text-on-glass">🚫 {{ __('You\'re in delay mode. Break it?') }}</p>
        <div class="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <button type="button" id="ng-interrupt-continue" class="btn-gradient flex-1">{{ __('Continue delay') }}</button>
            <button type="button" id="ng-interrupt-break" class="flex-1 rounded-xl border border-ink-200 bg-ink-50 py-2.5 text-on-glass text-sm font-medium hover:bg-ink-100">{{ __('Break (mark as fail)') }}</button>
        </div>
    </div>
</div>

<div id="ng-delay-success-modal" class="fixed inset-0 z-[70] hidden items-center justify-center p-4 bg-black/45" role="dialog" aria-modal="true">
    <div class="modal-glass max-w-md w-full p-8 text-center relative overflow-hidden">
        <canvas id="ng-confetti-canvas" class="nextgen-confetti-canvas" width="400" height="300" aria-hidden="true"></canvas>
        <p class="text-xl font-bold text-on-glass relative z-[1]">🔥 {{ __('You beat the craving!') }}</p>
        <p class="text-sm text-on-glass-muted mt-3 relative z-[1]" id="ng-success-xp"></p>
        <button type="button" id="ng-success-close" class="btn-gradient mt-6 relative z-[1]">{{ __('Nice') }}</button>
    </div>
</div>

<div id="ng-delay-fail-modal" class="fixed inset-0 z-[70] hidden items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
    <div class="modal-glass max-w-md w-full p-6 text-center">
        <p class="text-lg font-semibold text-on-glass">⚠️ {{ __('No worries. Try again — progress is not perfect.') }}</p>
        <button type="button" id="ng-fail-close" class="btn-gradient mt-6">{{ __('OK') }}</button>
    </div>
</div>

<div id="ng-why-modal" class="fixed inset-0 z-[70] hidden items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
    <div class="modal-glass max-w-lg w-full p-6 text-left">
        <h3 class="text-lg font-bold text-on-glass mb-4">{{ __('Why not smoke?') }}</h3>
        <ul class="space-y-3 text-sm text-on-glass">
            <li><strong>{{ __('Health') }}:</strong> {{ __('Each one costs ~11 minutes of life — your body starts recovering within minutes of waiting.') }}</li>
            <li><strong>{{ __('Money') }}:</strong> <span id="ng-why-money"></span></li>
            <li><strong>{{ __('Your goal') }}:</strong> <span id="ng-why-goal" class="text-on-glass-muted"></span></li>
        </ul>
        <button type="button" id="ng-why-close" class="btn-gradient mt-6 w-full">{{ __('Close') }}</button>
    </div>
</div>

<div id="ng-mind-modal" class="fixed inset-0 z-[80] hidden items-center justify-center p-6 nextgen-mind-reset" role="dialog" aria-modal="true">
    <div class="text-center px-6 max-w-md w-full flex flex-col items-center">
        <p class="text-on-glass-muted text-sm mb-6">{{ __('Breathe with the circle') }}</p>
        <div class="w-full max-w-xs text-left">
            <label for="ng-mind-track-pick" class="text-xs text-on-glass-muted block mb-1.5">{{ __('Ambience sound') }}</label>
            <select
                id="ng-mind-track-pick"
                class="sx-select sx-select--sm w-full"
            >
                <option value="random">{{ __('Random (each time)') }}</option>
                <option value="0">{{ __('Cosmic connection') }}</option>
                <option value="1">{{ __('Cosmic exploration') }}</option>
                <option value="2">{{ __('Cosmic tranquility') }}</option>
            </select>
        </div>
        <div class="nextgen-breath" id="ng-breath-orb"></div>
        <button type="button" id="ng-mind-close" class="rounded-full border border-ink-200 bg-ink-50 px-6 py-2 text-sm text-on-glass hover:bg-ink-100">{{ __('Exit') }}</button>
    </div>
</div>

<script type="application/json" id="ng-mind-tracks">@json($ngMindTracks)</script>

<script type="application/json" id="next-gen-bootstrap">@json($ng)</script>
