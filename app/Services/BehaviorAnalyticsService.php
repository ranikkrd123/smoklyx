<?php

namespace App\Services;

use App\Models\CigaretteEvent;
use App\Models\ReductionPlan;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class BehaviorAnalyticsService
{
    public function __construct(
        protected CigaretteStatsService $stats
    ) {}

    /** @return array{hours: array<int, int>, peak_hour: ?int, peak_label: string} */
    public function hourlyDistribution(User $user, int $days = 30): array
    {
        $since = now()->subDays($days)->startOfDay();
        $rows = CigaretteEvent::query()
            ->where('user_id', $user->id)
            ->where('logged_at', '>=', $since)
            ->get(['logged_at']);

        $hours = array_fill(0, 24, 0);
        foreach ($rows as $row) {
            $h = (int) $row->logged_at->format('G');
            $hours[$h]++;
        }

        $peakHour = null;
        $max = 0;
        foreach ($hours as $h => $c) {
            if ($c > $max) {
                $max = $c;
                $peakHour = $h;
            }
        }

        $peakLabel = $max === 0
            ? __('Not enough timed data yet')
            : __('Most cigarettes around :time', ['time' => $this->formatHourLabel($peakHour)]);

        return [
            'hours' => $hours,
            'peak_hour' => $peakHour,
            'peak_label' => $peakLabel,
        ];
    }

    protected function formatHourLabel(int $hour): string
    {
        $dt = Carbon::createFromTime($hour, 0);

        return $dt->format('g A');
    }

    /** @return array{items: array<int, array{key: string, label: string, pct: float}>, top_label: string} */
    public function triggerBreakdown(User $user, int $days = 30): array
    {
        $since = now()->subDays($days)->startOfDay();
        $counts = CigaretteEvent::query()
            ->where('user_id', $user->id)
            ->where('logged_at', '>=', $since)
            ->selectRaw('trigger_type, COUNT(*) as c')
            ->groupBy('trigger_type')
            ->pluck('c', 'trigger_type');

        $total = max(1, (int) $counts->sum());
        $labels = [
            'stress' => __('Stress'),
            'boredom' => __('Boredom'),
            'after_food' => __('After food'),
            'social' => __('Social'),
            'habit' => __('Habit'),
        ];

        $items = [];
        foreach ($labels as $key => $label) {
            $n = (int) ($counts[$key] ?? 0);
            $items[] = [
                'key' => $key,
                'label' => $label,
                'pct' => round($n / $total * 100, 1),
                'count' => $n,
            ];
        }

        $topKey = $counts->isEmpty() ? null : $counts->sortDesc()->keys()->first();
        $topLabel = $topKey
            ? __('Most common trigger: :name', ['name' => $labels[$topKey] ?? $topKey])
            : __('Log smokes with triggers to see patterns');

        return ['items' => $items, 'top_label' => $topLabel];
    }

    /** @return array<int, array{date: string, day: int, count: int, status: string, is_today: bool}> */
    public function calendarMonth(User $user, Carbon $month, int $dailyLimit): array
    {
        $start = $month->copy()->startOfMonth();
        $end = $month->copy()->endOfMonth();

        $logs = $this->stats->logsBetween($user, $start, $end);

        $days = [];
        for ($d = $start->copy(); $d->lte($end); $d->addDay()) {
            $key = $d->toDateString();
            $count = (int) ($logs[$key] ?? 0);
            $status = 'green';
            if ($dailyLimit > 0) {
                if ($count > $dailyLimit) {
                    $status = 'red';
                } elseif ($count >= (int) ceil($dailyLimit * 0.7)) {
                    $status = 'yellow';
                }
            }
            $days[] = [
                'date' => $key,
                'day' => (int) $d->format('j'),
                'count' => $count,
                'status' => $status,
                'is_today' => $d->isToday(),
            ];
        }

        return $days;
    }

    public function minutesSinceLastSmoke(User $user): ?int
    {
        $last = CigaretteEvent::query()
            ->where('user_id', $user->id)
            ->max('logged_at');
        if (! $last) {
            return null;
        }

        return (int) Carbon::parse($last)->diffInMinutes(now());
    }

    /**
     * @return array{milestone: string, next_label: ?string, progress_pct: float, body_line: string}
     */
    public function recoveryProgress(?int $minutesSince): array
    {
        $milestones = [
            ['min' => 20, 'label' => __('Heart rate returning toward normal')],
            ['min' => 60 * 12, 'label' => __('Circulation improves')],
            ['min' => 24 * 60, 'label' => __('CO level normalizing')],
            ['min' => 48 * 60, 'label' => __('Nerve endings regrow')],
            ['min' => 365 * 24 * 60, 'label' => __('Heart disease risk drops')],
        ];

        if ($minutesSince === null) {
            return [
                'milestone' => __('Start your recovery — every minute counts 💚'),
                'next_label' => $milestones[0]['label'],
                'progress_pct' => 0,
                'body_line' => __('Your body is recovering 💚'),
            ];
        }

        $achieved = null;
        $next = null;
        foreach ($milestones as $i => $m) {
            if ($minutesSince >= $m['min']) {
                $achieved = $m;
            } else {
                $next = $m;
                break;
            }
        }

        $progressPct = 0.0;
        if ($next) {
            $prevMin = $achieved['min'] ?? 0;
            $span = max(1, $next['min'] - $prevMin);
            $progressPct = min(100, ($minutesSince - $prevMin) / $span * 100);
        } else {
            $progressPct = 100;
        }

        return [
            'milestone' => $achieved
                ? __('Reached: :label', ['label' => $achieved['label']])
                : __('Early recovery phase 💚'),
            'next_label' => $next['label'] ?? null,
            'progress_pct' => round($progressPct, 1),
            'body_line' => __('Your body is recovering 💚'),
        ];
    }

    /** @return array{month_projection: int, reduce_hint: string} */
    public function predictions(User $user): array
    {
        $now = now();
        $monthTotal = $this->stats->totalForRange($user, $now->copy()->startOfMonth(), $now->copy()->endOfMonth());
        $dayOfMonth = max(1, (int) $now->format('j'));
        $dim = (int) $now->daysInMonth;
        $projection = (int) round($monthTotal / $dayOfMonth * $dim);

        $series = $this->stats->lastSevenDaysSeries($user);
        $avg7 = $series->avg('count') ?: 0;
        $prevStart = today()->subDays(13);
        $prevEnd = today()->subDays(7);
        $prevTotal = $this->stats->totalForRange($user, $prevStart, $prevEnd);
        $prevAvg = $prevTotal / 7;

        $reduceHint = __('Track more days to see reduction tips');
        if ($avg7 > 0 && $prevAvg > 0) {
            if ($avg7 < $prevAvg * 0.95) {
                $reduceHint = __('👏 You are smoking less than the week before — keep the trend.');
            } else {
                $target = max(0, (int) round($avg7 * 0.85));
                $reduceHint = __('At this pace you could aim near :n / day in two weeks with small steps.', ['n' => $target]);
            }
        }

        return [
            'month_projection' => $projection,
            'reduce_hint' => $reduceHint,
            'month_projection_line' => __('At this rate, you may reach about :n cigarettes this month.', ['n' => $projection]),
        ];
    }

    public function averageLast7Days(User $user): float
    {
        return (float) ($this->stats->lastSevenDaysSeries($user)->avg('count') ?? 0);
    }

    public function averagePrev7Days(User $user): float
    {
        $start = today()->subDays(13);
        $end = today()->subDays(7);

        return round($this->stats->totalForRange($user, $start, $end) / 7, 2);
    }

    /** @return array<string, mixed> */
    public function activeReductionPayload(User $user, ReductionPlan $plan, int $todayCount): array
    {
        if (! $plan->is_active) {
            return ['active' => false, 'completed' => false];
        }

        $startDay = $plan->started_on->copy()->startOfDay();
        $todayDay = today()->startOfDay();

        // Signed day offset avoids "plan not started" nulls from timezone / date-cast edge cases.
        $dayNum = max(1, (int) $startDay->diffInDays($todayDay) + 1);

        if ($dayNum > $plan->target_days) {
            return [
                'active' => false,
                'completed' => true,
                'message' => __('Plan finished — set a new goal if you like.'),
            ];
        }

        $baseline = max(1, $plan->baseline_count);
        $target = (int) max(0, round($baseline * ($plan->target_days - $dayNum + 1) / $plan->target_days));

        return [
            'active' => true,
            'day' => $dayNum,
            'target_days' => $plan->target_days,
            'today_target' => $target,
            'today_actual' => $todayCount,
            'on_track' => $todayCount <= $target,
            'compare_line' => __('Target today: :t — you logged :a', ['t' => $target, 'a' => $todayCount]),
        ];
    }

    public function yearlySavingsIfQuit(float $pricePerCig, float $cigsPerDay): float
    {
        return round($pricePerCig * $cigsPerDay * 365, 2);
    }

    /** @param  array{key: ?string, amount: ?float}  $goal */
    public function savingsGoalProgress(float $savedAmount, ?string $key, ?float $goalAmount): array
    {
        $icons = [
            'headphones' => '🎧',
            'phone' => '📱',
            'bike' => '🏍️',
            'trip' => '✈️',
        ];
        $labels = [
            'headphones' => __('Headphones'),
            'phone' => __('Phone'),
            'bike' => __('Bike'),
            'trip' => __('Trip'),
        ];

        if (! $key || ! $goalAmount || $goalAmount <= 0) {
            return [
                'active' => false,
                'label' => null,
                'icon' => null,
                'progress_pct' => 0,
            ];
        }

        $pct = min(100, round($savedAmount / $goalAmount * 100, 1));

        return [
            'active' => true,
            'label' => $labels[$key] ?? $key,
            'icon' => $icons[$key] ?? '⭐',
            'progress_pct' => $pct,
            'amount' => (float) $goalAmount,
            'saved' => $savedAmount,
        ];
    }
}
