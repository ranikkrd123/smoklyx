<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\AchievementService;
use App\Services\BehaviorAnalyticsService;
use App\Services\CigaretteStatsService;
use App\Services\DelayGameService;
use App\Services\GapTrackerService;
use App\Services\HabitControlService;
use App\Services\NextGenInsightService;
use App\Services\XpLevelService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\View\View;

class DashboardController extends Controller
{
    public function __construct(
        protected CigaretteStatsService $stats,
        protected BehaviorAnalyticsService $behavior,
        protected AchievementService $achievements,
        protected GapTrackerService $gapTracker,
        protected HabitControlService $habitControl,
        protected DelayGameService $delayGame,
        protected NextGenInsightService $nextGen,
        protected XpLevelService $xpLevel
    ) {}

    public function index(Request $request): View
    {
        $user = $request->user();
        $user->loadMissing('settings');
        $limit = (int) ($user->settings->daily_limit ?? 20);
        $this->achievements->syncOnDashboard($user, $limit);

        $payload = $this->buildPayloadForUser($user->fresh(['settings', 'achievements', 'activeReductionPlan']));

        return view('dashboard.index', [
            'dashboard' => $payload,
            'triggers' => $this->behavior->triggerBreakdown($user),
            'calendarDays' => $this->behavior->calendarMonth($user, now()->copy()->startOfMonth(), $limit),
            'calendarTitle' => now()->translatedFormat('F Y'),
            'onboardingTourPayload' => $this->onboardingTourPayload($user),
        ]);
    }

    public function history(Request $request): View
    {
        $user = $request->user();
        $user->load('settings');
        $settings = $user->settings;

        $weekTotal = $this->stats->totalForRange($user, now()->startOfWeek(), now()->endOfWeek());
        $monthTotal = $this->stats->totalForRange($user, now()->startOfMonth(), now()->endOfMonth());
        $lifeWeek = $this->stats->lifeLostBreakdown($weekTotal);
        $lifeMonth = $this->stats->lifeLostBreakdown($monthTotal);
        $price = (float) ($settings->price_per_cigarette ?? 15);

        return view('history', [
            'lineChart' => $this->stats->lastSevenDaysSeries($user),
            'barChart' => $this->stats->weeklyComparison($user),
            'hourly' => $this->behavior->hourlyDistribution($user),
            'weekTotal' => $weekTotal,
            'monthTotal' => $monthTotal,
            'lifeWeek' => $lifeWeek,
            'lifeMonth' => $lifeMonth,
            'moneyWeek' => $this->stats->moneyForCount($weekTotal, $price),
            'moneyMonth' => $this->stats->moneyForCount($monthTotal, $price),
        ]);
    }

    public function data(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->load('settings');

        return response()->json($this->buildPayloadForUser($user));
    }

    /**
     * @return array<string, mixed>
     */
    public function buildPayloadForUser($user): array
    {
        $user->loadMissing(['settings', 'achievements', 'activeReductionPlan']);
        $settings = $user->settings ?? $user->settings()->create([
            'daily_limit' => 20,
            'price_per_cigarette' => 15,
            'quit_mode' => false,
        ]);

        return $this->buildDashboardPayload($user, $settings);
    }

