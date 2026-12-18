<?php

namespace App\Services;

use App\Models\Achievement;
use App\Models\CigaretteLog;
use App\Models\User;

class AchievementService
{
    public function __construct(
        protected CigaretteStatsService $stats
    ) {}

    public function grant(User $user, string $badgeName): void
    {
        Achievement::query()->firstOrCreate(
            ['user_id' => $user->id, 'badge_name' => $badgeName]
        );
    }

    public function syncAfterSmoke(User $user, int $streakUnderLimit): void
    {
        if ($streakUnderLimit >= 1) {
            $this->grant($user, 'one_day_under');
        }
        if ($streakUnderLimit >= 7) {
            $this->grant($user, 'seven_streak');
        }
        if ($streakUnderLimit >= 30) {
            $this->grant($user, 'thirty_streak');
        }
    }

    public function syncOnDashboard(User $user, int $dailyLimit): void
    {
        $yesterday = today()->subDay();
        $yCount = $this->stats->logForDate($user, $yesterday)?->count ?? 0;
        if ($yCount === 0 && $user->created_at->lt($yesterday->copy()->endOfDay())) {
            $ever = CigaretteLog::query()
                ->where('user_id', $user->id)
                ->where('date', '<', $yesterday->toDateString())
                ->sum('count');
            if ($ever > 0) {
                $this->grant($user, 'smoke_free_day');
            }
        }
    }

    /**
     * @return array<int, array{name: string, label: string, lucide: string}>
     */
    public function badgesFor(User $user): array
    {
        $map = [
            'one_day_under' => ['label' => __('1 day under limit'), 'lucide' => 'target'],
            'seven_streak' => ['label' => __('7 day streak'), 'lucide' => 'calendar-check'],
            'thirty_streak' => ['label' => __('30 day streak'), 'lucide' => 'brain'],
            'smoke_free_day' => ['label' => __('Smoke-free day'), 'lucide' => 'flame'],
            'delay_streak_7' => ['label' => __('7 delay streak'), 'lucide' => 'shield-check'],
        ];

        return $user->achievements()
            ->orderBy('created_at')
            ->get()
            ->map(function (Achievement $a) use ($map) {
                $meta = $map[$a->badge_name] ?? ['label' => $a->badge_name, 'lucide' => 'award'];

                return [
                    'name' => $a->badge_name,
                    'label' => $meta['label'],
                    'lucide' => $meta['lucide'],
                ];
            })
            ->values()
            ->all();
    }

    /**
     * @return array<int, array{id: string, lucide: string, title: string, description: string, unlocked: bool}>
     */
    public function achievementGrid(User $user, float $avg7, float $prevAvg): array
    {
        $user->loadMissing('achievements');
        $earned = $user->achievements->keyBy('badge_name');

        $totalLogs = (int) CigaretteLog::query()->where('user_id', $user->id)->sum('count');

        $comeback = $prevAvg >= 0.25 && $avg7 < $prevAvg - 0.001;

        return [
            [
                'id' => 'first_step',
                'lucide' => 'flag',
                'title' => __('First Step'),
                'description' => __('Logged your first cigarette'),
                'unlocked' => $totalLogs > 0,
            ],
            [
                'id' => 'one_day_under',
                'lucide' => 'target',
                'title' => __('Control Beginner'),
                'description' => __('1 day under limit'),
                'unlocked' => $earned->has('one_day_under'),
            ],
            [
                'id' => 'seven_streak',
                'lucide' => 'calendar-check',
                'title' => __('Consistent'),
                'description' => __('7 days under limit'),
                'unlocked' => $earned->has('seven_streak'),
            ],
            [
                'id' => 'thirty_streak',
                'lucide' => 'brain',
                'title' => __('Strong Mind'),
                'description' => __('30 days streak'),
                'unlocked' => $earned->has('thirty_streak'),
            ],
            [
                'id' => 'smoke_free_day',
                'lucide' => 'flame',
                'title' => __('Smoke-Free Day'),
                'description' => __('0 cigarettes in a day'),
                'unlocked' => $earned->has('smoke_free_day'),
            ],
            [
                'id' => 'comeback',
                'lucide' => 'trending-up',
                'title' => __('Comeback'),
                'description' => __('Reduced from previous week'),
                'unlocked' => $comeback,
            ],
            [
                'id' => 'delay_streak_7',
                'lucide' => 'shield-check',
                'title' => __('Delay champion'),
                'description' => __('7 successful delays in a row'),
                'unlocked' => $earned->has('delay_streak_7'),
            ],
        ];
    }

    public function achievementMotivation(int $unlocked, int $total = 7): string
    {
        if ($unlocked <= 0) {
            return __('Keep going');
        }
        if ($unlocked <= 2) {
            return __('You\'re improving');
        }
        if ($unlocked < $total) {
            return __('Almost there');
        }

        return __('Incredible — all badges unlocked!');
    }
}
