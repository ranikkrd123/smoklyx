@extends('layouts.glass')

@section('title', __('Admin') . ' — ' . config('app.name'))

@push('head')
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js" crossorigin="anonymous"></script>
@endpush

@section('content')
@php
    $ch = $charts;
    $actor = auth()->user();
@endphp
<div class="space-y-6 admin-enter">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 class="text-3xl text-on-glass">{{ __('Users') }}</h1>
        <a href="{{ route('admin.users.create') }}" class="btn-gradient inline-flex w-fit text-sm py-2 px-4">{{ __('Add user') }}</a>
    </div>

    @if ($errors->has('user'))
        <div class="glass-card border border-red-200 px-4 py-3 text-sm text-red-600">{{ $errors->first('user') }}</div>
    @endif

    <form method="get" class="glass-card flex flex-wrap items-end gap-3 p-4">
        <div class="w-full sm:w-56">
            <label for="admin-q" class="text-xs text-on-glass-muted">{{ __('Search') }}</label>
            <input type="text" id="admin-q" name="q" value="{{ request('q') }}" class="sx-input sx-input--sm mt-1 block w-full">
        </div>
        <div class="flex-1 sm:flex-none">
            <label for="admin-role" class="text-xs text-on-glass-muted">{{ __('Role') }}</label>
            <select id="admin-role" name="role" class="sx-select sx-select--sm mt-1 block w-full">
                <option value="">{{ __('Any') }}</option>
                <option value="user" @selected(request('role')==='user')>user</option>
                <option value="admin" @selected(request('role')==='admin')>admin</option>
                <option value="super_admin" @selected(request('role')==='super_admin')>super_admin</option>
            </select>
        </div>
        <button type="submit" class="btn-gradient text-sm py-2 px-4">{{ __('Filter') }}</button>
        <a href="{{ route('admin.top') }}" class="ml-auto text-sm text-indigo-600">{{ __('Top smokers') }} →</a>
    </form>

    <div class="grid gap-4 lg:grid-cols-2">
        <div class="glass-card card-hover p-4">
            <h3 class="mb-2 text-sm font-semibold text-on-glass">{{ __('Daily platform usage (7d)') }}</h3>
            <div class="h-56"><canvas id="admLine"></canvas></div>
        </div>
        <div class="glass-card card-hover p-4">
            <h3 class="mb-2 text-sm font-semibold text-on-glass">{{ __('Total cigarettes vs users') }}</h3>
            <div class="h-56"><canvas id="admBar"></canvas></div>
        </div>
    </div>

    <div class="glass-card overflow-hidden rounded-2xl">
        <div class="-mx-0 overflow-x-auto">
            <table class="min-w-full text-left text-sm text-on-glass">
                <thead class="border-b border-ink-200 text-xs uppercase text-on-glass-muted">
                    <tr>
                        <th scope="col" class="whitespace-nowrap px-4 py-3">{{ __('Name') }}</th>
                        <th scope="col" class="whitespace-nowrap px-4 py-3">{{ __('Email') }}</th>
                        <th scope="col" class="whitespace-nowrap px-4 py-3">{{ __('Role') }}</th>
                        <th scope="col" class="whitespace-nowrap px-4 py-3">{{ __('Status') }}</th>
                        <th scope="col" class="whitespace-nowrap px-4 py-3 text-end">{{ __('Actions') }}</th>
                    </tr>
                </thead>
                <tbody>
                    @forelse($users as $user)
                        @php
                            $canEdit = $actor->isSuperAdmin() || ($actor->isAdmin() && $user->role === \App\Models\User::ROLE_USER);
                            $canDelete = ! $user->is($actor)
                                && ! $user->isSuperAdmin()
                                && ($actor->isSuperAdmin() || $user->role === \App\Models\User::ROLE_USER);
                        @endphp
                        <tr class="border-b border-ink-200 transition-colors hover:bg-ink-100">
                            <td class="whitespace-nowrap px-4 py-3 font-medium">{{ $user->name }}</td>
                            <td class="max-w-[14rem] truncate px-4 py-3">{{ $user->email }}</td>
                            <td class="whitespace-nowrap px-4 py-3">{{ $user->role }}</td>
                            <td class="whitespace-nowrap px-4 py-3">{{ $user->is_disabled ? __('Disabled') : __('Active') }}</td>
                            <td class="whitespace-nowrap px-4 py-3 text-end">
                                <div class="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                                    <a href="{{ route('admin.users.show', $user) }}" class="text-indigo-600 hover:underline">{{ __('View') }}</a>
                                    @if($canEdit)
                                        <a href="{{ route('admin.users.edit', $user) }}" class="text-amber-600 hover:underline">{{ __('Edit') }}</a>
                                    @endif
                                    @if($canDelete)
                                        <form method="post" action="{{ route('admin.users.destroy', $user) }}" class="inline" onsubmit="return confirm(@json(__('Delete this user permanently?')));">
                                            @csrf
                                            @method('DELETE')
                                            <button type="submit" class="text-red-500 hover:underline">{{ __('Delete') }}</button>
                                        </form>
                                    @endif
                                </div>
                            </td>
                        </tr>
                    @empty
                        <tr>
                            <td colspan="5" class="px-4 py-8 text-center text-on-glass-muted">{{ __('No users found.') }}</td>
                        </tr>
                    @endforelse
                </tbody>
            </table>
        </div>
        @if($users->hasPages())
            <div class="border-t border-ink-200 px-4 py-3">
                {{ $users->links('vendor.pagination.glass') }}
            </div>
        @elseif($users->total() > 0)
            <div class="border-t border-ink-200 px-4 py-2 text-xs text-on-glass-muted">
                {{ __('Showing :count user(s)', ['count' => $users->total()]) }}
            </div>
        @endif
    </div>
</div>
@endsection

@push('scripts')
<script>
(function () {
    const labels = @json($ch['daily_labels']);
    const usage = @json($ch['daily_usage']);
    const totals = @json($ch['totals']);
    const opt = { responsive: true, maintainAspectRatio: false, animation: { duration: 900 }, plugins: { legend: { display: false } } };

    new Chart(document.getElementById('admLine'), {
        type: 'line',
        data: { labels: labels, datasets: [{ data: usage, borderColor: '#809E7C', backgroundColor: 'rgba(128, 158, 124, 0.15)', fill: true, tension: 0.35 }] },
        options: { ...opt, scales: { x: { grid: { display: false } }, y: { beginAtZero: true } } }
    });

    new Chart(document.getElementById('admBar'), {
        type: 'bar',
        data: {
            labels: [@json(__('Cigarettes (7d)')), @json(__('End users'))],
            datasets: [{ data: [totals.cigarettes_7d, totals.users], backgroundColor: ['rgba(200, 97, 58, 0.65)', 'rgba(200, 97, 58, 0.55)'], borderRadius: 10 }]
        },
        options: { ...opt, scales: { x: { grid: { display: false } }, y: { beginAtZero: true } } }
    });

    if (window.gsap) gsap.from('.admin-enter > *', { opacity: 0, y: 18, stagger: 0.05, duration: 0.45, ease: 'power2.out' });
})();
</script>
@endpush
