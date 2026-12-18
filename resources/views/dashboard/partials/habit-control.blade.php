@php
    $habit = $habit ?? [];
    $hRisk = $habit['health_risk'] ?? ['level' => 'low', 'label' => __('Low'), 'pct' => 0];
    $hScore = (int) ($habit['control_score'] ?? 0);
    $hBar = $habit['control_score_bar_class'] ?? 'safe';
    $micro = $habit['micro_goal'] ?? null;
@endphp
<div
    id="habit-control-root"
    class="habit-control-root"
    data-reflection-url="{{ route('api.habit.reflection', [], false) }}"
    data-freeze-url="{{ route('api.habit.streak-freeze', [], false) }}"
    data-focus-url="{{ route('api.habit.focus', [], false) }}"
    data-challenge-url="{{ route('api.habit.challenge', [], false) }}"
    data-goal-url="{{ route('api.habit.goal', [], false) }}"
    data-coach-url="{{ route('api.habit.coach', [], false) }}"
    data-today-count="{{ (int) ($d['today'] ?? 0) }}"
    data-reflection-done="{{ !empty($habit['reflection_submitted_today']) ? '1' : '0' }}"
>
    <div class="habit-grid">
        <div class="premium-glass-card habit-glass-card dash-card js-reveal">
            <div class="dash-card__head">
                <h3 class="dash-card__title"><i data-lucide="gauge" aria-hidden="true"></i>{{ __('Control score') }}</h3>
                <span class="habit-score-value sx-num" id="habit-score-label">{{ $hScore }}/100</span>
            </div>
            <div class="premium-progress-track habit-score-track">
                <div id="habit-score-fill" class="premium-progress-fill {{ $hBar }}" style="width: {{ min(100, $hScore) }}%"></div>
            </div>
            <p class="dash-card__note" id="habit-score-hint">{{ __('Based on limit, gaps, and yesterday’s score.') }}</p>
        </div>

        <div class="premium-glass-card habit-glass-card dash-card js-reveal">
            <div class="dash-card__head">
                <h3 class="dash-card__title"><i data-lucide="activity" aria-hidden="true"></i>{{ __('Health risk meter') }}</h3>
            </div>
            <div class="habit-gauge-wrap" aria-hidden="true">
                <svg class="habit-gauge-svg" viewBox="0 0 120 72">
                    <path class="habit-gauge-bg" d="M 12 60 A 48 48 0 0 1 108 60" fill="none" stroke-width="8" stroke-linecap="round"/>
                    <path id="habit-gauge-arc" class="habit-gauge-arc habit-gauge-arc--{{ $hRisk['level'] }}" d="M 12 60 A 48 48 0 0 1 108 60" fill="none" stroke-width="8" stroke-linecap="round" stroke-dasharray="151" stroke-dashoffset="{{ 151 - min(151, ($hRisk['pct'] ?? 0) / 100 * 151) }}"/>
                </svg>
                <div class="habit-gauge-label" id="habit-risk-label">{{ $hRisk['label'] }}</div>
            </div>
            <p class="dash-card__note text-center">{{ __('From today vs limit and weekly trend') }}</p>
        </div>

        <div class="premium-glass-card habit-glass-card dash-card js-reveal">
            <div class="dash-card__head">
                <h3 class="dash-card__title"><i data-lucide="target" aria-hidden="true"></i>{{ __('Micro goal') }}</h3>
            </div>
            <p class="dash-card__lead" id="habit-micro-text">{{ $micro['text'] ?? '' }}</p>
            <button type="button" id="habit-btn-adopt-goal" class="sx-link-btn mt-3">{{ __('Add to my goals') }}</button>
            <ul class="habit-goals" id="habit-goals-list">
                @foreach($habit['goals_active'] ?? [] as $g)
                    <li><span>{{ $g['goal'] }}</span><button type="button" class="habit-goal-done" data-goal-id="{{ $g['id'] }}">{{ __('Done') }}</button></li>
                @endforeach
            </ul>
        </div>
    </div>

    <div class="premium-glass-card habit-glass-card dash-card js-reveal">
        <div class="dash-card__head">
            <h3 class="dash-card__title"><i data-lucide="life-buoy" aria-hidden="true"></i>{{ __('Tools for right now') }}</h3>
        </div>
        <div class="habit-actions mt-4">
            <button type="button" id="habit-btn-craving" class="habit-action-btn habit-action-btn--primary">
                <i data-lucide="heart-pulse" aria-hidden="true"></i> {{ __('I’m craving') }}
            </button>
            <button type="button" id="habit-btn-breathe" class="habit-action-btn">
                <i data-lucide="wind" aria-hidden="true"></i> {{ __('Breathing') }}
            </button>
            <button type="button" id="habit-btn-focus" class="habit-action-btn">
                <i data-lucide="moon" aria-hidden="true"></i> {{ __('Focus mode') }}
            </button>
            <button type="button" id="habit-btn-freeze" class="habit-action-btn" @if(empty($habit['streak_freeze_eligible'])) disabled @endif>
                <i data-lucide="snowflake" aria-hidden="true"></i> {{ __('Use freeze') }}
                <span id="habit-freeze-balance" class="sx-num">({{ (int) ($habit['streak_freezes_balance'] ?? 0) }})</span>
            </button>
            <button type="button" id="habit-btn-reflection" class="habit-action-btn">
                <i data-lucide="pen-line" aria-hidden="true"></i> {{ __('Daily reflection') }}
            </button>
        </div>

        <div class="dash-card__foot">
            <button type="button" id="habit-coach-toggle" class="habit-coach-toggle">
                <i data-lucide="message-circle" aria-hidden="true"></i> {{ __('AI coach chat') }}
            </button>
            <div id="habit-coach-panel" class="hidden mt-3 space-y-2">
                <div id="habit-coach-thread" class="habit-coach-thread space-y-2" aria-live="polite"></div>
                <div class="habit-coach-row">
                    <label for="habit-coach-input" class="sx-visually-hidden">{{ __('Message to the coach') }}</label>
                    <input type="text" id="habit-coach-input" class="sx-input sx-input--sm" placeholder="{{ __('Type how you feel…') }}">
                    <button type="button" id="habit-coach-send" class="sx-btn sx-btn--primary sx-btn--sm">{{ __('Send') }}</button>
                </div>
            </div>
        </div>
    </div>

    <div class="habit-grid habit-grid--two">
        <div class="premium-glass-card habit-glass-card dash-card js-reveal">
            <div class="dash-card__head">
                <h3 class="dash-card__title"><i data-lucide="flag" aria-hidden="true"></i>{{ __('Challenges') }}</h3>
            </div>
            <div class="mt-4" id="habit-challenges-list">
                @foreach($habit['challenges'] ?? [] as $ch)
                    <div class="habit-challenge-row" data-challenge-key="{{ $ch['key'] }}">
                        <div class="habit-challenge-row__top">
                            <span>{{ $ch['label'] }}</span>
                            <span class="sx-num">{{ $ch['progress'] }}/{{ $ch['target'] }}</span>
                        </div>
                        <div class="premium-progress-track">
                            <div class="premium-progress-fill safe habit-challenge-bar" style="width: {{ min(100, $ch['pct']) }}%"></div>
                        </div>
                        <p class="dash-card__note">{{ $ch['description'] }}</p>
                        @if(empty($ch['started']))
                            <button type="button" class="habit-challenge-start sx-link-btn mt-2" data-challenge-key="{{ $ch['key'] }}">{{ __('Start') }}</button>
                        @endif
                    </div>
                @endforeach
            </div>
        </div>

        <div class="premium-glass-card habit-glass-card dash-card js-reveal">
            <div class="dash-card__head">
                <h3 class="dash-card__title"><i data-lucide="gift" aria-hidden="true"></i>{{ __('Reward tiers (today’s spend)') }}</h3>
            </div>
            <ul class="habit-tiers" id="habit-reward-tiers">
                @foreach($habit['reward_tiers'] ?? [] as $tier)
                    <li><span>{{ $tier['icon'] }} {{ $tier['label'] }}</span><span class="sx-num">{{ $tier['progress_pct'] }}%</span></li>
                @endforeach
            </ul>
            <div class="dash-card__foot">
                <p class="dash-mini-label">{{ __('Score history (7d)') }}</p>
                <div class="habit-mini-chart" id="habit-score-spark">
                    @foreach($habit['score_history'] ?? [] as $pt)
                        @php $sh = min(100, (int) ($pt['score'] ?? 0)); @endphp
                        <div class="habit-spark-col" title="{{ $pt['date'] }} — {{ $pt['score'] }}">
                            <span class="habit-spark-bar" style="height: {{ max(4, $sh) }}%"></span>
                        </div>
                    @endforeach
                </div>
            </div>
        </div>
    </div>
