<?php

namespace App\Services;

use App\Models\CigaretteEvent;
use App\Models\HabitReviewSnapshot;
use App\Models\PersonalQuitGoal;
use App\Models\User;
use App\Models\UserSetting;
use Carbon\Carbon;

class NextGenInsightService
{
    public function __construct(
        protected BehaviorAnalyticsService $behavior,
        protected CigaretteStatsService $stats
    ) {}

    public function personalGoalLine(User $user): ?string
    {
        $row = PersonalQuitGoal::query()->where('user_id', $user->id)->first();

        return $row?->body;
    }

    /**
     * @return array{habit_type: string, habit_label: string, suggestion: string, peak_label: string}
     */
    public function habitDna(User $user, UserSetting $settings): array
    {
        $hourly = $this->behavior->hourlyDistribution($user, 30);
        $triggers = $this->behavior->triggerBreakdown($user, 30);
        $peakH = $hourly['peak_hour'];
        $items = collect($triggers['items'] ?? []);
        $top = $items->sortByDesc('pct')->first();

        $nightHeavy = $peakH !== null && ($peakH >= 22 || $peakH <= 5);

        $type = 'habit';
        $label = __('Habit Smoker');

        if ($nightHeavy) {
            $type = 'night';
            $label = __('Night Smoker');
        } elseif ($top && $top['key'] === 'stress' && ($top['pct'] ?? 0) >= 30) {
            $type = 'stress';
            $label = __('Stress Smoker');
        } elseif ($top && $top['key'] === 'social' && ($top['pct'] ?? 0) >= 28) {
            $type = 'social';
            $label = __('Social Smoker');
        }

        $suggestion = $this->suggestionFor($type, $hourly['peak_label'] ?? '', $triggers['top_label'] ?? '');

        return [
            'habit_type' => $type,
            'habit_label' => $label,
            'suggestion' => $suggestion,
            'peak_label' => $hourly['peak_label'] ?? '',
        ];
    }

    protected function suggestionFor(string $type, string $peakLabel, string $triggerTop): string
    {
        return match ($type) {
            'night' => __('You smoke more at night. Try reducing after dinner and use a 10-minute delay.'),
            'stress' => __('Stress shows up in your logs. Name the feeling, breathe, then delay before lighting up.'),
            'social' => __('Social settings nudge you. Plan a non-smoke cue or step outside without a cigarette.'),
            default => __('Routine triggers dominate — small delays after meals and breaks stack into control.'),
        };
    }

    /**
     * @return array{monthly_cigs: int, life_minutes_lost: int, money_month: float, line: string}
     */
    public function futureProjection(User $user, UserSetting $settings): array
    {
        $avg7 = $this->behavior->averageLast7Days($user);
        $today = $this->stats->todayCount($user);
        $perDay = $avg7 > 0 ? $avg7 : max(1, $today);
        $monthly = (int) round($perDay * 30);
        $lifeMin = $monthly * 11;
        $price = (float) ($settings->price_per_cigarette ?? 15);
        $money = round($monthly * $price, 2);
        $line = __('If you continue like this: about :cigs cigarettes/month, ~:life min life impact, ₹:money spent.', [
            'cigs' => $monthly,
            'life' => $lifeMin,
            'money' => number_format($money, 0),
        ]);

        return [
            'monthly_cigs' => $monthly,
            'life_minutes_lost' => $lifeMin,
            'money_month' => $money,
            'line' => $line,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function weeklyReview(User $user, int $limit): array
    {
        $weekStart = now()->startOfWeek(Carbon::MONDAY)->toDateString();
        $snap = HabitReviewSnapshot::query()
            ->where('user_id', $user->id)
            ->where('week_start', $weekStart)
            ->first();

        if ($snap) {
            $data = json_decode($snap->summary_json, true);

            return is_array($data) ? $data : $this->buildWeeklyReviewData($user, $limit, $weekStart);
        }

        $data = $this->buildWeeklyReviewData($user, $limit, $weekStart);
        HabitReviewSnapshot::query()->updateOrCreate(
            ['user_id' => $user->id, 'week_start' => $weekStart],
            ['summary_json' => json_encode($data)]
        );

        return $data;
    }

    /**
     * @return array<string, mixed>
     */
    protected function buildWeeklyReviewData(User $user, int $limit, string $weekStart): array
    {
        $start = Carbon::parse($weekStart)->startOfDay();
        $end = $start->copy()->endOfWeek(Carbon::SUNDAY);
        $prevStart = $start->copy()->subWeek();
        $prevEnd = $end->copy()->subWeek();

        $thisWeek = $this->stats->totalForRange($user, $start, $end);
        $lastWeek = $this->stats->totalForRange($user, $prevStart, $prevEnd);

        $delta = $thisWeek - $lastWeek;
        $arrow = $delta < 0 ? '↓' : ($delta > 0 ? '↑' : '→');
        $improvePct = $lastWeek > 0
            ? round((1 - $thisWeek / max(1, $lastWeek)) * 100, 1)
            : ($thisWeek === 0 ? 0.0 : 0.0);

        $bestDay = $this->bestDayInRange($user, $start, $end, $limit);
        $changeWord = $delta === 0
            ? __('same as last week')
            : ($delta < 0 ? __('down from last week') : __('up from last week'));

        return [
            'week_cigarettes' => $thisWeek,
            'prev_week_cigarettes' => $lastWeek,
            'trend_arrow' => $arrow,
            'improvement_pct' => $improvePct,
            'best_day' => $bestDay,
            'summary_line' => __('Weekly review: :c1 cigarettes :change (:arrow). Roughly :pct% toward smoking less vs last week. Best day: :best.', [
                'c1' => $thisWeek,
                'change' => $changeWord,
                'arrow' => $arrow,
                'pct' => abs($improvePct),
                'best' => $bestDay['label'] ?? '—',
            ]),
        ];
    }

    /**
     * @return array{date: string, label: string, count: int}
     */
    protected function bestDayInRange(User $user, Carbon $start, Carbon $end, int $limit): array
    {
        $logs = $this->stats->logsBetween($user, $start, $end);
        $bestDate = null;
        $bestCount = PHP_INT_MAX;
        foreach ($logs as $date => $count) {
            $c = (int) $count;
            if ($c < $bestCount) {
                $bestCount = $c;
                $bestDate = $date;
            }
        }
        if ($bestDate === null) {
            return ['date' => '', 'label' => __('No logs yet'), 'count' => 0];
        }

        return [
            'date' => $bestDate,
            'label' => Carbon::parse($bestDate)->translatedFormat('D j M'),
            'count' => $bestCount,
        ];
    }
}
