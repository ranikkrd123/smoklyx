@extends('layouts.glass')

@section('title', __('Dashboard') . ' — ' . config('app.name'))

@push('head')
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js" crossorigin="anonymous"></script>
@vite(['resources/js/next-gen-habit.js'])
<script>
window.__ngStrIdle = @json(__('Start a delay to train your pause muscle.'));
window.__ngStrStayStrong = @json(__('Stay strong'));
window.__ngStrStreak = @json(__('Streak'));
window.__ngStrEnterMinutes = @json(__('Enter a valid number of minutes.'));
window.__ngStrGoalEmpty = @json(__('Write your reason first.'));
window.__ngStrToday = @json(__('Today'));
window.__ngStrMonth = @json(__('This month'));
window.__ngStrNoGoalYet = @json(__('Set your personal reminder below.'));
</script>
@endpush

@section('content')
@php
    $d = $dashboard;
    $tr = $triggers;
    $calPad = (int) now()->copy()->startOfMonth()->dayOfWeek;
    $r = $d['reduction'] ?? [];
    $redPct = 0;
    if (! empty($r['active']) && ($r['today_target'] ?? 0) > 0) {
        $redPct = min(100, (int) round((($r['today_actual'] ?? 0) / $r['today_target']) * 100));
    }
    $gt = $d['gap_tracker'] ?? [];
    $tgMins = $gt['target_gap_minutes'] ?? null;
    $tgH = $tgMins !== null ? intdiv((int) $tgMins, 60) : '';
    $tgMinRem = $tgMins !== null ? ((int) $tgMins % 60) : '';
    $targetGapLabel = '—';
    if ($tgMins !== null && (int) $tgMins > 0) {
        $targetGapLabel = app(\App\Services\GapTrackerService::class)->formatDurationLabel((int) $tgMins * 60);
    }
    $gapCircProgPct = min(100, (float) ($gt['control_progress_pct'] ?? 0));
    $gapCircLen = 2 * M_PI * 40;
    $gapCircDashOffset = $gapCircLen * (1 - $gapCircProgPct / 100);
    $gapLiveTimer0 = '—';
    if (! empty($gt['last_smoked_at'])) {
        $es0 = max(0, (int) ($gt['elapsed_since_last_seconds'] ?? 0));
        $gapLiveTimer0 = sprintf('%02d:%02d:%02d', intdiv($es0, 3600), intdiv($es0 % 3600, 60), $es0 % 60);
    }
@endphp
@php
    $smokeLocked = ! empty($d['panic_locked_until']) || ! empty($d['focus_locked_until']) || ! empty($d['delay_locked_until']);
    $dashHour = (int) now()->format('G');
    $dashGreeting = $dashHour < 12 ? __('Good morning') : ($dashHour < 17 ? __('Good afternoon') : __('Good evening'));
    $dashFirstName = trim(explode(' ', trim((string) auth()->user()->name))[0] ?? '');
