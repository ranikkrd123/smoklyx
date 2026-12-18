<?php

namespace App\Services;

use App\Models\CigaretteLog;
use App\Models\StreakFreezeDay;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class CigaretteStatsService
{
    public const MINUTES_PER_CIGARETTE = 11;

    public function todayCount(User $user): int
    {
        $log = $this->logForDate($user, today());

        return $log?->count ?? 0;
    }

    public function logForDate(User $user, Carbon $date): ?CigaretteLog
    {
        return CigaretteLog::query()
            ->where('user_id', $user->id)
            ->whereDate('date', $date->toDateString())
            ->first();
    }

    /** @return Collection<int, array{date: string, count: int}> */
    public function lastSevenDaysSeries(User $user): Collection
    {
        $start = today()->subDays(6);

        $logs = CigaretteLog::query()
            ->where('user_id', $user->id)
            ->whereBetween('date', [$start->toDateString(), today()->toDateString()])
            ->orderBy('date')
            ->get()
            ->keyBy(fn (CigaretteLog $l) => $l->date->toDateString());

        $out = collect();
        for ($d = $start->copy(); $d->lte(today()); $d->addDay()) {
            $key = $d->toDateString();
            $out->push([
                'date' => $key,
                'count' => (int) ($logs[$key]->count ?? 0),
            ]);
        }

        return $out;
    }

    /** Current week Mon–Sun totals per day label */
    public function weeklyComparison(User $user): array
    {
        $start = today()->startOfWeek();
        $end = today()->endOfWeek();

        $logs = CigaretteLog::query()
            ->where('user_id', $user->id)
            ->whereBetween('date', [$start->toDateString(), $end->toDateString()])
            ->get()
            ->keyBy(fn (CigaretteLog $l) => $l->date->toDateString());

        $labels = [];
        $data = [];
        for ($d = $start->copy(); $d->lte($end); $d->addDay()) {
            $labels[] = $d->format('D');
            $key = $d->toDateString();
            $data[] = (int) ($logs[$key]->count ?? 0);
        }

        return ['labels' => $labels, 'data' => $data];
    }

    public function totalForRange(User $user, Carbon $from, Carbon $to): int
    {
        return (int) CigaretteLog::query()
            ->where('user_id', $user->id)
            ->whereBetween('date', [$from->toDateString(), $to->toDateString()])
            ->sum('count');
    }

    public function lifeLostBreakdown(int $cigarettes): array
    {
        $minutes = $cigarettes * self::MINUTES_PER_CIGARETTE;
        $hours = $minutes / 60;
        $days = $hours / 24;

        return [
            'minutes' => $minutes,
            'hours' => round($hours, 2),
            'days' => round($days, 4),
        ];
    }

    /** Consecutive calendar days (ending today) where count > daily_limit */
    public function consecutiveOverLimitDays(User $user, int $dailyLimit): int
    {
        if ($dailyLimit < 1) {
            return 0;
        }

        $streak = 0;
        for ($i = 0; $i < 365; $i++) {
            $d = today()->subDays($i);
            $count = $this->logForDate($user, $d)?->count ?? 0;
            if ($count > $dailyLimit) {
                $streak++;
            } else {
                break;
            }
        }

        return $streak;
    }

    /** Days in a row (ending today) where count <= daily_limit and at least one day logged or today */
    public function streakUnderLimit(User $user, int $dailyLimit): int
    {
        $streak = 0;
        for ($i = 0; $i < 365; $i++) {
            $d = today()->subDays($i);
            $count = $this->logForDate($user, $d)?->count ?? 0;
            if ($count <= $dailyLimit) {
                $streak++;
            } else {
                break;
            }
        }

        return $streak;
    }

    /** Streak counting frozen days as “under limit” so a freeze can protect the chain */
    public function streakUnderLimitWithFreezes(User $user, int $dailyLimit): int
    {
        $frozenDates = StreakFreezeDay::query()
            ->where('user_id', $user->id)
            ->pluck('frozen_date')
            ->map(fn ($d) => $d instanceof Carbon ? $d->toDateString() : (string) $d)
            ->all();
        $frozenSet = array_flip($frozenDates);

        $streak = 0;
        for ($i = 0; $i < 365; $i++) {
            $d = today()->subDays($i);
            $key = $d->toDateString();
            if (isset($frozenSet[$key])) {
                $streak++;

                continue;
            }
            $count = $this->logForDate($user, $d)?->count ?? 0;
            if ($count <= $dailyLimit) {
                $streak++;
            } else {
                break;
            }
        }

        return $streak;
    }

    public function moneyForCount(int $count, float $pricePer): float
    {
        return round($count * $pricePer, 2);
    }

    /**
     * @return array<string, int> date string => count
     */
    public function logsBetween(User $user, Carbon $from, Carbon $to): array
    {
        return CigaretteLog::query()
            ->where('user_id', $user->id)
            ->whereBetween('date', [$from->toDateString(), $to->toDateString()])
            ->get()
            ->mapWithKeys(fn (CigaretteLog $l) => [$l->date->toDateString() => (int) $l->count])
            ->all();
    }
}
