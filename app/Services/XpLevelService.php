<?php

namespace App\Services;

use App\Models\User;
use App\Models\XpLog;

class XpLevelService
{
    public const REASON_DAILY_UNDER = 'daily_under_limit';

    public const REASON_GOOD_GAP = 'good_gap';

    public const REASON_DELAY_SUCCESS = 'delay_success';

    public const REASON_DELAY_STREAK_BONUS = 'delay_streak_3';

    public const REASON_CHALLENGE = 'challenge_complete';

    /** XP thresholds: level N requires totalXp >= (N-1)*450 */
    protected const XP_PER_LEVEL = 450;

    public function totalXp(User $user): int
    {
        return (int) XpLog::query()->where('user_id', $user->id)->sum('amount');
    }

    /**
     * @return array{level: int, title: string, total_xp: int, xp_into_level: int, xp_for_next: int, progress_pct: float}
     */
    public function levelPayload(User $user): array
    {
        $total = $this->totalXp($user);
        $level = min(50, intdiv($total, self::XP_PER_LEVEL) + 1);
        $xpInto = $total % self::XP_PER_LEVEL;
        $progressPct = round($xpInto / self::XP_PER_LEVEL * 100, 1);

        return [
            'level' => $level,
            'title' => $this->levelTitle($level),
            'total_xp' => $total,
            'xp_into_level' => $xpInto,
            'xp_for_next' => self::XP_PER_LEVEL,
            'progress_pct' => $progressPct,
        ];
    }

    public function addXp(User $user, int $amount, string $reason, ?array $meta = null): void
    {
        if ($amount <= 0) {
            return;
        }
        XpLog::query()->create([
            'user_id' => $user->id,
            'amount' => $amount,
            'reason' => $reason,
            'meta' => $meta,
        ]);
    }

    /**
     * Award once per local calendar day when user is at or under daily limit (first dashboard hit).
     */
    public function syncDailyUnderLimit(User $user, int $today, int $limit): void
    {
        if ($limit <= 0 || $today > $limit) {
            return;
        }
        $day = today()->toDateString();
        $exists = XpLog::query()
            ->where('user_id', $user->id)
            ->where('reason', self::REASON_DAILY_UNDER)
            ->whereDate('created_at', $day)
            ->exists();
        if ($exists) {
            return;
        }
        $this->addXp($user, 20, self::REASON_DAILY_UNDER, ['date' => $day]);
    }

    /**
     * Award once per day when user logs a smoke with gap >= 30 minutes.
     */
    public function maybeAwardGoodGap(User $user, ?int $gapSeconds): void
    {
        if ($gapSeconds === null || $gapSeconds < 30 * 60) {
            return;
        }
        $day = today()->toDateString();
        $exists = XpLog::query()
            ->where('user_id', $user->id)
            ->where('reason', self::REASON_GOOD_GAP)
            ->whereDate('created_at', $day)
            ->exists();
        if ($exists) {
            return;
        }
        $this->addXp($user, 10, self::REASON_GOOD_GAP, ['date' => $day]);
    }

    public function awardChallengeComplete(User $user, int $goalId): void
    {
        $this->addXp($user, 30, self::REASON_CHALLENGE, ['habit_goal_id' => $goalId]);
    }

    protected function levelTitle(int $level): string
    {
        if ($level >= 50) {
            return __('Master');
        }
        if ($level >= 25) {
            return __('Strong Mind');
        }
        if ($level >= 10) {
            return __('Controlled');
        }

        return __('Beginner');
    }
}
