<?php

namespace App\Http\Controllers;

use App\Models\CigaretteLog;
use App\Models\User;
use App\Services\CigaretteStatsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\View\View;

class AdminController extends Controller
{
    public function __construct(
        protected CigaretteStatsService $stats
    ) {}

    public function index(Request $request): View
    {
        $query = User::query()->orderByDesc('created_at');

        if ($search = $request->string('q')->trim()->toString()) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', '%'.$search.'%')
                    ->orWhere('email', 'like', '%'.$search.'%');
            });
        }

        if ($role = $request->string('role')->toString()) {
            $query->where('role', $role);
        }

        $users = $query->paginate(10)->withQueryString();

        return view('admin.index', [
            'users' => $users,
            'charts' => $this->platformCharts(),
        ]);
    }

    public function create(Request $request): View
    {
        return view('admin.users.create', [
            'roles' => $this->rolesForCreate($request->user()),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $actor = $request->user();
        $allowedRoles = array_keys($this->rolesForCreate($actor));

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'lowercase', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'confirmed', Password::defaults()],
            'role' => ['required', 'string', Rule::in($allowedRoles)],
        ]);

        $user = User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => Hash::make($data['password']),
            'role' => $data['role'],
            'is_disabled' => false,
            'is_onboarded' => true,
        ]);

        $user->settings()->create([
            'daily_limit' => 20,
            'price_per_cigarette' => 15,
            'quit_mode' => false,
        ]);

        return redirect()->route('admin.users')->with('status', __('User created.'));
    }

    public function edit(Request $request, User $user): View
    {
        $this->authorizeAdminCanEdit($request, $user);

        return view('admin.users.edit', [
            'editUser' => $user,
            'roles' => $this->rolesForEdit($request->user(), $user),
        ]);
    }

    public function update(Request $request, User $user): RedirectResponse
    {
        $this->authorizeAdminCanEdit($request, $user);

        $actor = $request->user();
        $rules = [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'lowercase', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
        ];

        if ($request->filled('password')) {
            $rules['password'] = ['confirmed', Password::defaults()];
        }

        $allowedRoles = array_keys($this->rolesForEdit($actor, $user));
        if ($allowedRoles !== []) {
            $rules['role'] = ['required', 'string', Rule::in($allowedRoles)];
        }

        $data = $request->validate($rules);

        $updates = [
            'name' => $data['name'],
            'email' => $data['email'],
        ];

        if (! $user->isSuperAdmin()) {
            $updates['is_disabled'] = $request->boolean('is_disabled');
        }

        if (isset($data['role'])) {
            $updates['role'] = $data['role'];
        }

        if (! empty($data['password'] ?? null)) {
            $updates['password'] = Hash::make($data['password']);
        }

        $user->update($updates);

        return redirect()->route('admin.users')->with('status', __('User updated.'));
    }

    public function destroy(Request $request, User $user): RedirectResponse
    {
        if ($user->is($request->user())) {
            return back()->withErrors(['user' => __('Cannot delete yourself.')]);
        }

        if ($user->isSuperAdmin()) {
            return back()->withErrors(['user' => __('Super admin accounts cannot be deleted.')]);
        }

        if (! $request->user()->isSuperAdmin() && $user->role !== User::ROLE_USER) {
            abort(403);
        }

        $user->delete();

        return redirect()->route('admin.users')->with('status', __('User deleted.'));
    }

    /**
     * @return array<string, string>
     */
    protected function rolesForCreate(User $actor): array
    {
        if ($actor->isSuperAdmin()) {
            return [
                User::ROLE_USER => __('Member'),
                User::ROLE_ADMIN => __('Admin'),
                User::ROLE_SUPER_ADMIN => __('Super admin'),
            ];
        }

        return [User::ROLE_USER => __('Member')];
    }

    /**
     * @return array<string, string>
     */
    protected function rolesForEdit(User $actor, User $target): array
    {
        if ($actor->isSuperAdmin()) {
            if ($target->is($actor)) {
                return [User::ROLE_SUPER_ADMIN => __('Super admin')];
            }

            return [
                User::ROLE_USER => __('Member'),
                User::ROLE_ADMIN => __('Admin'),
                User::ROLE_SUPER_ADMIN => __('Super admin'),
            ];
        }

        if ($actor->isAdmin() && $target->role === User::ROLE_USER) {
            return [User::ROLE_USER => __('Member')];
        }

        return [];
    }

    protected function authorizeAdminCanEdit(Request $request, User $target): void
    {
        $actor = $request->user();
        if ($actor->isSuperAdmin()) {
            return;
        }
        if ($actor->isAdmin() && $target->role === User::ROLE_USER) {
            return;
        }
        abort(403);
    }

    public function show(User $user): View
    {
        $user->load('settings');
        $settings = $user->settings;
        $limit = (int) ($settings->daily_limit ?? 20);
        $price = (float) ($settings->price_per_cigarette ?? 15);
        $today = $this->stats->todayCount($user);
        $weekTotal = $this->stats->totalForRange($user, now()->startOfWeek(), now()->endOfWeek());
        $monthTotal = $this->stats->totalForRange($user, now()->startOfMonth(), now()->endOfMonth());

        return view('admin.user', [
            'u' => $user,
            'today' => $today,
            'weekTotal' => $weekTotal,
            'monthTotal' => $monthTotal,
            'lifeMonth' => $this->stats->lifeLostBreakdown($monthTotal),
            'moneyMonth' => $this->stats->moneyForCount($monthTotal, $price),
            'lineChart' => $this->stats->lastSevenDaysSeries($user),
            'daily_limit' => $limit,
        ]);
    }

    public function topSmokers(): View
    {
        $start = today()->subDays(6);
        // Sum per user in a subquery so the outer query needs no GROUP BY:
        // selecting users.* with GROUP BY users.id is rejected by MariaDB in strict mode.
        $weekTotals = CigaretteLog::query()
            ->selectRaw('user_id, SUM(`count`) as cigs')
            ->whereBetween('date', [$start->toDateString(), today()->toDateString()])
            ->groupBy('user_id');

        $rows = User::query()
            ->select('users.*')
            ->selectRaw('COALESCE(week_totals.cigs, 0) as cigs')
            ->leftJoinSub($weekTotals, 'week_totals', 'week_totals.user_id', '=', 'users.id')
            ->orderByDesc('cigs')
            ->limit(20)
            ->get();

        return view('admin.top', ['users' => $rows]);
    }

    public function updateUserLimit(Request $request, User $user): JsonResponse
    {
        $data = $request->validate([
            'daily_limit' => ['required', 'integer', 'min:0', 'max:500'],
        ]);
        $settings = $user->settings ?? $user->settings()->create([
            'daily_limit' => 20,
            'price_per_cigarette' => 15,
            'quit_mode' => false,
        ]);
        $settings->update(['daily_limit' => $data['daily_limit']]);

        return response()->json(['ok' => true, 'daily_limit' => $settings->daily_limit]);
    }

    public function toggleDisabled(Request $request, User $user): JsonResponse
    {
        if ($user->isSuperAdmin()) {
            return response()->json(['ok' => false, 'message' => __('Cannot modify super admin')], 422);
        }

        $user->update(['is_disabled' => ! $user->is_disabled]);

        return response()->json(['ok' => true, 'is_disabled' => $user->is_disabled]);
    }

    /**
     * @return array<string, mixed>
     */
    protected function platformCharts(): array
    {
        $start = today()->subDays(6);
        $daily = CigaretteLog::query()
            ->selectRaw('date, SUM(count) as total')
            ->whereBetween('date', [$start->toDateString(), today()->toDateString()])
            ->groupBy('date')
            ->orderBy('date')
            ->pluck('total', 'date');

        $labels = [];
        $usage = [];
        for ($d = $start->copy(); $d->lte(today()); $d->addDay()) {
            $key = $d->toDateString();
            $labels[] = $d->format('M j');
            $usage[] = (int) ($daily[$key] ?? 0);
        }

        $totalCigs = CigaretteLog::query()
            ->whereBetween('date', [$start->toDateString(), today()->toDateString()])
            ->sum('count');
        $userCount = User::query()->where('role', User::ROLE_USER)->count();

        return [
            'daily_labels' => $labels,
            'daily_usage' => $usage,
            'totals' => [
                'cigarettes_7d' => (int) $totalCigs,
                'users' => $userCount,
            ],
        ];
    }
}
