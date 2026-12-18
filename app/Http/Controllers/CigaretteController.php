<?php

namespace App\Http\Controllers;

use App\Models\CigaretteEvent;
use App\Models\CigaretteLog;
use App\Services\AchievementService;
use App\Services\XpLevelService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class CigaretteController extends Controller
{
    public function __construct(
        protected DashboardController $dashboard,
        protected AchievementService $achievements,
        protected XpLevelService $xpLevel
    ) {}

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'trigger_type' => ['required', 'string', 'in:stress,boredom,after_food,social,habit'],
        ]);

        $user = $request->user();
        $user->load('settings');
        $settings = $user->settings;
        if (! $settings) {
            $settings = $user->settings()->create([
                'daily_limit' => 20,
                'price_per_cigarette' => 15,
                'quit_mode' => false,
            ]);
        }

        if ($settings->panic_locked_until && now()->lt($settings->panic_locked_until)) {
            return response()->json([
                'locked' => true,
                'message' => __('Take a breath — wait for the timer before logging.'),
                'panic_locked_until' => $settings->panic_locked_until->toIso8601String(),
            ], 423);
        }

        if ($settings->focus_locked_until && now()->lt($settings->focus_locked_until)) {
            return response()->json([
                'locked' => true,
                'message' => __('Focus mode is on — wait for the timer before logging.'),
                'focus_locked_until' => Carbon::parse($settings->focus_locked_until)->toIso8601String(),
            ], 423);
        }

        if ($settings->delay_locked_until && now()->lt($settings->delay_locked_until)) {
            return response()->json([
                'locked' => true,
                'delay_interrupt' => true,
                'message' => __('You are in delay mode — finish the timer or break the delay to log.'),
                'delay_locked_until' => Carbon::parse($settings->delay_locked_until)->toIso8601String(),
            ], 423);
        }

        $now = now();
        $dateStr = $now->toDateString();

        $gapSeconds = null;
        DB::transaction(function () use ($user, $data, $now, $dateStr, &$gapSeconds) {
            $prev = CigaretteEvent::query()
                ->where('user_id', $user->id)
                ->orderByDesc('logged_at')
                ->first();

            if ($prev) {
                $gapSeconds = max(0, $prev->logged_at->diffInSeconds($now));
            }

            CigaretteEvent::query()->create([
                'user_id' => $user->id,
                'logged_at' => $now,
                'trigger_type' => $data['trigger_type'],
                'gap_seconds' => $gapSeconds,
            ]);

            $log = CigaretteLog::query()->firstOrCreate(
                ['user_id' => $user->id, 'date' => $dateStr],
                ['count' => 0]
            );
            $log->increment('count');
            $log->update([
                'last_logged_at' => $now,
                'smoked_at' => $now,
                'trigger_type' => $data['trigger_type'],
            ]);
        });

        $this->xpLevel->maybeAwardGoodGap($user, $gapSeconds);

        $user->refresh();
        $limit = (int) ($settings->daily_limit ?? 20);
        $streakUnder = app(\App\Services\CigaretteStatsService::class)->streakUnderLimitWithFreezes($user, $limit);
        $this->achievements->syncAfterSmoke($user, $streakUnder);

        $payload = $this->dashboard->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan']));
        $payload['sound_alert'] = $this->shouldSoundAlert($payload, $settings);

        return response()->json($payload);
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function shouldSoundAlert(array $payload, $settings): bool
    {
        $alert = $payload['alert'] ?? null;
        if (! in_array($alert, ['limit', 'over'], true)) {
            return false;
        }

        if ($alert === 'over') {
            return true;
        }

        return (bool) $settings->quit_mode;
    }

    public function updateLimit(Request $request): JsonResponse
    {
        $data = $request->validate([
            'daily_limit' => ['required', 'integer', 'min:0', 'max:500'],
        ]);
        $user = $request->user();
        $settings = $user->settings ?? $user->settings()->create([
            'daily_limit' => 20,
            'price_per_cigarette' => 15,
            'quit_mode' => false,
        ]);
        $settings->update(['daily_limit' => $data['daily_limit']]);

        return response()->json($this->dashboard->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan'])));
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $data = $request->validate([
            'daily_limit' => ['sometimes', 'integer', 'min:0', 'max:500'],
            'price_per_cigarette' => ['sometimes', 'numeric', 'min:0', 'max:99999'],
            'quit_mode' => ['sometimes', 'boolean'],
            'savings_goal_key' => ['sometimes', 'nullable', 'string', 'in:headphones,phone,bike,trip'],
            'savings_goal_amount' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'target_gap_minutes' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:10080'],
        ]);
        $user = $request->user();
        $settings = $user->settings ?? $user->settings()->create([
            'daily_limit' => 20,
            'price_per_cigarette' => 15,
            'quit_mode' => false,
        ]);

        $updates = [];
        if (array_key_exists('daily_limit', $data)) {
            $updates['daily_limit'] = $data['daily_limit'];
        }
        if (array_key_exists('price_per_cigarette', $data)) {
            $updates['price_per_cigarette'] = round((float) $data['price_per_cigarette'], 2);
        }
        if (array_key_exists('quit_mode', $data)) {
            $updates['quit_mode'] = (bool) $data['quit_mode'];
        }
        if (array_key_exists('savings_goal_key', $data)) {
            $updates['savings_goal_key'] = $data['savings_goal_key'];
        }
        if (array_key_exists('savings_goal_amount', $data)) {
            $updates['savings_goal_amount'] = $data['savings_goal_amount'] !== null
                ? round((float) $data['savings_goal_amount'], 2)
                : null;
        }
        if (array_key_exists('target_gap_minutes', $data)) {
            $updates['target_gap_minutes'] = $data['target_gap_minutes'] > 0
                ? (int) $data['target_gap_minutes']
                : null;
        }
        if ($updates !== []) {
            $settings->update($updates);
        }

        return response()->json($this->dashboard->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan'])));
    }
}
