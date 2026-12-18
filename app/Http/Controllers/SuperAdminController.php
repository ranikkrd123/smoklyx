<?php

namespace App\Http\Controllers;

use App\Models\CigaretteLog;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules;
use Illuminate\View\View;

class SuperAdminController extends Controller
{
    public function dashboard(): View
    {
        $totalUsers = User::query()->count();
        $totalAdmins = User::query()->whereIn('role', [User::ROLE_ADMIN, User::ROLE_SUPER_ADMIN])->count();
        $totalCigs = CigaretteLog::query()->sum('count');
        $todayCigs = CigaretteLog::query()->whereDate('date', today())->sum('count');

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

        return view('super.dashboard', compact(
            'totalUsers',
            'totalAdmins',
            'totalCigs',
            'todayCigs',
            'labels',
            'usage'
        ));
    }

    public function admins(): View
    {
        $admins = User::query()
            ->whereIn('role', [User::ROLE_ADMIN, User::ROLE_SUPER_ADMIN])
            ->orderBy('role')
            ->paginate(20);

        return view('super.admins', compact('admins'));
    }

    public function storeAdmin(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'lowercase', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'confirmed', Rules\Password::defaults()],
        ]);

        $user = User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => Hash::make($data['password']),
            'role' => User::ROLE_ADMIN,
            'is_onboarded' => true,
        ]);

        $user->settings()->create([
            'daily_limit' => 20,
            'price_per_cigarette' => 15,
            'quit_mode' => false,
        ]);

        return redirect()->route('super.admins')->with('status', 'Admin created.');
    }

    public function destroyUser(Request $request, User $user): RedirectResponse
    {
        if ($user->id === $request->user()->id) {
            return back()->withErrors(['user' => __('Cannot delete yourself.')]);
        }

        if ($user->isSuperAdmin()) {
            return back()->withErrors(['user' => __('Super admin accounts cannot be deleted from the panel.')]);
        }

        $user->delete();

        return redirect()->route('admin.users')->with('status', 'User deleted.');
    }
}