@endphp
<div id="dashboard-premium-root" class="dash page-enter">
    <div id="tour-completion-anchor" class="pointer-events-none absolute left-1/2 top-0 z-0 h-px w-px -translate-x-1/2 opacity-0" aria-hidden="true"></div>

    {{-- 1. Today: the number, the limit and the two things you can do about it --}}
    <section id="dash-today" class="dash-today js-reveal" aria-labelledby="dash-today-title">
        <div class="dash-today__main">
            <p class="sx-eyebrow">{{ now()->translatedFormat('l, j F') }}</p>
            <h1 id="dash-today-title" class="dash-today__title">{{ $dashGreeting }}@if($dashFirstName !== ''), {{ $dashFirstName }}@endif.</h1>
            <p class="dash-today__motivation" id="motivation-text">{{ $d['motivation'] }}</p>

            <div id="tour-progress-section" class="dash-today__meter">
                <div class="dash-today__count">
                    <p class="dash-count">
                        <span class="dash-count__num sx-num" id="val-today" data-value="{{ $d['today'] }}">{{ $d['today'] }}</span>
                        <span class="dash-count__label">{{ __('cigarettes today') }}</span>
                    </p>
                    <p class="dash-count__pct"><span class="sx-num" id="val-progress-text">{{ $d['progress'] }}</span>% {{ __('of your limit') }}</p>
                </div>
                <div class="premium-progress-track dash-today__bar" role="presentation">
                    <div id="progress-fill" class="premium-progress-fill {{ $d['bar_class'] }}" style="width: {{ min(100, $d['progress']) }}%"></div>
                </div>
                <p class="dash-today__hint" id="el-reminder-hint">{{ $d['reminder_hint'] }}</p>
            </div>

            <div class="dash-today__actions">
                <button type="button" id="btn-smoke"
                    class="sx-btn sx-btn--primary sx-btn--lg premium-btn-smoke btn-smoke js-btn-smoke @if($smokeLocked) opacity-50 cursor-not-allowed @endif"
                    aria-disabled="{{ $smokeLocked ? 'true' : 'false' }}"
                    data-smoke-locked="{{ $smokeLocked ? '1' : '0' }}">
                    <i data-lucide="plus" class="w-5 h-5" aria-hidden="true"></i>
                    <span>{{ __('I Smoked') }}</span>
                </button>
                <button type="button" id="btn-panic" class="sx-btn sx-btn--ghost sx-btn--lg premium-btn-panic js-btn-panic">
                    <i data-lucide="wind" class="w-5 h-5" aria-hidden="true"></i>
                    <span>{{ __('Craving? Pause 10 min') }}</span>
                </button>
            </div>
            <label class="sx-check dash-today__quit">
                <input type="checkbox" id="toggle-quit" {{ $d['quit_mode'] ? 'checked' : '' }}>
                <span>{{ __('Quit mode (strict alerts + sound at limit)') }}</span>
            </label>
        </div>

        <div id="tour-settings-strip" class="dash-today__stats">
            <div class="dash-stat">
                <span class="dash-stat__icon dash-stat__icon--clay" aria-hidden="true"><i data-lucide="target"></i></span>
                <label class="dash-stat__label" for="input-limit">{{ __('Daily limit') }}</label>
                <div class="dash-stat__edit">
                    <input type="number" min="0" max="500" inputmode="numeric" id="input-limit" value="{{ $d['daily_limit'] }}" class="sx-input sx-input--sm dash-stat__input sx-num">
                    <button type="button" id="btn-save-limit" class="sx-link-btn">{{ __('Save') }}</button>
                </div>
            </div>
            <div class="dash-stat">
                <span class="dash-stat__icon dash-stat__icon--sage" aria-hidden="true"><i data-lucide="hourglass"></i></span>
                <p class="dash-stat__label">{{ __('Remaining') }}</p>
                <p class="dash-stat__value sx-num"><span id="val-remaining" data-value="{{ $d['remaining'] }}">{{ $d['remaining'] }}</span></p>
            </div>
            <div class="dash-stat">
                <span class="dash-stat__icon dash-stat__icon--amber" aria-hidden="true"><i data-lucide="flame"></i></span>
                <p class="dash-stat__label">{{ __('Streak') }}</p>
                <p class="dash-stat__value sx-num"><span id="val-streak">{{ $d['streak_under_limit'] }}</span> <small>{{ __('days') }}</small></p>
            </div>
        </div>
    </section>

    {{-- Jump links: the dashboard is long, so every part is one tap away --}}
    <nav class="dash-jump" aria-label="{{ __('Dashboard sections') }}">
        <a href="#dash-gaps" class="dash-jump__link"><i data-lucide="timer" aria-hidden="true"></i>{{ __('Gaps') }}</a>
        <a href="#dash-control" class="dash-jump__link"><i data-lucide="gauge" aria-hidden="true"></i>{{ __('Control') }}</a>
        <a href="#dash-delay" class="dash-jump__link"><i data-lucide="wind" aria-hidden="true"></i>{{ __('Delay') }}</a>
        <a href="#dash-health" class="dash-jump__link"><i data-lucide="heart-pulse" aria-hidden="true"></i>{{ __('Health & money') }}</a>
        <a href="#section-achievements" class="dash-jump__link"><i data-lucide="award" aria-hidden="true"></i>{{ __('Achievements') }}</a>
        <a href="#section-calendar" class="dash-jump__link"><i data-lucide="calendar" aria-hidden="true"></i>{{ __('Calendar') }}</a>
    </nav>

    {{-- 2. Gaps --}}
    <section id="dash-gaps" class="dash-section" aria-labelledby="dash-gaps-title">
        <header class="dash-section__head">
            <h2 id="dash-gaps-title" class="dash-section__title">{{ __('Between cigarettes') }}</h2>
            <p class="dash-section__sub">{{ __('The longer the gap, the weaker the habit. Watch it grow.') }}</p>
        </header>
        <div class="gap-premium-grid">
            <div class="premium-glass-card dash-card js-reveal js-chart-reveal" id="gap-tracker-card">
                <div class="dash-card__head">
                    <h3 class="dash-card__title"><i data-lucide="timer" aria-hidden="true"></i>{{ __('Time Gap Tracker') }}</h3>
                    <span class="sx-pill sx-pill--sage"><span class="dash-live-dot" aria-hidden="true"></span>{{ __('Live') }}</span>
                </div>
                <p class="dash-card__sub">{{ __('Gaps between smokes today — stay aware, stay in charge.') }}</p>

                <div class="gap-timer-row">
                    <span class="gap-timer-label" id="el-gap-timer-label">{{ __('Time since last cigarette') }}</span>
                    <span class="gap-timer-mono sx-num" id="el-gap-live-timer">{{ $gapLiveTimer0 }}</span>
                </div>
                <p class="dash-card__note" id="el-gap-trend" data-trend="{{ $gt['trend'] ?? 'unknown' }}">{{ $gt['trend_message'] ?? '' }}</p>

                <div class="gap-stat-grid">
                    <div class="gap-stat-pill">
                        <span>{{ __('Last gap') }}</span>
                        <strong class="sx-num" id="val-gap-last">{{ $gt['last_gap_label'] ?? '—' }}</strong>
                    </div>
                    <div class="gap-stat-pill">
                        <span>{{ __('Avg gap (today)') }}</span>
                        <strong class="sx-num" id="val-gap-avg">{{ $gt['avg_gap_label'] ?? '—' }}</strong>
                    </div>
                    <div class="gap-stat-pill">
                        <span>{{ __('Longest (today)') }}</span>
                        <strong class="sx-num" id="val-gap-longest">{{ $gt['longest_gap_label'] ?? '—' }}</strong>
                    </div>
                </div>
                <div class="gap-chart-wrap chart-wrap"><canvas id="chartGapToday"></canvas></div>
            </div>

            <div class="premium-glass-card dash-card js-reveal" id="gap-control-card">
                <div class="dash-card__head">
                    <h3 class="dash-card__title"><i data-lucide="shield-check" aria-hidden="true"></i>{{ __('Gap Control Mode') }}</h3>
                </div>
                <p class="dash-card__sub">{{ __('Set a cooldown. We’ll hype you up while you wait.') }}</p>

                <div class="gap-control-body">
                    <div class="gap-circular-wrap" aria-hidden="true">
                        <svg class="gap-circular-svg" viewBox="0 0 100 100">
                            <circle class="gap-circular-bg" cx="50" cy="50" r="40"/>
                            <circle id="el-gap-circular-prog" class="gap-circular-prog gap-circular-prog--{{ $gt['control_bar_class'] ?? 'safe' }}" cx="50" cy="50" r="40"
                                stroke-dasharray="{{ $gapCircLen }}" stroke-dashoffset="{{ $gapCircDashOffset }}"/>
                        </svg>
                        <div class="gap-circular-label">
                            <span class="gap-circular-pct sx-num" id="el-gap-circular-pct">{{ number_format((float) ($gt['control_progress_pct'] ?? 0), 1) }}%</span>
                            <span class="gap-circular-sub">{{ __('to cooldown') }}</span>
                        </div>
                    </div>

                    <div class="gap-control-side">
                        <div class="gap-stat-grid gap-stat-grid--two">
                            <div class="gap-stat-pill">
                                <span>{{ __('Target gap') }}</span>
                                <strong class="sx-num" id="el-gap-target-label">{{ $targetGapLabel }}</strong>
                            </div>
                            <div class="gap-stat-pill">
                                <span>{{ __('Remaining') }}</span>
                                <strong class="sx-num" id="el-gap-remaining-value">@php
                                    $rem0 = '—';
                                    if (($gt['control_phase'] ?? '') === 'achieved') {
                                        $rem0 = '00:00:00';
                                    } elseif (isset($gt['remaining_to_target_seconds']) && $gt['remaining_to_target_seconds'] !== null) {
                                        $rs = max(0, (int) $gt['remaining_to_target_seconds']);
                                        $rem0 = sprintf('%02d:%02d:%02d', intdiv($rs, 3600), intdiv($rs % 3600, 60), $rs % 60);
                                    }
                                @endphp{{ $rem0 }}</strong>
                            </div>
                        </div>
                        <div class="premium-progress-track">
                            <div id="el-gap-control-bar-fill" class="premium-progress-fill {{ $gt['control_bar_class'] ?? 'safe' }}" style="width: {{ min(100, (float) ($gt['control_progress_pct'] ?? 0)) }}%"></div>
                        </div>
                    </div>
                </div>

                <fieldset class="dash-fieldset">
                    <legend>{{ __('Set Your Cooldown Gap') }}</legend>
                    <div class="gap-target-inputs">
                        <div class="sx-field">
                            <label class="dash-mini-label" for="input-gap-hours">{{ __('Hours') }}</label>
                            <input type="number" min="0" max="168" inputmode="numeric" id="input-gap-hours" value="{{ $tgH === '' ? '' : $tgH }}" class="sx-input sx-input--sm dash-num-input sx-num">
                        </div>
                        <div class="sx-field">
                            <label class="dash-mini-label" for="input-gap-mins">{{ __('Minutes') }}</label>
                            <input type="number" min="0" max="59" inputmode="numeric" id="input-gap-mins" value="{{ $tgMinRem === '' ? '' : $tgMinRem }}" class="sx-input sx-input--sm dash-num-input sx-num">
                        </div>
                        <button type="button" id="btn-save-gap-target" class="sx-link-btn">{{ __('Save target') }}</button>
                    </div>
                </fieldset>

                <div class="gap-funky-box {{ ($gt['control_phase'] ?? '') === 'achieved' ? 'gap-funky-box--glow' : '' }}" id="el-gap-funky">
                    {{ $gt['funky_message'] ?? '' }}
                </div>
            </div>
        </div>
    </section>

    {{-- 3. Control score, quick tools, challenges --}}
    <section id="dash-control" class="dash-section" aria-labelledby="dash-control-title">
        <header class="dash-section__head">
            <h2 id="dash-control-title" class="dash-section__title">{{ __('How in control you are') }}</h2>
            <p class="dash-section__sub">{{ __('A score from your limit and gaps, plus tools for the hard minutes.') }}</p>
        </header>
        @include('dashboard.partials.habit-control', ['habit' => $d['habit'] ?? [], 'd' => $d])
    </section>

    {{-- 4. Delay control, XP, reasons --}}
    <section id="dash-delay" class="dash-section" aria-labelledby="dash-delay-title">
        <header class="dash-section__head">
            <h2 id="dash-delay-title" class="dash-section__title">{{ __('Delay it, don’t fight it') }}</h2>
            <p class="dash-section__sub">{{ __('Most cravings fade in a few minutes. Put a timer on this one.') }}</p>
        </header>
        @include('dashboard.partials.next-gen-habit', ['d' => $d])
    </section>

    {{-- 5. Health and money --}}
    <section id="dash-health" class="dash-section" aria-labelledby="dash-health-title">
        <header class="dash-section__head">
            <h2 id="dash-health-title" class="dash-section__title">{{ __('Health and money') }}</h2>
            <p class="dash-section__sub">{{ __('What today costs, and what your body gets back when you wait.') }}</p>
        </header>
        <div id="tour-analytics-section" class="dash-grid dash-grid--two">
            <div class="dash-stack">
                <div class="premium-glass-card dash-card js-reveal">
                    <div class="dash-card__head">
                        <h3 class="dash-card__title"><i data-lucide="clock" aria-hidden="true"></i>{{ __('Life loss (today)') }}</h3>
                    </div>
                    <p class="dash-card__sub">{{ __('1 cigarette ≈ 11 minutes') }}</p>
                    <dl class="dash-kv dash-kv--amber">
                        <div><dt>{{ __('Minutes') }}</dt><dd class="sx-num"><span id="val-life-min">{{ $d['life']['minutes'] }}</span></dd></div>
                        <div><dt>{{ __('Hours') }}</dt><dd class="sx-num"><span id="val-life-hr">{{ $d['life']['hours'] }}</span></dd></div>
                        <div><dt>{{ __('Days') }}</dt><dd class="sx-num"><span id="val-life-day">{{ $d['life']['days'] }}</span></dd></div>
                    </dl>
                </div>

                <div class="premium-glass-card dash-card js-reveal">
                    <div class="dash-card__head">
                        <h3 class="dash-card__title"><i data-lucide="heart-pulse" aria-hidden="true"></i>{{ __('Health recovery') }}</h3>
                    </div>
                    <ol class="premium-recovery-timeline">
                        <li class="premium-recovery-step">
                            <span class="premium-recovery-dot" aria-hidden="true"></span>
                            <div><strong>20 {{ __('min') }}</strong><span>{{ __('Circulation begins to normalize') }}</span></div>
                        </li>
                        <li class="premium-recovery-step">
                            <span class="premium-recovery-dot" aria-hidden="true"></span>
                            <div><strong>24 {{ __('hours') }}</strong><span>{{ __('Carbon monoxide clears') }}</span></div>
                        </li>
                        <li class="premium-recovery-step">
                            <span class="premium-recovery-dot" aria-hidden="true"></span>
                            <div><strong>1 {{ __('year') }}</strong><span>{{ __('Major cardiovascular risk drops') }}</span></div>
                        </li>
                    </ol>
                    <p class="dash-card__lead dash-card__lead--sage" id="el-recovery-body">{{ $d['recovery']['body_line'] }}</p>
                    <p class="dash-card__note" id="el-recovery-milestone">{{ $d['recovery']['milestone'] }}</p>
                    @if(!empty($d['recovery']['next_label']))
                        <p class="dash-card__note">{{ __('Next: :x', ['x' => $d['recovery']['next_label']]) }}</p>
                    @endif
                    <div class="premium-progress-track mt-3">
                        <div id="el-recovery-bar" class="premium-progress-fill safe" style="width: {{ min(100, $d['recovery']['progress_pct']) }}%"></div>
                    </div>
                </div>

                <div class="premium-glass-card dash-card js-reveal" id="ai-insights-card">
                    <div class="dash-card__head">
                        <h3 class="dash-card__title"><i data-lucide="lightbulb" aria-hidden="true"></i>{{ __('AI coach insights') }}</h3>
                    </div>
                    <ul class="dash-insights" id="el-ai-insights-list">
                        @forelse($d['ai_insights'] ?? [] as $ins)
                            <li class="premium-insight {{ $ins['type'] === 'warn' ? 'premium-insight--warn' : 'premium-insight--ok' }} text-on-glass">{{ $ins['text'] }}</li>
                        @empty
                            <li class="text-sm text-on-glass-muted">{{ __('Keep logging — insights appear as patterns form.') }}</li>
                        @endforelse
                    </ul>
                    <div class="dash-card__foot">
                        <p class="dash-mini-label">{{ __('Forecast') }}</p>
                        <p class="text-sm text-on-glass" id="el-prediction-month">{{ $d['predictions']['month_projection_line'] }}</p>
                        <p class="dash-card__note" id="el-prediction-reduce">{{ $d['predictions']['reduce_hint'] }}</p>
                    </div>
                </div>
            </div>

            <div class="dash-stack">
                <div class="premium-glass-card dash-card js-reveal">
                    <div class="dash-card__head">
                        <h3 class="dash-card__title"><i data-lucide="wallet" aria-hidden="true"></i>{{ __('Money (₹)') }}</h3>
                    </div>
                    <dl class="dash-kv dash-kv--two">
                        <div><dt>{{ __('Today') }}</dt><dd class="sx-num" id="val-spend-day">₹{{ number_format($d['daily_spend'], 2) }}</dd></div>
                        <div><dt>{{ __('This month') }}</dt><dd class="sx-num" id="val-spend-month">₹{{ number_format($d['monthly_spend'], 2) }}</dd></div>
                    </dl>
                    <p class="dash-card__lead">{{ __('If you quit') }}: <strong class="sx-num" id="el-yearly-quit">₹{{ number_format($d['yearly_if_quit'], 0) }}</strong> / {{ __('year saved') }}</p>

                    <div class="dash-form-row">
                        <div class="sx-field">
                            <label class="dash-mini-label" for="input-price">{{ __('₹ / cigarette') }}</label>
                            <input type="number" step="0.01" min="0" inputmode="decimal" id="input-price" value="{{ $d['price_per_cigarette'] }}" class="sx-input sx-input--sm dash-num-input dash-num-input--wide sx-num">
                        </div>
                        <button type="button" id="btn-save-price" class="sx-link-btn">{{ __('Save') }}</button>
                    </div>

                    <fieldset class="dash-fieldset">
                        <legend>{{ __('Goal') }}</legend>
                        <div class="dash-form-row">
                            <div class="sx-field dash-form-row__grow">
                                <label class="dash-mini-label" for="select-goal-key">{{ __('Saving for') }}</label>
                                <select id="select-goal-key" class="sx-select sx-select--sm">
                                    <option value="">{{ __('None') }}</option>
                                    <option value="headphones" @selected(($d['savings_goal_key'] ?? '') === 'headphones')>🎧 {{ __('Headphones') }}</option>
                                    <option value="phone" @selected(($d['savings_goal_key'] ?? '') === 'phone')>📱 {{ __('Phone') }}</option>
                                    <option value="bike" @selected(($d['savings_goal_key'] ?? '') === 'bike')>🏍️ {{ __('Bike') }}</option>
                                    <option value="trip" @selected(($d['savings_goal_key'] ?? '') === 'trip')>✈️ {{ __('Trip') }}</option>
                                </select>
                            </div>
                            <div class="sx-field">
                                <label class="dash-mini-label" for="input-goal-amount">{{ __('Amount') }} (₹)</label>
                                <input type="number" min="0" step="100" inputmode="numeric" id="input-goal-amount" value="{{ $d['savings_goal_amount'] ?? '' }}" placeholder="₹" class="sx-input sx-input--sm dash-num-input dash-num-input--wide sx-num">
                            </div>
                            <button type="button" id="btn-save-goal" class="sx-link-btn">{{ __('Save') }}</button>
                        </div>
                        <div class="mt-3" id="goal-progress-wrap">
                            <p class="dash-card__note" id="el-goal-label">@if(!empty($d['savings_goal']['active'])){{ $d['savings_goal']['icon'] }} {{ $d['savings_goal']['label'] }}@endif</p>
                            <div class="premium-progress-track mt-1">
                                <div id="el-goal-bar" class="premium-progress-fill safe" style="width: {{ min(100, $d['savings_goal']['progress_pct'] ?? 0) }}%"></div>
                            </div>
                        </div>
                        <p class="dash-card__note sx-num">
                            <span id="el-goal-saved">@if(!empty($d['savings_goal']['active'])) ₹{{ number_format($d['savings_goal']['saved'], 0) }} @endif</span>
                            <span id="el-goal-target">@if(!empty($d['savings_goal']['active'])) / ₹{{ number_format($d['savings_goal']['amount'], 0) }} @endif</span>
                        </p>
                    </fieldset>
                </div>

                <div class="premium-glass-card dash-card js-reveal" id="reduction-card">
                    <div class="dash-card__head">
                        <h3 class="dash-card__title"><i data-lucide="trending-down" aria-hidden="true"></i>{{ __('Reduction plan') }}</h3>
                    </div>
                    <p class="dash-card__sub">{{ __('I want to quit in X days — we set gradual daily targets.') }}</p>
                    <div class="dash-form-row">
                        <div class="sx-field">
                            <label class="dash-mini-label" for="input-quit-days">{{ __('Days') }}</label>
                            <input type="number" min="7" max="730" inputmode="numeric" id="input-quit-days" placeholder="30" class="sx-input sx-input--sm dash-num-input sx-num">
                        </div>
                        <button type="button" id="btn-start-plan" class="sx-btn sx-btn--primary sx-btn--sm">{{ __('Start plan') }}</button>
                        <button type="button" id="btn-stop-plan" class="sx-link-btn sx-link-btn--danger">{{ __('Stop plan') }}</button>
                    </div>
                    <p class="dash-card__lead" id="el-reduction-line">@if(!empty($d['reduction']['active'])){{ $d['reduction']['compare_line'] }}@else{{ __('No active plan.') }}@endif</p>
                    <div class="premium-progress-track mt-3">
                        <div id="el-reduction-bar" class="premium-progress-fill {{ ($r['active'] ?? false) && ($r['today_actual'] ?? 0) > ($r['today_target'] ?? 0) ? 'danger' : 'safe' }}" style="width: {{ $redPct }}%"></div>
                    </div>
                </div>

                <div class="premium-glass-card dash-card js-reveal js-chart-reveal">
                    <div class="dash-card__head">
                        <h3 class="dash-card__title"><i data-lucide="pie-chart" aria-hidden="true"></i>{{ __('Trigger analytics') }}</h3>
                    </div>
                    <p class="dash-card__sub">{{ $tr['top_label'] }}</p>
                    <div class="dash-chart chart-wrap"><canvas id="chartTriggers"></canvas></div>
                </div>
            </div>
        </div>
    </section>

    {{-- 6. Achievements --}}
    <section id="section-achievements" class="dash-section premium-glass-card ach-section-panel dash-card js-reveal">
        <header class="ach-section-head">
            <div class="ach-icon-wrap" aria-hidden="true"><i data-lucide="award"></i></div>
            <div class="ach-section-head__titles">
                <h2 class="dash-section__title">{{ __('Achievements') }}</h2>
                <p class="dash-section__sub">{{ __('Unlock badges as you improve your habits') }}</p>
            </div>
        </header>

        <div class="ach-badges-grid" id="el-badges-list">
            @foreach($d['achievement_grid'] ?? [] as $badge)
                <article class="ach-badge-card ach-badge-card--{{ ! empty($badge['unlocked']) ? 'unlocked' : 'locked' }}" data-badge-id="{{ $badge['id'] }}">
                    <div class="ach-badge-card__inner">
                        <span class="ach-badge-check" aria-hidden="true"><i data-lucide="check-circle"></i></span>
                        <div class="ach-badge-main-icon" aria-hidden="true"><i data-lucide="{{ $badge['lucide'] }}"></i></div>
                        <h3 class="ach-badge-name text-on-glass">{{ $badge['title'] }}</h3>
                        <p class="ach-badge-desc">{{ $badge['description'] }}</p>
                        <span class="ach-badge-status">{{ ! empty($badge['unlocked']) ? __('Unlocked') : __('Locked') }}</span>
                        <div class="ach-badge-lock-overlay" aria-hidden="true"><i data-lucide="lock"></i></div>
                    </div>
                </article>
            @endforeach
        </div>

        <div class="ach-progress-block">
            <p class="ach-progress-label" id="el-achievement-count">
                {{ (int) ($d['achievement_unlocked'] ?? 0) }} / {{ (int) ($d['achievement_total'] ?? 6) }} {{ __('badges unlocked') }}
            </p>
            <div class="ach-progress-track">
                <div
                    id="el-achievement-progress"
                    class="ach-progress-fill"
                    data-width-pct="{{ (float) ($d['achievement_progress_pct'] ?? 0) }}"
                    style="width: {{ (float) ($d['achievement_progress_pct'] ?? 0) }}%"
                ></div>
            </div>
        </div>

        <div class="ach-motivation-card">
            <p class="ach-motivation-text" id="el-achievement-motivation">{{ $d['achievement_motivation'] ?? '' }}</p>
        </div>
    </section>

    {{-- 7. Calendar --}}
    <section id="section-calendar" class="dash-section premium-glass-card dash-card js-reveal">
        <header class="dash-card__head dash-card__head--wrap">
            <div>
                <h2 class="dash-section__title">{{ __('Calendar') }} — {{ $calendarTitle }}</h2>
                <p class="dash-section__sub">{{ __('Tap a day to see what was logged.') }}</p>
            </div>
            <ul class="cal-legend" aria-label="{{ __('Colour key') }}">
                <li><span class="cal-legend__dot cal-green" aria-hidden="true"></span>{{ __('Under ~70%') }}</li>
                <li><span class="cal-legend__dot cal-yellow" aria-hidden="true"></span>{{ __('Near limit') }}</li>
                <li><span class="cal-legend__dot cal-red" aria-hidden="true"></span>{{ __('Over') }}</li>
            </ul>
        </header>
        <div class="premium-cal-wrap">
            <div class="cal-weekdays" aria-hidden="true">
                <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
            </div>
            <div class="cal-grid-days">
                @for($i = 0; $i < $calPad; $i++)
                    <div class="cal-cell cal-empty"></div>
                @endfor
                @foreach($calendarDays as $cd)
                    @php $calIsToday = ! empty($cd['is_today']); @endphp
                    <button
                        type="button"
                        class="cal-cell cal-{{ $cd['status'] }} @if($calIsToday) cal-today @endif cursor-pointer cal-day-btn"
                        data-cal-date="{{ $cd['date'] }}"
                        data-cal-count="{{ (int) $cd['count'] }}"
                        title="{{ $cd['date'] }} — {{ $cd['count'] }} {{ __('cigs') }}{{ $calIsToday ? ' — ' . __('Today') : '' }}"
                        aria-label="{{ $cd['date'] }}, {{ $cd['count'] }} {{ __('cigarettes logged') }}{{ $calIsToday ? ', ' . __('Today') : '' }}"
                        @if($calIsToday) aria-current="date" @endif
                    >
                        <span class="cal-day-num tabular-nums">{{ $cd['day'] }}</span>
                        <span class="cal-day-count tabular-nums" aria-hidden="true">{{ (int) $cd['count'] }}</span>
                    </button>
                @endforeach
            </div>
        </div>
    </section>

    <div class="dash-section dash-leader js-reveal">
        <div>
            <h2 class="dash-card__title"><i data-lucide="users" aria-hidden="true"></i>{{ __('Leaderboard') }}</h2>
            <p class="dash-card__sub">{{ __('See who is improving and staying under limit.') }}</p>
        </div>
        <a href="{{ route('leaderboard') }}" class="sx-btn sx-btn--ink">{{ __('Open leaderboard') }}</a>
    </div>
