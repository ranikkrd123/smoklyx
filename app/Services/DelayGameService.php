<?php

namespace App\Services;

use App\Models\DelayLog;
use App\Models\User;
use App\Models\UserSetting;
use Illuminate\Support\Facades\DB;

class DelayGameService
{
    public function __construct(
        protected XpLevelService $xp,
        protected AchievementService $achievements
    ) {}

    /**
     * If delay timer expired while away, auto-complete as success.
     */
    public function syncExpiredSession(User $user, UserSetting $settings): void
    {
        $until = $settings->delay_locked_until;
        if (! $until || $settings->delay_started_at === null) {
            return;
        }
        if (now()->lt($until)) {
            return;
        }

        DB::transaction(function () use ($user, $settings) {
            $settings->refresh();
            if (! $settings->delay_locked_until || now()->lt($settings->delay_locked_until)) {
                return;
            }
            $planned = (int) ($settings->delay_planned_minutes ?? 0);
            $this->finalizeSuccess($user, $settings, $planned, true);
        });
    }

    /**
     * @return array{ok: bool, message?: string, delay_locked_until?: string, planned_minutes?: int}
     */
    public function start(User $user, UserSetting $settings, int $minutes): array
    {
        $minutes = max(1, min(480, $minutes));
        if ($settings->delay_locked_until && now()->lt($settings->delay_locked_until)) {
            return ['ok' => false, 'message' => __('A delay session is already active.')];
        }

        $until = now()->addMinutes($minutes);
        $settings->update([
            'delay_locked_until' => $until,
            'delay_started_at' => now(),
            'delay_planned_minutes' => $minutes,
        ]);

        return [
            'ok' => true,
            'delay_locked_until' => $until->toIso8601String(),
            'planned_minutes' => $minutes,
        ];
    }

    /**
     * @return array{ok: bool, message?: string, xp_gained?: int, streak?: int}
     */
    public function completeSuccess(User $user, UserSetting $settings): array
    {
        $until = $settings->delay_locked_until;
        if (! $until || $settings->delay_started_at === null) {
            return ['ok' => false, 'message' => __('No active delay session.')];
        }
        if (now()->lt($until->copy()->subSeconds(2))) {
            return ['ok' => false, 'message' => __('Timer not finished yet.')];
        }

        return DB::transaction(function () use ($user, $settings) {
            $settings->refresh();
            if (! $settings->delay_locked_until || now()->lt($settings->delay_locked_until->copy()->subSeconds(2))) {
                return ['ok' => false, 'message' => __('Timer not finished yet.')];
            }
            $planned = (int) ($settings->delay_planned_minutes ?? 0);

            return $this->finalizeSuccess($user, $settings, $planned, false);
        });
    }

    /**
     * @return array{ok: bool, message?: string, xp_gained?: int, streak?: int}
     */
    protected function finalizeSuccess(User $user, UserSetting $settings, int $planned, bool $fromExpiry): array
    {
        DelayLog::query()->create([
            'user_id' => $user->id,
            'planned_minutes' => max(1, $planned),
            'success' => true,
            'broke_voluntary' => false,
        ]);

        $streak = (int) ($settings->delay_streak_count ?? 0) + 1;
        $xpGain = 5;
        if ($streak === 3) {
            $this->xp->addXp($user, 15, XpLevelService::REASON_DELAY_STREAK_BONUS, ['streak' => 3]);
            $xpGain += 15;
        }
        $this->xp->addXp($user, 5, XpLevelService::REASON_DELAY_SUCCESS, [
            'streak' => $streak,
            'auto' => $fromExpiry,
        ]);

        if ($streak >= 7) {
            $this->achievements->grant($user, 'delay_streak_7');
        }

        $settings->update([
            'delay_locked_until' => null,
            'delay_started_at' => null,
            'delay_planned_minutes' => null,
            'delay_streak_count' => $streak,
        ]);

        return ['ok' => true, 'xp_gained' => $xpGain, 'streak' => $streak];
    }

    /**
     * @return array{ok: bool, message?: string}
     */
    public function breakSession(User $user, UserSetting $settings): array
    {
        if (! $settings->delay_locked_until || ! now()->lt($settings->delay_locked_until)) {
            return ['ok' => false, 'message' => __('No active delay session.')];
        }

        $planned = (int) ($settings->delay_planned_minutes ?? 0);

        DelayLog::query()->create([
            'user_id' => $user->id,
            'planned_minutes' => max(1, $planned),
            'success' => false,
            'broke_voluntary' => true,
        ]);

        $settings->update([
            'delay_locked_until' => null,
            'delay_started_at' => null,
            'delay_planned_minutes' => null,
            'delay_streak_count' => 0,
        ]);

        return ['ok' => true];
    }

    /**
     * @return array<string, mixed>
     */
    public function delayAnalytics(User $user): array
    {
        $total = (int) DelayLog::query()->where('user_id', $user->id)->count();
        $success = (int) DelayLog::query()->where('user_id', $user->id)->where('success', true)->count();
        $rate = $total > 0 ? (int) round($success / $total * 100) : 0;
        $avg = (float) (DelayLog::query()
            ->where('user_id', $user->id)
            ->avg('planned_minutes') ?? 0);

        return [
            'attempts' => $total,
            'success_count' => $success,
            'success_rate_pct' => $rate,
            'avg_planned_minutes' => round($avg, 1),
            'delay_feedback_line' => $this->feedbackLine($rate, $total),
        ];
    }

    protected function feedbackLine(int $rate, int $attempts): string
    {
        if ($attempts < 3) {
            return __('Start a few short delays — every win trains your brain.');
        }
        if ($rate >= 55) {
            return __('🔥 You\'re gaining control');
        }

        return __('⚠️ Try shorter delays first');
    }
}
