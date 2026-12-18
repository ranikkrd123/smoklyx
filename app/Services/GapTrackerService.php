<?php

namespace App\Services;

use App\Models\CigaretteEvent;
use App\Models\User;
use App\Models\UserSetting;

class GapTrackerService
{
    /** @return array<string, mixed> */
    public function dashboardPayload(User $user, UserSetting $settings): array
    {
        $targetMin = $settings->target_gap_minutes !== null ? (int) $settings->target_gap_minutes : null;
        $targetSeconds = ($targetMin !== null && $targetMin > 0) ? $targetMin * 60 : null;

        $lastEvent = CigaretteEvent::query()
            ->where('user_id', $user->id)
            ->orderByDesc('logged_at')
            ->first();

        $lastSmokedAt = $lastEvent?->logged_at;
        $now = now();

        $todayStart = today()->startOfDay();
        $todayEvents = CigaretteEvent::query()
            ->where('user_id', $user->id)
            ->where('logged_at', '>=', $todayStart)
            ->orderBy('logged_at')
            ->get();

        $gapsToday = $todayEvents->pluck('gap_seconds')->filter(fn ($g) => $g !== null)->values();
        $lastGapSeconds = $lastEvent?->gap_seconds;
        $avgGapToday = $gapsToday->isNotEmpty() ? round($gapsToday->avg(), 1) : null;
        $longestGapToday = $gapsToday->isNotEmpty() ? (int) $gapsToday->max() : null;

        $trend = 'unknown';
        $trendMessage = '';
        if ($gapsToday->count() >= 2) {
            $lastG = (int) $gapsToday->last();
            $prevG = (int) $gapsToday[$gapsToday->count() - 2];
            if ($lastG > $prevG) {
                $trend = 'up';
                $trendMessage = __('🔥 You’re improving your control');
            } elseif ($lastG < $prevG) {
                $trend = 'down';
                $trendMessage = __('⚠️ Try to increase gap between cigarettes');
            } else {
                $trend = 'flat';
                $trendMessage = __('Steady rhythm — aim for longer pauses when you can.');
            }
        } elseif ($gapsToday->count() === 1) {
            $trendMessage = __('Log another smoke to see gap trends.');
        }

        $elapsedSince = $lastSmokedAt ? max(0, $lastSmokedAt->diffInSeconds($now)) : null;

        $controlPhase = 'none';
        $remainingToTarget = null;
        $controlProgressPct = 0.0;
        $funkyMessage = '';
        $barClass = 'safe';

        if ($lastSmokedAt === null) {
            $funkyMessage = __('Log a cigarette to start your gap timer — we’ll cheer you on between puffs!');
        } elseif ($targetSeconds === null || $targetSeconds < 1) {
            $funkyMessage = __('Set a cooldown target below — optional, but it makes the game way more fun.');
            $controlPhase = 'no_target';
        } else {
            $elapsed = (int) $elapsedSince;
            $controlProgressPct = round(min(100, ($elapsed / $targetSeconds) * 100), 1);

            if ($elapsed < $targetSeconds) {
                $remainingToTarget = $targetSeconds - $elapsed;
                if ($controlProgressPct >= 70) {
                    $controlPhase = 'close';
                    $funkyMessage = $this->pickFunkyClose();
                    $barClass = 'warning';
                } else {
                    $controlPhase = 'early';
                    $funkyMessage = $this->pickFunkyEarly($remainingToTarget);
                    $barClass = 'danger';
                }
            } else {
                $controlPhase = 'achieved';
                $funkyMessage = $this->pickFunkyAchieved();
                $barClass = 'safe';
                $controlProgressPct = 100;
            }
        }

        $chartLabels = [];
        $chartGapsMinutes = [];
        foreach ($todayEvents as $ev) {
            if ($ev->gap_seconds === null) {
                continue;
            }
            $chartLabels[] = $ev->logged_at->format('H:i');
            $chartGapsMinutes[] = round($ev->gap_seconds / 60, 2);
        }

        return [
            'last_smoked_at' => $lastSmokedAt?->toIso8601String(),
            'last_gap_seconds' => $lastGapSeconds,
            'last_gap_label' => $this->formatDurationLabel($lastGapSeconds),
            'avg_gap_seconds_today' => $avgGapToday,
            'avg_gap_label' => $this->formatDurationLabel($avgGapToday !== null ? (int) round($avgGapToday) : null),
            'longest_gap_seconds_today' => $longestGapToday,
            'longest_gap_label' => $this->formatDurationLabel($longestGapToday),
            'target_gap_minutes' => $targetMin,
            'elapsed_since_last_seconds' => $elapsedSince,
            'target_seconds' => $targetSeconds,
            'remaining_to_target_seconds' => $remainingToTarget,
            'control_phase' => $controlPhase,
            'control_progress_pct' => $controlProgressPct,
            'control_bar_class' => $barClass,
            'funky_message' => $funkyMessage,
            'trend' => $trend,
            'trend_message' => $trendMessage,
            'chart_labels' => $chartLabels,
            'chart_gaps_minutes' => $chartGapsMinutes,
        ];
    }

    public function formatDurationLabel(?int $seconds): string
    {
        if ($seconds === null || $seconds < 1) {
            return '—';
        }
        $h = intdiv($seconds, 3600);
        $m = intdiv($seconds % 3600, 60);
        if ($h > 0) {
            return $h.'h '.($m > 0 ? $m.'m' : '');
        }
        if ($m > 0) {
            return $m.'m';
        }

        return $seconds.'s';
    }

    private function formatRemaining(int $seconds): string
    {
        $m = intdiv($seconds, 60);
        $s = $seconds % 60;
        if ($m > 0) {
            return $m.'m '.($s > 0 ? $s.'s' : '');
        }

        return $s.'s';
    }

    private function pickFunkyEarly(int $remainingSec): string
    {
        $r = $this->formatRemaining($remainingSec);
        $pool = [
            __('⏳ Chill... wait :t more before your next one!', ['t' => $r]),
            __('⏳ Easy there... your lungs need a break!'),
            __('🚫 Too soon bro... give it a little time!'),
            __('😏 Patience = power. Wait :t!', ['t' => $r]),
        ];

        return $pool[array_rand($pool)];
    }

    private function pickFunkyClose(): string
    {
        $pool = [
            __('👀 Almost there... just a bit more!'),
            __('🔥 You’re doing great... hold it!'),
            __('⏳ So close — ride the wave!'),
        ];

        return $pool[array_rand($pool)];
    }

    private function pickFunkyAchieved(): string
    {
        $pool = [
            __('🔥 Boom! You made it. Strong control!'),
            __('💪 Discipline level up!'),
            __('😎 You\'re in control, not the habit.'),
            __('🔥 You\'re good to go... but maybe wait a bit longer? 😏'),
        ];

        return $pool[array_rand($pool)];
    }
}
