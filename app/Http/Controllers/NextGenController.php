<?php

namespace App\Http\Controllers;

use App\Models\PersonalQuitGoal;
use App\Services\DelayGameService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NextGenController extends Controller
{
    public function __construct(
        protected DashboardController $dashboard,
        protected DelayGameService $delayGame
    ) {}

    public function delayStart(Request $request): JsonResponse
    {
        $data = $request->validate([
            'minutes' => ['required', 'integer', 'min:1', 'max:480'],
        ]);
        $user = $request->user();
        $settings = $user->settings ?? $user->settings()->create([
            'daily_limit' => 20,
            'price_per_cigarette' => 15,
            'quit_mode' => false,
        ]);

        $result = $this->delayGame->start($user, $settings, $data['minutes']);
        if (! $result['ok']) {
            return response()->json($result, 422);
        }

        $payload = $this->dashboard->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan']));
        $payload['delay_started'] = true;

        return response()->json($payload);
    }

    public function delayComplete(Request $request): JsonResponse
    {
        $user = $request->user();
        $settings = $user->settings ?? $user->settings()->create([
            'daily_limit' => 20,
            'price_per_cigarette' => 15,
            'quit_mode' => false,
        ]);

        $result = $this->delayGame->completeSuccess($user, $settings);
        if (! $result['ok']) {
            return response()->json($result, 422);
        }

        $payload = $this->dashboard->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan']));
        $payload['delay_completed'] = true;
        $payload['delay_xp_gained'] = $result['xp_gained'] ?? 0;
        $payload['delay_streak'] = $result['streak'] ?? 0;

        return response()->json($payload);
    }

    public function delayBreak(Request $request): JsonResponse
    {
        $user = $request->user();
        $settings = $user->settings ?? $user->settings()->create([
            'daily_limit' => 20,
            'price_per_cigarette' => 15,
            'quit_mode' => false,
        ]);

        $result = $this->delayGame->breakSession($user, $settings);
        if (! $result['ok']) {
            return response()->json($result, 422);
        }

        $payload = $this->dashboard->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan']));
        $payload['delay_broke'] = true;

        return response()->json($payload);
    }

    public function savePersonalGoal(Request $request): JsonResponse
    {
        $data = $request->validate([
            'body' => ['required', 'string', 'max:2000'],
        ]);
        $user = $request->user();

        PersonalQuitGoal::query()->updateOrCreate(
            ['user_id' => $user->id],
            ['body' => $data['body']]
        );

        return response()->json($this->dashboard->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan'])));
    }
}
