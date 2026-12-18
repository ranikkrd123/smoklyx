<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\CigaretteStatsService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\View\View;

class LeaderboardController extends Controller
{
    public function __construct(
        protected CigaretteStatsService $stats
    ) {}

    public function index(Request $request): View
    {
        $users = User::query()
            ->where('role', User::ROLE_USER)
            ->where('is_disabled', false)
            ->get(['id', 'name']);

        $startW = now()->startOfWeek();
        $endW = now()->endOfWeek();
        $startP = Carbon::parse(now()->subDays(13)->toDateString());
        $endP = Carbon::parse(now()->subDays(7)->toDateString());

        $least = $users->map(function (User $u) use ($startW, $endW) {
            return [
                'user' => $u,
                'score' => $this->stats->totalForRange($u, $startW, $endW),
            ];
        })->sortBy('score')->values()->take(15);

        $improved = $users->map(function (User $u) use ($startW, $endW, $startP, $endP) {
            $last = $this->stats->totalForRange($u, $startW, $endW) / 7;
            $prev = $this->stats->totalForRange($u, $startP, $endP) / 7;
            $delta = $prev - $last;

            return [
                'user' => $u,
                'improvement' => round($delta, 2),
            ];
        })->filter(fn ($r) => $r['improvement'] > 0)
            ->sortByDesc('improvement')
            ->values()
            ->take(15);

        return view('leaderboard', [
            'least' => $least,
            'improved' => $improved,
        ]);
    }
}
