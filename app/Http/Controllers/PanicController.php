<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PanicController extends Controller
{
    public function __construct(
        protected DashboardController $dashboard
    ) {}

    public function engage(Request $request): JsonResponse
    {
        $user = $request->user();
        $settings = $user->settings ?? $user->settings()->create([
            'daily_limit' => 20,
            'price_per_cigarette' => 15,
            'quit_mode' => false,
        ]);

        $until = now()->addMinutes(10);
        $settings->update(['panic_locked_until' => $until]);

        $payload = $this->dashboard->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan']));
        $payload['panic_message'] = __('Breathe slowly. The urge will pass.');

        return response()->json($payload);
    }
}
