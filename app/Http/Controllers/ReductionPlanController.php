<?php

namespace App\Http\Controllers;

use App\Models\ReductionPlan;
use App\Services\BehaviorAnalyticsService;
use App\Services\CigaretteStatsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReductionPlanController extends Controller
{
    public function __construct(
        protected CigaretteStatsService $stats,
        protected BehaviorAnalyticsService $behavior,
        protected DashboardController $dashboard
    ) {}

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'target_days' => ['required', 'integer', 'min:7', 'max:730'],
        ]);

        $user = $request->user();
        $user->loadMissing('settings');
        $avg = $this->behavior->averageLast7Days($user);
        $limit = (int) ($user->settings->daily_limit ?? 20);
        $baseline = (int) max(1, round($avg > 0 ? $avg : $limit));

        ReductionPlan::query()->where('user_id', $user->id)->update(['is_active' => false]);

        ReductionPlan::query()->create([
            'user_id' => $user->id,
            'target_days' => $data['target_days'],
            'started_on' => today(),
            'baseline_count' => $baseline,
            'is_active' => true,
        ]);

        return response()->json($this->dashboard->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan'])));
    }

    public function destroy(Request $request): JsonResponse
    {
        $user = $request->user();
        ReductionPlan::query()
            ->where('user_id', $user->id)
            ->update(['is_active' => false]);

        return response()->json($this->dashboard->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan'])));
    }
}