    /**
     * @return array<string, mixed>
     */
    protected function buildDashboardPayload($user, $settings): array
    {
        $limit = (int) ($settings->daily_limit ?? 20);
        $price = (float) ($settings->price_per_cigarette ?? 15);

        $this->delayGame->syncExpiredSession($user, $settings);
        $settings->refresh();

        $today = $this->stats->todayCount($user);
        $this->xpLevel->syncDailyUnderLimit($user, $today, $limit);
        $remaining = max(0, $limit - $today);
        $lifeToday = $this->stats->lifeLostBreakdown($today);
        $monthTotal = $this->stats->totalForRange($user, now()->startOfMonth(), now()->endOfMonth());
        $dailySpend = $this->stats->moneyForCount($today, $price);
        $monthSpend = $this->stats->moneyForCount($monthTotal, $price);

        $progress = $limit > 0 ? min(100, ($today / $limit) * 100) : 0;
        $barClass = 'safe';
        if ($progress >= 100) {
            $barClass = 'danger';
        } elseif ($progress >= 70) {
            $barClass = 'warning';
        }

        $alert = null;
        if ($today >= $limit && $today > 0) {
            $alert = $today === $limit ? 'limit' : 'over';
        }

        $consecutiveOver = $this->stats->consecutiveOverLimitDays($user, $limit);
        $streakUnder = $this->stats->streakUnderLimitWithFreezes($user, $limit);
        $avg7 = $this->behavior->averageLast7Days($user);
        $prevAvg = $this->behavior->averagePrev7Days($user);

        $motivation = $this->pickMotivation($today, $limit, $consecutiveOver);

        $aiInsights = $this->buildAiInsights($today, $limit, $consecutiveOver, $streakUnder, $avg7, $prevAvg);

        $habit = $this->habitControl->dashboardPayload($user, $settings);
        if (! empty($habit['relapse_warning'])) {
            $aiInsights[] = ['type' => 'warn', 'text' => $habit['relapse_warning']];
        }

        $focusUntil = $settings->focus_locked_until;
        $focusActive = $focusUntil && now()->lt($focusUntil);

        $predictions = $this->behavior->predictions($user);

        $plan = $user->activeReductionPlan;
        $reduction = $plan
            ? $this->behavior->activeReductionPayload($user, $plan, $today)
            : ['active' => false, 'completed' => false];

        $minutesSince = $this->behavior->minutesSinceLastSmoke($user);
        $recovery = $this->behavior->recoveryProgress($minutesSince);

        $cigsPerDayEstimate = $avg7 > 0 ? $avg7 : max(1, $today);
        $yearlyQuit = $this->behavior->yearlySavingsIfQuit($price, $cigsPerDayEstimate);

        $goalProgress = $this->behavior->savingsGoalProgress(
            $monthSpend,
            $settings->savings_goal_key,
            $settings->savings_goal_amount ? (float) $settings->savings_goal_amount : null
        );

        $panicUntil = $settings->panic_locked_until;
        $panicActive = $panicUntil && now()->lt($panicUntil);

        $delayUntil = $settings->delay_locked_until;
        $delayActive = $delayUntil && now()->lt($delayUntil);

        $achievementGrid = $this->achievements->achievementGrid($user, $avg7, $prevAvg);
        $achievementTotal = count($achievementGrid);
        $achievementUnlocked = count(array_filter($achievementGrid, fn (array $row) => $row['unlocked']));

        $habitDna = $this->nextGen->habitDna($user, $settings);
        if (! empty($habitDna['suggestion'])) {
            $aiInsights[] = ['type' => 'good', 'text' => $habitDna['suggestion']];
        }

        return [
            'today' => $today,
            'daily_limit' => $limit,
            'remaining' => $remaining,
            'price_per_cigarette' => $price,
            'quit_mode' => (bool) $settings->quit_mode,
            'progress' => round($progress, 1),
            'bar_class' => $barClass,
            'alert' => $alert,
            'life' => $lifeToday,
            'daily_spend' => $dailySpend,
            'monthly_spend' => $monthSpend,
            'streak_under_limit' => $streakUnder,
            'consecutive_over_limit' => $consecutiveOver,
            'ai_insight' => $consecutiveOver >= 3,
            'ai_insights' => $aiInsights,
            'motivation' => $motivation,
            'predictions' => $predictions,
            'reduction' => $reduction,
            'recovery' => $recovery,
            'yearly_if_quit' => $yearlyQuit,
            'savings_goal' => $goalProgress,
            'panic_locked_until' => $panicActive ? Carbon::parse($panicUntil)->toIso8601String() : null,
            'focus_locked_until' => $focusActive ? Carbon::parse($focusUntil)->toIso8601String() : null,
            'delay_locked_until' => $delayActive ? Carbon::parse($delayUntil)->toIso8601String() : null,
            'delay_started_at' => ($delayActive && $settings->delay_started_at)
                ? Carbon::parse($settings->delay_started_at)->toIso8601String()
                : null,
            'delay_planned_minutes' => $delayActive ? (int) ($settings->delay_planned_minutes ?? 0) : null,
            'delay_streak_count' => (int) ($settings->delay_streak_count ?? 0),
            'habit' => $habit,
            'achievements' => $this->achievements->badgesFor($user),
            'achievement_grid' => $achievementGrid,
            'achievement_unlocked' => $achievementUnlocked,
            'achievement_total' => $achievementTotal,
            'achievement_progress_pct' => $achievementTotal > 0 ? round(($achievementUnlocked / $achievementTotal) * 100, 1) : 0,
            'achievement_motivation' => $this->achievements->achievementMotivation($achievementUnlocked, $achievementTotal),
            'reminder_hint' => $today > 0
                ? __('You have logged :n today — try to delay the next one.', ['n' => $today])
                : __('Stay strong — log honestly when you slip.'),
            'savings_goal_key' => $settings->savings_goal_key,
            'savings_goal_amount' => $settings->savings_goal_amount ? (float) $settings->savings_goal_amount : null,
            'gap_tracker' => $this->gapTracker->dashboardPayload($user, $settings),
            'xp_level' => $this->xpLevel->levelPayload($user),
            'delay_analytics' => $this->delayGame->delayAnalytics($user),
            'habit_dna' => $habitDna,
            'future_projection' => $this->nextGen->futureProjection($user, $settings),
            'weekly_review' => $this->nextGen->weeklyReview($user, $limit),
            'personal_goal' => $this->nextGen->personalGoalLine($user),
            'nextgen_options' => [
                'community_coming_soon' => true,
                'voice_coming_soon' => true,
                'location_coming_soon' => true,
            ],
        ];
    }

