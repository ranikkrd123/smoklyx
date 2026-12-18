<?php

namespace App\Services;

use App\Models\CigaretteEvent;
use App\Models\HabitChallenge;
use App\Models\HabitDailyScore;
use App\Models\HabitGoal;
use App\Models\Mood;
use App\Models\Reflection;
use App\Models\StreakFreezeDay;
use App\Models\User;
use App\Models\UserSetting;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class HabitControlService
{
    public function __construct(
        protected CigaretteStatsService $stats,
        protected BehaviorAnalyticsService $behavior
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function dashboardPayload(User $user, UserSetting $settings): array
    {
        $limit = (int) ($settings->daily_limit ?? 20);
        $today = $this->stats->todayCount($user);
        $streakRaw = $this->stats->streakUnderLimit($user, $limit);
        $streakFrozen = $this->stats->streakUnderLimitWithFreezes($user, $limit);

        $scoreData = $this->syncTodayScore($user, $settings);
        $history = $this->scoreHistory($user, 7);

        $relapse = $this->relapseWarning($user, $today);
        $risk = $this->healthRiskMeter($user, $today, $limit);
        $microGoal = $this->suggestedMicroGoal($user, $settings, $today);
        $challenges = $this->challengesPayload($user, $limit);
        $activeGoals = HabitGoal::query()
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->orderByDesc('id')
            ->limit(3)
            ->get(['id', 'goal', 'status']);

        $reflectionToday = Reflection::query()
            ->where('user_id', $user->id)
            ->whereDate('reflection_date', today())
            ->exists();

        $freezeEligible = $limit > 0
            && $today > $limit
            && ($settings->streak_freezes_balance ?? 0) > 0
            && ! StreakFreezeDay::query()
                ->where('user_id', $user->id)
                ->whereDate('frozen_date', today())
                ->exists();

        $savingsExtras = $this->rewardTierHints((float) ($settings->price_per_cigarette ?? 15), $today);

        return [
            'control_score' => $scoreData['score'],
            'control_score_max' => 100,
            'control_score_bar_class' => $scoreData['bar_class'],
            'control_score_breakdown' => $scoreData['breakdown'],
            'score_history' => $history,
            'relapse_warning' => $relapse['show'] ? $relapse['message'] : null,
            'health_risk' => $risk,
            'micro_goal' => $microGoal,
            'streak_display' => $streakFrozen,
            'streak_raw' => $streakRaw,
            'streak_freezes_balance' => (int) ($settings->streak_freezes_balance ?? 0),
            'streak_freeze_eligible' => $freezeEligible,
            'reflection_submitted_today' => $reflectionToday,
            'goals_active' => $activeGoals->map(fn ($g) => [
                'id' => $g->id,
                'goal' => $g->goal,
                'status' => $g->status,
            ])->all(),
            'challenges' => $challenges,
            'reward_tiers' => $savingsExtras,
        ];
    }

    /**
     * @return array{score: int, bar_class: string, breakdown: array<string, int>}
     */
    public function syncTodayScore(User $user, UserSetting $settings): array
    {
        $limit = (int) ($settings->daily_limit ?? 20);
        $today = $this->stats->todayCount($user);

        $avgGapToday = (float) (CigaretteEvent::query()
            ->where('user_id', $user->id)
            ->whereDate('logged_at', today())
            ->whereNotNull('gap_seconds')
            ->avg('gap_seconds') ?? 0);

        $eventsToday = CigaretteEvent::query()
            ->where('user_id', $user->id)
            ->whereDate('logged_at', today())
            ->count();

        $underPts = ($limit > 0 && $today <= $limit) ? 10 : 0;
        $overPts = ($limit > 0 && $today > $limit) ? -5 : 0;
        $gapPts = ($eventsToday >= 2 && $avgGapToday >= 30 * 60) ? 5 : 0;

        $yesterdayScore = HabitDailyScore::query()
            ->where('user_id', $user->id)
            ->where('score_date', today()->subDay())
            ->value('score');

        $base = $yesterdayScore !== null ? (int) $yesterdayScore : 72;
        $score = max(0, min(100, $base + $underPts + $overPts + $gapPts));

        $breakdown = [
            'under_limit_pts' => $underPts,
            'over_limit_pts' => $overPts,
            'good_gap_pts' => $gapPts,
            'carried' => $base,
        ];

        HabitDailyScore::query()->updateOrCreate(
            ['user_id' => $user->id, 'score_date' => today()->toDateString()],
            ['score' => $score, 'breakdown' => $breakdown]
        );

        $barClass = 'safe';
        if ($score < 45) {
            $barClass = 'danger';
        } elseif ($score < 70) {
            $barClass = 'warning';
        }

        return ['score' => $score, 'bar_class' => $barClass, 'breakdown' => $breakdown];
    }

    /** @return array<int, array{date: string, score: int}> */
    public function scoreHistory(User $user, int $days): array
    {
        $start = today()->subDays($days - 1);
        $rows = HabitDailyScore::query()
            ->where('user_id', $user->id)
            ->whereBetween('score_date', [$start->toDateString(), today()->toDateString()])
            ->orderBy('score_date')
            ->get(['score_date', 'score']);

        $byDate = $rows->keyBy(fn ($r) => $r->score_date->toDateString());

        $out = [];
        for ($d = $start->copy(); $d->lte(today()); $d->addDay()) {
            $key = $d->toDateString();
            $out[] = [
                'date' => $key,
                'score' => (int) ($byDate[$key]->score ?? 0),
            ];
        }

        return $out;
    }

    /** @return array{show: bool, message: ?string} */
    public function relapseWarning(User $user, int $today): array
    {
        $counts = [];
        for ($i = 1; $i <= 3; $i++) {
            $counts[] = $this->stats->logForDate($user, today()->subDays($i))?->count ?? 0;
        }
        $avg = array_sum($counts) / max(1, count($counts));
        if ($avg < 0.5) {
            return ['show' => false, 'message' => null];
        }
        if ($today > $avg && $today > $avg * 1.1 && $today > $avg + 0.5) {
            return [
                'show' => true,
                'message' => __('⚠️ You\'re slipping back — today is above your recent average. Pause and reset.'),
            ];
        }

        return ['show' => false, 'message' => null];
    }

    /**
     * @return array{level: string, label: string, pct: float}
     */
    public function healthRiskMeter(User $user, int $today, int $limit): array
    {
        $avg7 = $this->behavior->averageLast7Days($user);
        $prev7 = $this->behavior->averagePrev7Days($user);
        $ratio = $limit > 0 ? $today / $limit : 0;
        $trendUp = $prev7 > 0 && $avg7 > $prev7 * 1.08;

        $pct = min(100, $ratio * 55 + ($trendUp ? 25 : 0) + min(30, $avg7 * 3));
        $level = 'low';
        $label = __('Low');
        if ($pct >= 72 || ($limit > 0 && $today > $limit)) {
            $level = 'high';
            $label = __('High');
        } elseif ($pct >= 42) {
            $level = 'medium';
            $label = __('Medium');
        }

        return ['level' => $level, 'label' => $label, 'pct' => round($pct, 1)];
    }

    /** @return array{text: string, kind: string} */
    public function suggestedMicroGoal(User $user, UserSetting $settings, int $today): array
    {
        $yesterday = $this->stats->logForDate($user, today()->subDay())?->count ?? 0;
        if ($yesterday > 0) {
            return [
                'text' => __('Smoke 1 less than yesterday (:y → aim :n)', ['y' => $yesterday, 'n' => max(0, $yesterday - 1)]),
                'kind' => 'reduce_one',
            ];
        }

        $tg = $settings->target_gap_minutes;
        if ($tg && $tg > 0) {
            return [
                'text' => __('Wait :m min more between cigarettes today', ['m' => $tg + 30]),
                'kind' => 'gap_wait',
            ];
        }

        return [
            'text' => __('Log honestly and take one mindful pause before the next urge'),
            'kind' => 'mindful',
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function challengesPayload(User $user, int $limit): array
    {
        $active = HabitChallenge::query()
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->get();

        $defs = [
            HabitChallenge::KEY_WEEK_CONTROL => [
                'label' => __('7-day control challenge'),
                'target_days' => 7,
                'description' => __('Stay at or under your limit for 7 days in a row.'),
            ],
            HabitChallenge::KEY_MONTH_QUIT => [
                'label' => __('30-day quit challenge'),
                'target_days' => 30,
                'description' => __('Zero cigarettes for 30 days — you can do this.'),
            ],
        ];

        $out = [];
        foreach ($defs as $key => $meta) {
            $row = $active->firstWhere('challenge_key', $key);
            $progress = 0;
            $started = false;
            if ($row) {
                $started = true;
                $progress = $key === HabitChallenge::KEY_MONTH_QUIT
                    ? $this->monthQuitProgress($user, $row->started_on)
                    : $this->consecutiveUnderProgress($user, $row->started_on, $limit);
            }
            $target = (int) $meta['target_days'];
            $out[] = [
                'key' => $key,
                'label' => $meta['label'],
                'description' => $meta['description'],
                'started' => $started,
                'progress' => $progress,
                'target' => $target,
                'pct' => $target > 0 ? round(min(100, $progress / $target * 100), 1) : 0,
            ];
        }

        return $out;
    }

    public function consecutiveUnderProgress(User $user, Carbon $startedOn, int $limit): int
    {
        $days = 0;
        for ($d = $startedOn->copy()->startOfDay(); $d->lte(today()); $d->addDay()) {
            $c = $this->stats->logForDate($user, $d)?->count ?? 0;
            if ($limit <= 0) {
                break;
            }
            if ($c <= $limit) {
                $days++;
            } else {
                break;
            }
        }

        return $days;
    }

    public function monthQuitProgress(User $user, Carbon $startedOn): int
    {
        $days = 0;
        for ($d = $startedOn->copy()->startOfDay(); $d->lte(today()); $d->addDay()) {
            $c = $this->stats->logForDate($user, $d)?->count ?? 0;
            if ($c === 0) {
                $days++;
            } else {
                break;
            }
        }

        return $days;
    }

    /**
     * @return array<int, array{icon: string, label: string, price: float, progress_pct: float}>
     */
    public function rewardTierHints(float $pricePerCig, int $today): array
    {
        $savedToday = round($today * $pricePerCig, 2);
        $tiers = [
            ['icon' => '🎧', 'label' => __('Headphones'), 'price' => 2500],
            ['icon' => '📱', 'label' => __('Phone'), 'price' => 15000],
            ['icon' => '✈️', 'label' => __('Trip'), 'price' => 50000],
        ];
        $out = [];
        foreach ($tiers as $t) {
            $out[] = [
                'icon' => $t['icon'],
                'label' => $t['label'],
                'price' => $t['price'],
                'progress_pct' => round(min(100, $savedToday / $t['price'] * 100), 1),
            ];
        }

        return $out;
    }

    public function storeReflection(User $user, ?string $feeling, ?string $note): Reflection
    {
        $todayCount = $this->stats->todayCount($user);

        return DB::transaction(function () use ($user, $feeling, $note, $todayCount) {
            $r = Reflection::query()->updateOrCreate(
                [
                    'user_id' => $user->id,
                    'reflection_date' => today()->toDateString(),
                ],
                [
                    'feeling' => $feeling,
                    'note' => $note,
                    'cigarettes_count' => $todayCount,
                ]
            );

            if ($feeling) {
                Mood::query()->create([
                    'user_id' => $user->id,
                    'type' => 'reflection:'.$feeling,
                    'for_date' => today()->toDateString(),
                ]);
            }

            return $r;
        });
    }

    /**
     * @return array{ok: bool, message: string}
     */
    public function useStreakFreeze(User $user, UserSetting $settings, int $limit): array
    {
        $today = $this->stats->todayCount($user);
        if ($limit <= 0 || $today <= $limit) {
            return ['ok' => false, 'message' => __('Streak freeze is only needed after going over your limit.')];
        }
        if (($settings->streak_freezes_balance ?? 0) < 1) {
            return ['ok' => false, 'message' => __('No streak freezes left.')];
        }
        if (StreakFreezeDay::query()->where('user_id', $user->id)->whereDate('frozen_date', today())->exists()) {
            return ['ok' => false, 'message' => __('You already used a freeze today.')];
        }

        StreakFreezeDay::query()->create([
            'user_id' => $user->id,
            'frozen_date' => today()->toDateString(),
        ]);
        $settings->decrement('streak_freezes_balance');

        return ['ok' => true, 'message' => __('Freeze applied — your streak is protected for today ❄️')];
    }

    public function engageFocus(User $user, UserSetting $settings, int $minutes): void
    {
        $until = now()->addMinutes(max(5, min(180, $minutes)));
        $settings->update(['focus_locked_until' => $until]);
    }

    /**
     * @return array{ok: bool, message: string}
     */
    public function startChallenge(User $user, string $key): array
    {
        if (! in_array($key, [HabitChallenge::KEY_WEEK_CONTROL, HabitChallenge::KEY_MONTH_QUIT], true)) {
            return ['ok' => false, 'message' => __('Unknown challenge.')];
        }

        $exists = HabitChallenge::query()
            ->where('user_id', $user->id)
            ->where('challenge_key', $key)
            ->where('status', 'active')
            ->exists();
        if ($exists) {
            return ['ok' => false, 'message' => __('Challenge already active.')];
        }

        HabitChallenge::query()->create([
            'user_id' => $user->id,
            'challenge_key' => $key,
            'started_on' => today()->toDateString(),
            'status' => 'active',
        ]);

        return ['ok' => true, 'message' => __('Challenge started!')];
    }

    public function adoptMicroGoal(User $user, string $text): HabitGoal
    {
        return HabitGoal::query()->create([
            'user_id' => $user->id,
            'goal' => $text,
            'status' => 'active',
            'target_date' => today()->toDateString(),
        ]);
    }

    public function completeGoal(User $user, int $goalId): bool
    {
        $g = HabitGoal::query()->where('user_id', $user->id)->whereKey($goalId)->first();
        if (! $g) {
            return false;
        }
        $g->update(['status' => 'completed']);

        return true;
    }

    /**
     * @return array{reply: string}
     */
    public function coachReply(string $message): array
    {
        $m = mb_strtolower($message);
        if (str_contains($m, 'quit') || str_contains($m, 'stop')) {
            return ['reply' => __('Every urge is temporary. Try craving mode, breathe for 60 seconds, and delay by 10 minutes — you are rewiring your habit.')];
        }
        if (str_contains($m, 'stress')) {
            return ['reply' => __('Stress triggers are common. Name the feeling, take four slow breaths, and move your body for 2 minutes before deciding.')];
        }
        if (str_contains($m, 'fail') || str_contains($m, 'slip')) {
            return ['reply' => __('A slip is data, not defeat. Log it honestly, use a streak freeze if you need protection, and make the next gap a little longer.')];
        }

        return ['reply' => __('You are building awareness — that is the real win. Use the control score, micro goals, and reflection to stay on track.')];
    }
}