</div>

<div id="trigger-modal" class="fixed inset-0 z-[70] hidden items-center justify-center p-4 bg-black/50" role="dialog">
    <div class="modal-glass max-w-md w-full p-6">
        <p class="text-on-glass font-semibold mb-4">{{ __('What triggered this cigarette?') }}</p>
        <div class="grid grid-cols-2 gap-3 max-w-md mx-auto">
            <button type="button" class="trigger-pick text-sm text-on-glass" data-trigger="stress">{{ __('Stress') }}</button>
            <button type="button" class="trigger-pick text-sm text-on-glass" data-trigger="boredom">{{ __('Boredom') }}</button>
            <button type="button" class="trigger-pick text-sm text-on-glass" data-trigger="after_food">{{ __('After food') }}</button>
            <button type="button" class="trigger-pick text-sm text-on-glass" data-trigger="social">{{ __('Social') }}</button>
            <button type="button" class="trigger-pick text-sm text-on-glass col-span-2" data-trigger="habit">{{ __('Habit') }}</button>
        </div>
        <button type="button" id="trigger-cancel" class="mt-4 w-full text-sm text-on-glass-muted hover:text-on-glass">{{ __('Cancel') }}</button>
    </div>
</div>

<div id="panic-modal" class="fixed inset-0 z-[70] hidden items-center justify-center p-4 bg-black/50" role="dialog">
    <div class="modal-glass max-w-sm w-full p-8 text-center">
        <div class="flex justify-center mb-6">
            <div class="breathe-ring"></div>
        </div>
        <p class="text-on-glass font-semibold text-lg mb-2">{{ __('Breathe with the circle') }}</p>
        <p class="text-on-glass-muted text-sm mb-4" id="panic-motivate">{{ __('You are stronger than the urge.') }}</p>
        <p class="text-3xl font-mono text-on-glass mb-4" id="panic-timer">10:00</p>
        <p class="text-xs text-on-glass-muted">{{ __('Logging is paused for 10 minutes.') }}</p>
        <button type="button" id="panic-close" class="btn-gradient mt-6">{{ __('Close') }}</button>
    </div>
