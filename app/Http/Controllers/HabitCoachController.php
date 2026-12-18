<?php

namespace App\Http\Controllers;

use App\Services\HabitControlService;
use App\Services\XpLevelService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class HabitCoachController extends Controller
{
    public function __construct(
        protected DashboardController $dashboard,
        protected HabitControlService $habitControl,
        protected XpLevelService $xpLevel
    ) {}

    public function reflection(Request $request): JsonResponse
    {
        $data = $request->validate([
            'feeling' => ['nullable', 'string', 'max:64'],
            'note' => ['nullable', 'string', 'max:2000'],
        ]);
        $this->habitControl->storeReflection(
            $request->user(),
            $data['feeling'] ?? null,
            $data['note'] ?? null
        );

        return response()->json($this->dashboard->buildPayloadForUser($request->user()->fresh(['settings', 'achievements', 'activeReductionPlan'])));
    }

    public function streakFreeze(Request $request): JsonResponse
    {
        $user = $request->user();
        $settings = $user->settings ?? $user->settings()->create([
            'daily_limit' => 20,
            'price_per_cigarette' => 15,
            'quit_mode' => false,
        ]);
        $limit = (int) ($settings->daily_limit ?? 20);
        $result = $this->habitControl->useStreakFreeze($user, $settings, $limit);
        if (! $result['ok']) {
            return response()->json($result, 422);
        }

        return response()->json(
            array_merge($result, $this->dashboard->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan'])))
        );
    }

    public function focus(Request $request): JsonResponse
    {
        $data = $request->validate([
            'minutes' => ['required', 'integer', 'min:5', 'max:180'],
        ]);
        $user = $request->user();
        $settings = $user->settings ?? $user->settings()->create([
            'daily_limit' => 20,
            'price_per_cigarette' => 15,
            'quit_mode' => false,
        ]);
        $this->habitControl->engageFocus($user, $settings, $data['minutes']);

        return response()->json($this->dashboard->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan'])));
    }

    public function challenge(Request $request): JsonResponse
    {
        $data = $request->validate([
            'challenge_key' => ['required', 'string', 'in:week_control,month_quit'],
        ]);
        $user = $request->user();
        $result = $this->habitControl->startChallenge($user, $data['challenge_key']);
        if (! $result['ok']) {
            return response()->json($result, 422);
        }

        return response()->json(
            array_merge($result, $this->dashboard->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan'])))
        );
    }

    public function adoptGoal(Request $request): JsonResponse
    {
        $data = $request->validate([
            'goal' => ['required', 'string', 'max:512'],
        ]);
        $this->habitControl->adoptMicroGoal($request->user(), $data['goal']);

        return response()->json($this->dashboard->buildPayloadForUser($request->user()->fresh(['settings', 'achievements', 'activeReductionPlan'])));
    }

    public function completeGoal(Request $request, int $goal): JsonResponse
    {
        $ok = $this->habitControl->completeGoal($request->user(), $goal);
        if (! $ok) {
            return response()->json(['ok' => false, 'message' => __('Goal not found.')], 404);
        }

        $this->xpLevel->awardChallengeComplete($request->user(), $goal);

        return response()->json($this->dashboard->buildPayloadForUser($request->user()->fresh(['settings', 'achievements', 'activeReductionPlan'])));
    }

    public function coach(Request $request): JsonResponse
    {
        $data = $request->validate([
            'message' => ['required', 'string', 'max:2000'],
        ]);

        return response()->json($this->habitControl->coachReply($data['message']));
    }
}