</div>

{{-- Craving + breathing modal (60s session, 4-4-6 cycle) --}}
<div id="craving-modal" class="fixed inset-0 z-[75] hidden items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
    <div class="modal-glass max-w-md w-full p-6 text-center">
        <p class="text-on-glass font-semibold text-lg mb-1" id="craving-phase-label">{{ __('Get ready') }}</p>
        <p class="text-on-glass-muted text-sm mb-4 min-h-[2.5rem]" id="craving-motivate">{{ __('This urge will pass. Stay strong 💪') }}</p>
        <div class="flex justify-center mb-4">
            <div id="craving-breath-circle" class="craving-breath-circle"></div>
        </div>
        <p class="text-3xl font-mono text-on-glass mb-2" id="craving-session-timer">1:00</p>
        <p class="text-xs text-on-glass-muted mb-4" id="craving-phase-hint"></p>
        <button type="button" id="craving-close" class="btn-gradient">{{ __('Close') }}</button>
    </div>
</div>

{{-- Daily reflection --}}
<div id="reflection-modal" class="fixed inset-0 z-[75] hidden items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
    <div class="modal-glass max-w-md w-full p-6">
        <p class="text-on-glass font-semibold mb-1">{{ __('Daily reflection') }}</p>
        <p class="text-sm text-on-glass-muted mb-4" id="reflection-cigs-line"></p>
        <p class="text-xs font-medium text-on-glass-muted mb-2">{{ __('How do you feel?') }}</p>
        <div class="grid grid-cols-2 gap-2 mb-4">
            <button type="button" class="trigger-pick text-sm text-on-glass reflection-feel" data-feeling="good">{{ __('Good') }}</button>
            <button type="button" class="trigger-pick text-sm text-on-glass reflection-feel" data-feeling="okay">{{ __('Okay') }}</button>
            <button type="button" class="trigger-pick text-sm text-on-glass reflection-feel" data-feeling="low">{{ __('Low') }}</button>
            <button type="button" class="trigger-pick text-sm text-on-glass reflection-feel" data-feeling="stressed">{{ __('Stressed') }}</button>
        </div>
        <label class="text-xs text-on-glass-muted block mb-1" for="reflection-note">{{ __('Note (optional)') }}</label>
        <textarea id="reflection-note" rows="3" class="sx-input sx-input--sm w-full"></textarea>
        <div class="flex gap-2 mt-4">
            <button type="button" id="reflection-save" class="btn-gradient flex-1">{{ __('Save') }}</button>
            <button type="button" id="reflection-cancel" class="text-sm text-on-glass-muted px-3">{{ __('Cancel') }}</button>
        </div>
    </div>
</div>