</div>
@endsection

@if(!empty($onboardingTourPayload))
@push('scripts')
@if(session()->pull('onboarding_fresh'))
<script>
try { localStorage.removeItem('smoklyx_onboarding_step'); } catch (e) {}
</script>
@endif
<script>
window.__ST_ONBOARDING__ = @json($onboardingTourPayload);
</script>
@vite(['resources/js/dashboard-tour.js'])
@endpush
@endif

@push('scripts')
@vite(['resources/js/dashboard-premium.js'])
@endpush

@push('scripts')
<script>
(function () {
    const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
    const headers = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-CSRF-TOKEN': csrf,
        'X-Requested-With': 'XMLHttpRequest'
    };

    function playBeep() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.connect(g);
            g.connect(ctx.destination);
            o.frequency.value = 880;
            g.gain.setValueAtTime(0.08, ctx.currentTime);
            o.start();
            o.stop(ctx.currentTime + 0.15);
        } catch (e) {}
    }

    function showApiErrors(data, fallback) {
        var msg = fallback || 'Request failed';
        if (data && data.message) msg = data.message;
        if (data && data.errors) {
            try {
                var parts = [];
                for (var k in data.errors) {
                    if (Object.prototype.hasOwnProperty.call(data.errors, k) && data.errors[k] && data.errors[k].length) {
                        parts.push(data.errors[k].join(' '));
                    }
                }
                if (parts.length) msg = parts.join(' ');
            } catch (e) {}
        }
        showModal(msg);
    }

    function fetchDashboardJson(url, options) {
        return fetch(url, options).then(function (r) {
            return r.json().then(function (data) {
                if (!r.ok) {
                    showApiErrors(data, r.status + ' ' + r.statusText);
                    return Promise.reject(data);
                }
                return data;
            });
        });
    }

    function showModal(text) {
        const el = document.getElementById('alert-modal');
        document.getElementById('alert-modal-text').textContent = text;
        el.classList.remove('hidden');
        el.classList.add('flex');
        if (window.gsap) {
            gsap.fromTo(el.querySelector('.modal-glass'), { scale: 0.85, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(1.6)' });
        }
    }
    window.showModal = showModal;
    document.getElementById('alert-modal-close')?.addEventListener('click', function () {
        const el = document.getElementById('alert-modal');
        el.classList.add('hidden');
        el.classList.remove('flex');
    });

    function maybeNotify(title, body) {
        if (!('Notification' in window) || Notification.permission !== 'granted') return;
        if (window.SmoklyXPWA && typeof window.SmoklyXPWA.showLocalNotification === 'function') {
            window.SmoklyXPWA.showLocalNotification(title, body);
            return;
        }
        if ('serviceWorker' in navigator) {
            var iconU = window.location.origin + '/icon-192.png';
            navigator.serviceWorker.ready.then(function (reg) {
                return reg.showNotification(title, {
                    body: body,
                    icon: iconU,
                    badge: iconU,
                    tag: 'smoklyx-reminder',
                    renotify: true,
                    vibrate: [200, 100, 200],
                    data: { url: document.body && document.body.dataset.dashboardUrl ? document.body.dataset.dashboardUrl : window.location.origin + '/' },
                });
            }).catch(function () {
                try { new Notification(title, { body: body }); } catch (e) {}
            });
        } else {
            try { new Notification(title, { body: body }); } catch (e) {}
        }
    }

    function animateNumber(el, to) {
        if (!window.gsap || !el) { el.textContent = to; return; }
        const obj = { v: parseFloat(el.textContent) || 0 };
        gsap.to(obj, {
            v: to,
            duration: 0.6,
            ease: 'power2.out',
            onUpdate: function () {
                el.textContent = Math.round(obj.v);
            }
        });
    }

    const GAP_CIRC = 2 * Math.PI * 40;

    function formatGapHMS(totalSec) {
        const sec = Math.max(0, Math.floor(totalSec));
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        const s = sec % 60;
        return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }

    function formatTargetGapLabel(totalMinutes) {
        if (totalMinutes == null || totalMinutes < 1) return '—';
        const n = parseInt(totalMinutes, 10);
        const h = Math.floor(n / 60);
        const m = n % 60;
        if (h > 0) return (h + 'h' + (m > 0 ? ' ' + m + 'm' : '')).trim();
        if (m > 0) return m + 'm';
        return '—';
    }

    let chartGapToday = null;

    function tickGapTracker() {
        const st = window.__gapTrackerState;
        const elT = document.getElementById('el-gap-live-timer');
        if (!st || !st.lastSmokedAt) {
            if (elT) elT.textContent = '—';
            return;
        }
        const elapsed = Math.max(0, Math.floor((Date.now() - new Date(st.lastSmokedAt).getTime()) / 1000));
        if (elT) {
            elT.textContent = formatGapHMS(elapsed);
            if (window.gsap) {
                gsap.killTweensOf(elT);
                gsap.fromTo(elT, { scale: 1.02, opacity: 0.88 }, { scale: 1, opacity: 1, duration: 0.22, ease: 'power2.out' });
            }
        }

        const tgt = st.targetSeconds;
        const bar = document.getElementById('el-gap-control-bar-fill');
        const circ = document.getElementById('el-gap-circular-prog');
        const pctEl = document.getElementById('el-gap-circular-pct');
        const funkyBox = document.getElementById('el-gap-funky');
        const remEl = document.getElementById('el-gap-remaining-value');

        if (!tgt || tgt < 1) {
            if (bar) {
                bar.style.width = '0%';
                bar.className = 'premium-progress-fill safe';
            }
            if (circ) {
                circ.setAttribute('stroke-dashoffset', String(GAP_CIRC));
                circ.setAttribute('class', 'gap-circular-prog gap-circular-prog--safe');
            }
            if (pctEl) pctEl.textContent = '0%';
            if (remEl) remEl.textContent = '—';
            return;
        }

        const pct = Math.min(100, (elapsed / tgt) * 100);
        const phase = elapsed >= tgt ? 'achieved' : (pct >= 70 ? 'close' : 'early');

        if (bar) {
            bar.style.width = pct + '%';
            bar.className = 'premium-progress-fill ' + (phase === 'achieved' ? 'safe' : (phase === 'close' ? 'warning' : 'danger'));
        }
        if (circ) {
            circ.setAttribute('stroke-dashoffset', String(GAP_CIRC * (1 - pct / 100)));
            circ.setAttribute('class', 'gap-circular-prog ' + (phase === 'achieved' ? 'gap-circular-prog--safe' : (phase === 'close' ? 'gap-circular-prog--warning' : 'gap-circular-prog--danger')));
        }
        if (pctEl) pctEl.textContent = pct.toFixed(1) + '%';

        const rem = Math.max(0, tgt - elapsed);
        if (remEl) remEl.textContent = formatGapHMS(rem);

        const prev = window.__gapPhasePrev;
        if ((prev === 'early' || prev === 'close') && phase === 'achieved') {
            playBeep();
            if (window.gsap) {
                const card = document.getElementById('gap-control-card');
                if (card) {
                    gsap.timeline()
                        .to(card, { boxShadow: '0 0 48px rgba(128, 158, 124, 0.45)', duration: 0.35, ease: 'power2.out' })
                        .to(card, { boxShadow: 'none', duration: 1.4, ease: 'power2.inOut' });
                }
                if (funkyBox) {
                    gsap.fromTo(funkyBox, { scale: 0.98, opacity: 0.7 }, { scale: 1, opacity: 1, duration: 0.5, ease: 'elastic.out(1,0.6)' });
                }
            }
        }
        window.__gapPhasePrev = phase;
        if (funkyBox) funkyBox.classList.toggle('gap-funky-box--glow', phase === 'achieved');
    }

    function applyGapTracker(payload) {
        const gt = payload.gap_tracker;
        if (!gt) return;

        const vLast = document.getElementById('val-gap-last');
        const vAvg = document.getElementById('val-gap-avg');
        const vLong = document.getElementById('val-gap-longest');
        if (vLast) vLast.textContent = gt.last_gap_label || '—';
        if (vAvg) vAvg.textContent = gt.avg_gap_label || '—';
        if (vLong) vLong.textContent = gt.longest_gap_label || '—';

        const tr = document.getElementById('el-gap-trend');
        if (tr && gt.trend_message) {
            tr.textContent = gt.trend_message;
            tr.setAttribute('data-trend', gt.trend || 'unknown');
            if (window.gsap) gsap.fromTo(tr, { opacity: 0, x: -8 }, { opacity: 0.85, x: 0, duration: 0.4, ease: 'power2.out' });
        }

        const tl = document.getElementById('el-gap-target-label');
        if (tl) tl.textContent = formatTargetGapLabel(gt.target_gap_minutes);

        const ih = document.getElementById('input-gap-hours');
        const im = document.getElementById('input-gap-mins');
        if (gt.target_gap_minutes != null && gt.target_gap_minutes > 0) {
            const tm = parseInt(gt.target_gap_minutes, 10);
            if (ih) ih.value = String(Math.floor(tm / 60));
            if (im) im.value = String(tm % 60);
        } else {
            if (ih) ih.value = '';
            if (im) im.value = '';
        }

        const funkyBox = document.getElementById('el-gap-funky');
        if (funkyBox && gt.funky_message != null) {
            const next = String(gt.funky_message);
            if (funkyBox.textContent !== next) {
                if (window.gsap) {
                    gsap.to(funkyBox, {
                        opacity: 0,
                        y: -8,
                        duration: 0.18,
                        onComplete: function () {
                            funkyBox.textContent = next;
                            gsap.fromTo(funkyBox, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' });
                        }
                    });
                } else {
                    funkyBox.textContent = next;
                }
            }
        }

        if (chartGapToday && gt.chart_labels && gt.chart_gaps_minutes) {
            chartGapToday.data.labels = gt.chart_labels;
            chartGapToday.data.datasets[0].data = gt.chart_gaps_minutes;
            chartGapToday.update('active');
        }

        window.__gapTrackerState = {
            lastSmokedAt: gt.last_smoked_at || null,
            targetSeconds: gt.target_seconds != null ? parseInt(gt.target_seconds, 10) : null
        };
        window.__gapPhasePrev = gt.control_phase || 'none';

        if (window.__gapTickTimer) clearInterval(window.__gapTickTimer);
        window.__gapTickTimer = setInterval(tickGapTracker, 1000);
        tickGapTracker();
    }

    function setSmokeLocked(locked) {
        document.querySelectorAll('.js-btn-smoke').forEach(function (btn) {
            btn.disabled = false;
            btn.setAttribute('aria-disabled', locked ? 'true' : 'false');
            btn.dataset.smokeLocked = locked ? '1' : '0';
            btn.classList.toggle('opacity-50', !!locked);
            btn.classList.toggle('cursor-not-allowed', !!locked);
        });
    }

    function lockTimeMs(iso) {
        if (!iso) return 0;
        const t = new Date(iso).getTime();
        return Number.isFinite(t) ? t : 0;
    }

    window.__smokeLockIso = { panic: null, focus: null, delay: null };

    function checkSmokeLockFromPayload(data) {
        if (!data) {
            window.__smokeLockIso = { panic: null, focus: null, delay: null };
            setSmokeLocked(false);
            return;
        }
        window.__smokeLockIso = {
            panic: data.panic_locked_until || null,
            focus: data.focus_locked_until || null,
            delay: data.delay_locked_until || null,
        };
        const p = lockTimeMs(data.panic_locked_until);
        const f = lockTimeMs(data.focus_locked_until);
        const d = lockTimeMs(data.delay_locked_until);
        setSmokeLocked(Math.max(p, f, d) > Date.now());
    }

    function formatLockRemaining(iso) {
        const ms = lockTimeMs(iso) - Date.now();
        if (ms <= 0) return @json(__('very soon'));
        const mins = Math.max(1, Math.ceil(ms / 60000));
        if (mins < 60) {
            return mins === 1 ? @json(__('1 minute')) : mins + ' ' + @json(__('minutes'));
        }
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        const hourPart = h === 1 ? @json(__('1 hour')) : h + ' ' + @json(__('hours'));
        if (m === 0) return hourPart;
        const minPart = m === 1 ? @json(__('1 minute')) : m + ' ' + @json(__('minutes'));
        return hourPart + ' ' + minPart;
    }

    function getSmokeLockReasonText(st, panicOn, focusOn, delayOn) {
        const parts = [];
        if (panicOn) {
            parts.push(@json(__('Quit Now is active — logging stays off for about')) + ' ' + formatLockRemaining(st.panic) + '.');
        }
        if (focusOn) {
            parts.push(@json(__('Focus mode is on — logging stays off for about')) + ' ' + formatLockRemaining(st.focus) + '.');
        }
        if (delayOn) {
            parts.push(@json(__('Delay mode is on — about')) + ' ' + formatLockRemaining(st.delay) + ' ' + @json(__('left.')));
        }
        if (!parts.length) {
            return @json(__('Logging is paused. Try again in a moment.'));
        }
        return parts.join(' ');
    }

    function renderInsights(list) {
        const ul = document.getElementById('el-ai-insights-list');
        if (!ul || !list || !list.length) {
            if (ul) ul.innerHTML = '<li class="text-sm text-on-glass-muted">{{ __('Keep logging — insights appear as patterns form.') }}</li>';
            return;
        }
        ul.innerHTML = list.map(function (ins) {
            const c = ins.type === 'warn' ? 'premium-insight--warn' : 'premium-insight--ok';
            return '<li class="premium-insight ' + c + ' text-on-glass">' + escapeHtml(ins.text) + '</li>';
        }).join('');
    }

    function escapeHtml(s) {
        const d = document.createElement('div');
        d.textContent = s;
        return d.innerHTML;
    }

    function refreshLucide() {
        if (window.lucide && typeof lucide.createIcons === 'function') {
            lucide.createIcons();
        }
    }

    function renderAchievementGrid(payload) {
        const grid = payload.achievement_grid;
        const wrap = document.getElementById('el-badges-list');
        if (!wrap || !grid || !grid.length) return;
        const unlockedLabel = @json(__('Unlocked'));
        const lockedLabel = @json(__('Locked'));
        wrap.innerHTML = grid.map(function (b) {
            const u = !!b.unlocked;
            const mod = u ? 'unlocked' : 'locked';
            return '<article class="ach-badge-card ach-badge-card--' + mod + '" data-badge-id="' + escapeHtml(b.id) + '">' +
                '<div class="ach-badge-card__inner">' +
                '<span class="ach-badge-check" aria-hidden="true"><i data-lucide="check-circle"></i></span>' +
                '<div class="ach-badge-main-icon" aria-hidden="true"><i data-lucide="' + escapeHtml(b.lucide) + '"></i></div>' +
                '<h3 class="ach-badge-name text-on-glass">' + escapeHtml(b.title) + '</h3>' +
                '<p class="ach-badge-desc">' + escapeHtml(b.description) + '</p>' +
                '<span class="ach-badge-status">' + (u ? unlockedLabel : lockedLabel) + '</span>' +
                '<div class="ach-badge-lock-overlay" aria-hidden="true"><i data-lucide="lock"></i></div>' +
                '</div></article>';
        }).join('');
        refreshLucide();
        if (window.gsap) {
            const cards = wrap.querySelectorAll('.ach-badge-card');
            gsap.from(cards, { opacity: 0, y: 24, scale: 0.94, stagger: 0.07, duration: 0.55, ease: 'back.out(1.35)' });
        }
        updateAchievementMeta(payload);
    }

    function updateAchievementMeta(payload) {
        const c = document.getElementById('el-achievement-count');
        const mot = document.getElementById('el-achievement-motivation');
        const bar = document.getElementById('el-achievement-progress');
        const total = payload.achievement_total != null ? payload.achievement_total : 6;
        const badgesUnlocked = @json(__('badges unlocked'));
        if (c && payload.achievement_unlocked !== undefined) {
            c.textContent = payload.achievement_unlocked + ' / ' + total + ' ' + badgesUnlocked;
        }
        if (mot && payload.achievement_motivation) mot.textContent = payload.achievement_motivation;
        if (bar && payload.achievement_progress_pct !== undefined) {
            const pct = Math.min(100, parseFloat(payload.achievement_progress_pct, 10) || 0) + '%';
            bar.setAttribute('data-width-pct', String(payload.achievement_progress_pct));
            if (window.gsap) {
                gsap.to(bar, { width: pct, duration: 0.85, ease: 'power2.out' });
            } else {
                bar.style.width = pct;
            }
        }
    }

    function applyDashboard(data) {
        if (!data) return;

        if (data.locked) {
            showModal(data.message || '{{ __('Wait for the timer') }}');
            checkSmokeLockFromPayload(data);
            if (typeof window.applyNextGenDashboard === 'function') {
                window.applyNextGenDashboard(data);
            }
            return;
        }

        if (typeof data.today === 'undefined') return;

        var lim = document.getElementById('input-limit');
        if (lim && data.daily_limit !== undefined) lim.value = data.daily_limit;
        var pr = document.getElementById('input-price');
        if (pr && data.price_per_cigarette !== undefined) pr.value = data.price_per_cigarette;
        var qm = document.getElementById('toggle-quit');
        if (qm && data.quit_mode !== undefined) qm.checked = !!data.quit_mode;

        checkSmokeLockFromPayload(data);

        var rh = document.getElementById('el-reminder-hint');
        if (rh && data.reminder_hint) rh.textContent = data.reminder_hint;

        if (data.ai_insights) renderInsights(data.ai_insights);

        if (data.predictions) {
            var pm = document.getElementById('el-prediction-month');
            if (pm) pm.textContent = data.predictions.month_projection_line || '';
            var pr2 = document.getElementById('el-prediction-reduce');
            if (pr2) pr2.textContent = data.predictions.reduce_hint || '';
        }

        if (data.recovery) {
            var rb = document.getElementById('el-recovery-body');
            if (rb) rb.textContent = data.recovery.body_line || '';
            var rm = document.getElementById('el-recovery-milestone');
            if (rm) rm.textContent = data.recovery.milestone || '';
            var bar = document.getElementById('el-recovery-bar');
            if (bar) {
                if (window.gsap) gsap.to(bar, { width: Math.min(100, data.recovery.progress_pct || 0) + '%', duration: 0.5, ease: 'power2.out' });
                else bar.style.width = Math.min(100, data.recovery.progress_pct || 0) + '%';
            }
        }

        if (data.reduction != null) {
            var rl = document.getElementById('el-reduction-line');
            if (rl) {
                rl.textContent = data.reduction.active && data.reduction.compare_line
                    ? data.reduction.compare_line
                    : (data.reduction.completed ? data.reduction.message : '{{ __('No active plan.') }}');
            }
            var rbar = document.getElementById('el-reduction-bar');
            if (rbar) {
                var rpct = 0;
                if (data.reduction.active && data.reduction.today_target > 0) {
                    rpct = Math.min(100, Math.round(data.reduction.today_actual / data.reduction.today_target * 100));
                }
                rbar.classList.remove('safe', 'warning', 'danger');
                if (data.reduction.active && data.reduction.today_target > 0 && data.reduction.today_actual > data.reduction.today_target) {
                    rbar.classList.add('danger');
                } else {
                    rbar.classList.add('safe');
                }
                if (window.gsap) gsap.to(rbar, { width: rpct + '%', duration: 0.5, ease: 'power2.out' });
                else rbar.style.width = rpct + '%';
            }
        }

        if (data.yearly_if_quit !== undefined) {
            var yq = document.getElementById('el-yearly-quit');
            if (yq) yq.textContent = '₹' + Number(data.yearly_if_quit).toLocaleString(undefined, { maximumFractionDigits: 0 });
        }

        if (data.savings_goal) {
            var gl = document.getElementById('el-goal-label');
            var gb = document.getElementById('el-goal-bar');
            var gs = document.getElementById('el-goal-saved');
            var gt = document.getElementById('el-goal-target');
            if (data.savings_goal.active) {
                if (gl) gl.textContent = (data.savings_goal.icon || '') + ' ' + (data.savings_goal.label || '');
                if (gb && window.gsap) gsap.to(gb, { width: Math.min(100, data.savings_goal.progress_pct) + '%', duration: 0.5 });
                else if (gb) gb.style.width = Math.min(100, data.savings_goal.progress_pct) + '%';
                if (gs) gs.textContent = '₹' + Number(data.savings_goal.saved).toFixed(0);
                if (gt) gt.textContent = ' / ₹' + Number(data.savings_goal.amount).toFixed(0);
            } else {
                if (gl) gl.textContent = '';
                if (gb) gb.style.width = '0%';
                if (gs) gs.textContent = '';
                if (gt) gt.textContent = '';
            }
        }

        if (data.achievement_grid) {
            renderAchievementGrid(data);
        }

        animateNumber(document.getElementById('val-today'), data.today);
        animateNumber(document.getElementById('val-remaining'), data.remaining);
        document.getElementById('val-progress-text').textContent = data.progress;
        const fill = document.getElementById('progress-fill');
        fill.className = 'premium-progress-fill ' + data.bar_class;
        if (window.gsap) {
            gsap.to(fill, { width: Math.min(100, data.progress) + '%', duration: 0.5, ease: 'power2.out' });
        } else {
            fill.style.width = Math.min(100, data.progress) + '%';
        }
        document.getElementById('val-life-min').textContent = data.life.minutes;
        document.getElementById('val-life-hr').textContent = data.life.hours;
        document.getElementById('val-life-day').textContent = data.life.days;
        document.getElementById('val-spend-day').textContent = '₹' + Number(data.daily_spend).toFixed(2);
        document.getElementById('val-spend-month').textContent = '₹' + Number(data.monthly_spend).toFixed(2);
        document.getElementById('val-streak').textContent = data.streak_under_limit;
        document.getElementById('motivation-text').textContent = data.motivation;

        applyGapTracker(data);

        if (data.alert === 'limit') {
            showModal(@json(__('🚨 Limit reached')));
            if (data.sound_alert) playBeep();
            maybeNotify('Smokly X', @json(__('Limit reached')));
        } else if (data.alert === 'over') {
            showModal(@json(__('⚠️ You exceeded your limit')));
            if (data.sound_alert) playBeep();
            maybeNotify('Smokly X', @json(__('You exceeded your limit')));
        }
    }

    const triggerModal = document.getElementById('trigger-modal');
    function openSmokeFlow(btn) {
        if (!btn) return;
        const st = window.__smokeLockIso || {};
        const now = Date.now();
        const panicOn = lockTimeMs(st.panic) > now;
        const focusOn = lockTimeMs(st.focus) > now;
        const delayOn = lockTimeMs(st.delay) > now;
        if (delayOn) {
            const im = document.getElementById('ng-delay-interrupt-modal');
            if (im) {
                im.classList.remove('hidden');
                im.classList.add('flex');
                if (window.gsap) gsap.from(im.querySelector('.modal-glass'), { scale: 0.92, opacity: 0, duration: 0.35, ease: 'back.out(1.4)' });
            }
            return;
        }
        if (panicOn || focusOn) {
            showModal(getSmokeLockReasonText(st, panicOn, focusOn, false));
            return;
        }
        if (btn.dataset.smokeLocked === '1') {
            setSmokeLocked(false);
        }
        if (!triggerModal) {
            console.error('trigger-modal missing');
            return;
        }
        if (window.gsap) {
            gsap.timeline()
                .to(btn, { scale: 0.92, duration: 0.08 })
                .to(btn, { scale: 1, duration: 0.35, ease: 'elastic.out(1, 0.5)' });
        }
        triggerModal.classList.remove('hidden');
        triggerModal.classList.add('flex');
        const tg = triggerModal.querySelector('.modal-glass');
        if (window.gsap && tg) gsap.from(tg, { scale: 0.9, opacity: 0, duration: 0.3, ease: 'back.out(1.4)' });
    }
    document.querySelectorAll('.js-btn-smoke').forEach(function (el) {
        el.addEventListener('click', function (e) {
            openSmokeFlow(e.currentTarget);
        });
    });

    (function openSmokeFromQuery() {
        var params = new URLSearchParams(window.location.search);
        if (params.get('openSmoke') !== '1') return;
        params.delete('openSmoke');
        var qs = params.toString();
        var next = window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
        window.history.replaceState({}, '', next);
        var b = document.getElementById('btn-smoke');
        if (b) {
            setTimeout(function () { openSmokeFlow(b); }, 0);
        }
    })();

    function closeTriggerModal() {
        triggerModal.classList.add('hidden');
        triggerModal.classList.remove('flex');
    }
    document.getElementById('trigger-cancel')?.addEventListener('click', closeTriggerModal);
    document.querySelectorAll('.trigger-pick').forEach(function (b) {
        b.addEventListener('click', function () {
            const trigger_type = this.getAttribute('data-trigger');
            closeTriggerModal();
            const cigUrl = @json(url('/api/cigarettes'));
            const opts = {
                method: 'POST',
                headers,
                credentials: 'same-origin',
                body: JSON.stringify({ trigger_type })
            };
            function handleCig(data) {
                if (data && data.__queued) {
                    showModal(@json(__('You\'re offline — cigarette saved. It will sync when you\'re online.')));
                    return;
                }
                applyDashboard(data);
            }
            function postCigarette() {
                return fetch(cigUrl, opts).then(function (r) {
                    return r.json().then(function (data) {
                        if (!r.ok) {
                            showApiErrors(data, data.message || (r.status + ' ' + r.statusText));
                            if (data && data.delay_interrupt) {
                                const im = document.getElementById('ng-delay-interrupt-modal');
                                if (im) {
                                    im.classList.remove('hidden');
                                    im.classList.add('flex');
                                }
                            }
                            if (data && (data.locked || data.panic_locked_until != null || data.focus_locked_until != null || data.delay_locked_until != null || typeof data.today !== 'undefined')) {
                                applyDashboard(data);
                            }
                            return Promise.reject(data);
                        }
                        return data;
                    }, function () {
                        showModal(@json(__('Could not log — check connection and try again.')));
                        return Promise.reject(new Error('json'));
                    });
                });
            }
            if (window.SmokeTrackPWA && window.SmokeTrackPWA.enqueueJsonPost) {
                window.SmokeTrackPWA.enqueueJsonPost(cigUrl, opts).then(handleCig).catch(function () {});
            } else {
                postCigarette().then(handleCig).catch(function () {});
            }
        });
    });

    window.addEventListener('smoklyx:outbox-synced', function (e) {
        var u = e.detail && e.detail.url ? String(e.detail.url) : '';
        if (u.indexOf('cigarettes') === -1) return;
        fetch(@json(url('/api/dashboard')), { headers, credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(applyDashboard)
            .catch(function () {});
    });

    let panicInterval = null;
    const panicModal = document.getElementById('panic-modal');
    function startPanicFlow() {
        fetch(@json(url('/api/panic')), { method: 'POST', headers, credentials: 'same-origin', body: '{}' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                applyDashboard(data);
                panicModal.classList.remove('hidden');
                panicModal.classList.add('flex');
                let left = 600;
                const el = document.getElementById('panic-timer');
                if (panicInterval) clearInterval(panicInterval);
                panicInterval = setInterval(function () {
                    left--;
                    if (left <= 0) {
                    clearInterval(panicInterval);
                    panicModal.classList.add('hidden');
                    panicModal.classList.remove('flex');
                    fetch(@json(url('/api/dashboard')), { headers, credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(applyDashboard);
                    return;
                }
                    const m = Math.floor(left / 60);
                    const s = left % 60;
                    el.textContent = m + ':' + (s < 10 ? '0' : '') + s;
                }, 1000);
                if (window.gsap) gsap.from(panicModal.querySelector('.modal-glass'), { scale: 0.9, opacity: 0, duration: 0.35 });
            });
    }
    document.querySelectorAll('.js-btn-panic').forEach(function (el) {
        el.addEventListener('click', startPanicFlow);
    });
    document.getElementById('panic-close')?.addEventListener('click', function () {
        if (panicInterval) clearInterval(panicInterval);
        panicModal.classList.add('hidden');
        panicModal.classList.remove('flex');
    });

    document.getElementById('btn-save-limit')?.addEventListener('click', function () {
        const daily_limit = parseInt(document.getElementById('input-limit').value, 10);
        fetch(@json(url('/api/settings/limit')), {
            method: 'PATCH',
            headers,
            credentials: 'same-origin',
            body: JSON.stringify({ daily_limit })
        }).then(function (r) { return r.json(); }).then(applyDashboard).catch(function () {});
    });

    document.getElementById('btn-save-price')?.addEventListener('click', function () {
        const price_per_cigarette = parseFloat(document.getElementById('input-price').value);
        fetch(@json(url('/api/settings')), {
            method: 'PATCH',
            headers,
            credentials: 'same-origin',
            body: JSON.stringify({ price_per_cigarette })
        }).then(function (r) { return r.json(); }).then(applyDashboard).catch(function () {});
    });

    document.getElementById('btn-save-goal')?.addEventListener('click', function () {
        const savings_goal_key = document.getElementById('select-goal-key').value || null;
        const v = document.getElementById('input-goal-amount').value;
        const savings_goal_amount = v === '' ? null : parseFloat(v);
        fetch(@json(url('/api/settings')), {
            method: 'PATCH',
            headers,
            credentials: 'same-origin',
            body: JSON.stringify({ savings_goal_key, savings_goal_amount })
        }).then(function (r) { return r.json(); }).then(applyDashboard).catch(function () {});
    });

    document.getElementById('btn-save-gap-target')?.addEventListener('click', function () {
        const h = parseInt(document.getElementById('input-gap-hours').value, 10) || 0;
        const m = parseInt(document.getElementById('input-gap-mins').value, 10) || 0;
        const total = h * 60 + m;
        fetch(@json(url('/api/settings')), {
            method: 'PATCH',
            headers,
            credentials: 'same-origin',
            body: JSON.stringify({ target_gap_minutes: total > 0 ? total : 0 })
        }).then(function (r) { return r.json(); }).then(applyDashboard).catch(function () {});
    });

    document.getElementById('btn-start-plan')?.addEventListener('click', function () {
        const target_days = parseInt(document.getElementById('input-quit-days').value, 10);
        if (!target_days || target_days < 7) {
            showModal(@json(__('Enter at least 7 days to start a plan.')));
            return;
        }
        fetchDashboardJson(@json(url('/api/reduction-plan')), {
            method: 'POST',
            headers,
            credentials: 'same-origin',
            body: JSON.stringify({ target_days })
        }).then(applyDashboard).catch(function () {});
    });

    document.getElementById('btn-stop-plan')?.addEventListener('click', function () {
        fetchDashboardJson(@json(url('/api/reduction-plan')), {
            method: 'DELETE',
            headers,
            credentials: 'same-origin'
        }).then(applyDashboard).catch(function () {});
    });

    document.getElementById('toggle-quit')?.addEventListener('change', function () {
        fetch(@json(url('/api/settings')), {
            method: 'PATCH',
            headers,
            credentials: 'same-origin',
            body: JSON.stringify({ quit_mode: this.checked })
        }).then(function (r) { return r.json(); }).then(applyDashboard).catch(function () {});
    });

    setInterval(function () {
        if (!('Notification' in window) || Notification.permission !== 'granted') return;
        const hint = document.getElementById('el-reminder-hint');
        if (hint && hint.textContent) {
            maybeNotify('Smokly X', hint.textContent);
        }
    }, 45 * 60 * 1000);

    window.applyDashboard = applyDashboard;
    checkSmokeLockFromPayload({
        panic_locked_until: @json($d['panic_locked_until'] ?? null),
        focus_locked_until: @json($d['focus_locked_until'] ?? null),
        delay_locked_until: @json($d['delay_locked_until'] ?? null),
    });

    document.getElementById('section-calendar')?.addEventListener('click', function (e) {
        const btn = e.target.closest('button.cal-day-btn');
        if (btn && btn.getAttribute('title')) {
            showModal(btn.getAttribute('title'));
        }
    });

    const triggerItems = @json($tr['items']);

    const common = {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 1200, easing: 'easeOutQuart' },
        plugins: { legend: { display: false } }
    };

    const ctxT = document.getElementById('chartTriggers');
    const chartTriggers = new Chart(ctxT, {
        type: 'doughnut',
        data: {
            labels: triggerItems.map(function (x) { return x.label; }),
            datasets: [{
                data: triggerItems.map(function (x) { return x.count; }),
                backgroundColor: ['#C8613A', '#5F7A5C', '#D99A3E', '#5E544E', '#E2A68C'], borderColor: '#FFFFFF', borderWidth: 2
            }]
        },
        options: { responsive: true, maintainAspectRatio: false, animation: { duration: 1000 }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, padding: 14 } } } }
    });

    chartTriggers.update();

    const ctxGap = document.getElementById('chartGapToday');
    if (ctxGap && typeof Chart !== 'undefined') {
        chartGapToday = new Chart(ctxGap, {
            type: 'line',
            data: {
                labels: @json($gt['chart_labels'] ?? []),
                datasets: [{
                    label: @json(__('Gap (min)')),
                    data: @json($gt['chart_gaps_minutes'] ?? []),
                    borderColor: '#D58260',
                    backgroundColor: 'rgba(213, 130, 96, 0.14)',
                    fill: true,
                    tension: 0.35,
                    borderWidth: 2
                }]
            },
            options: { ...common, scales: { x: { grid: { display: false } }, y: { beginAtZero: true } } }
        });
        chartGapToday.update();
    }

    applyGapTracker(@json($d));
})();
</script>
@endpush