    /**
     * @return array<int, array{type: string, text: string}>
     */
    protected function buildAiInsights(int $today, int $limit, int $consecutiveOver, int $streakUnder, float $avg7, float $prevAvg): array
    {
        $insights = [];

        if ($consecutiveOver >= 3) {
            $insights[] = ['type' => 'warn', 'text' => __('⚠️ Your habit is increasing. Try reducing gradually.')];
        }

        if ($streakUnder >= 3 && $limit > 0 && $today <= $limit) {
            $insights[] = ['type' => 'good', 'text' => __('🔥 Great control! Keep going.')];
        }

        if ($avg7 > 0 && $prevAvg > 0 && $avg7 < $prevAvg * 0.98) {
            $insights[] = ['type' => 'good', 'text' => __('👏 You\'re improving')];
        }

        return $insights;
    }

    protected function pickMotivation(int $today, int $limit, int $consecutiveOver): string
    {
        if ($consecutiveOver >= 3) {
            return __('⚠️ Your habit is increasing. Try reducing gradually.');
        }
        if ($today < $limit && $today > 0) {
            return __("You're improving 👏");
        }
        if ($today === 0) {
            return __('Every cigarette avoided saves your life ❤️');
        }
        if ($today > $limit) {
            return __('Try reducing tomorrow 💪');
        }

        return __('Stay mindful — you\'ve got this 💪');
    }

    /**
     * Shepherd tour config. Built in PHP so Blade @json() is not confused by ":current" in translation strings.
     *
     * @return array<string, mixed>|null
     */
    protected function onboardingTourPayload(User $user): ?array
    {
        if ($user->is_onboarded) {
            return null;
        }

        return [
            'enabled' => true,
            'completeUrl' => route('onboarding.complete'),
            'csrf' => csrf_token(),
            'strings' => [
                'next' => __('Next'),
                'back' => __('Back'),
                'skip' => __('Skip'),
                'finish' => __('Finish'),
                'stepIndicator' => __('Step :current of :total'),
                'step1Title' => __('Your main dashboard'),
                'step1Text' => __("This is your home base — today's counts, limits, and motivation at a glance."),
                'step2Title' => __('Log a cigarette'),
                'step2Text' => __('Tap “I Smoked” to record a smoke and pick what triggered it. Honest logs help you improve.'),
                'step3Title' => __('Daily progress'),
                'step3Text' => __('This bar shows how close you are to your daily limit — stay aware, not judged.'),
                'step4Title' => __('Time gap tracker'),
                'step4Text' => __('See how long you wait between cigarettes today. Longer gaps usually mean more control.'),
                'step5Title' => __('Gap control mode'),
                'step5Text' => __("Set a cooldown goal. We'll help you wait it out with timers and nudges."),
                'step6Title' => __('Analytics & patterns'),
                'step6Text' => __('Trigger analytics on this page show what sets off your cravings. Open History for weekly trends and hourly patterns.'),
                'step7Title' => __('Achievements'),
                'step7Text' => __('Earn badges as you build streaks and hit milestones — small wins add up.'),
                'step8Title' => __('Limits & preferences'),
                'step8Text' => __('Adjust your daily limit, price per cigarette, goals, and quit mode from these cards and inputs.'),
                'doneTitle' => __("You're all set!"),
                'doneText' => __("🎉 You know the basics. Come back anytime — we're with you on the journey."),
            ],
        ];
    }
}
