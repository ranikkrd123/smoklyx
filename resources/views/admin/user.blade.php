@extends('layouts.glass')

@section('title', $u->name . ' — ' . __('Admin'))

@push('head')
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js" crossorigin="anonymous"></script>
@endpush

@section('content')
@php
    $lineLabels = $lineChart->pluck('date')->map(fn ($x) => \Carbon\Carbon::parse($x)->format('M j'))->all();
    $lineData = $lineChart->pluck('count')->all();
@endphp
<div class="space-y-6 user-admin-enter">
    <a href="{{ route('admin.users') }}" class="text-sm text-indigo-600">← {{ __('Back') }}</a>
    <h1 class="text-3xl text-on-glass">{{ $u->name }}</h1>
    <p class="text-on-glass-muted">{{ $u->email }} · {{ $u->role }}</p>

    <div class="grid sm:grid-cols-3 gap-4">
        <div class="glass-card p-4 card-hover">
            <p class="text-xs text-on-glass-muted">{{ __('Today') }}</p>
            <p class="text-2xl font-bold text-on-glass">{{ $today }}</p>
        </div>
        <div class="glass-card p-4 card-hover">
            <p class="text-xs text-on-glass-muted">{{ __('Week') }}</p>
            <p class="text-2xl font-bold text-on-glass">{{ $weekTotal }}</p>
        </div>
        <div class="glass-card p-4 card-hover">
            <p class="text-xs text-on-glass-muted">{{ __('Month') }}</p>
            <p class="text-2xl font-bold text-on-glass">{{ $monthTotal }}</p>
        </div>
    </div>

    <div class="glass-card p-5 card-hover space-y-4">
        <h3 class="font-semibold text-on-glass">{{ __('Actions') }}</h3>
        <div class="flex flex-wrap gap-3 items-end">
            <div>
                <label class="text-xs text-on-glass-muted">{{ __('Daily limit') }}</label>
                <input type="number" id="adm-limit" value="{{ $daily_limit }}" min="0" max="500" class="sx-input sx-input--sm block mt-1 w-28">
            </div>
            <button type="button" id="adm-save-limit" class="btn-gradient text-sm py-2 px-4">{{ __('Update limit') }}</button>
            @if(!$u->isSuperAdmin())
                <button type="button" id="adm-toggle" class="rounded-full border border-ink-200 px-4 py-2 text-sm text-on-glass hover:bg-ink-100">
                    {{ $u->is_disabled ? __('Enable user') : __('Disable user') }}
                </button>
            @endif
        </div>
        @php
            $delActor = auth()->user();
            $canDeleteUser = ! $u->is($delActor)
                && ! $u->isSuperAdmin()
                && ($delActor->isSuperAdmin() || $u->role === \App\Models\User::ROLE_USER);
        @endphp
        @if($canDeleteUser)
            <form method="post" action="{{ route('admin.users.destroy', $u) }}" onsubmit="return confirm(@json(__('Delete this user permanently?')));">
                @csrf
                @method('DELETE')
                <button type="submit" class="text-sm text-red-500 hover:underline">{{ __('Delete user') }}</button>
            </form>
        @endif
    </div>

    <div class="glass-card p-4 card-hover">
        <h3 class="text-sm font-semibold text-on-glass mb-2">{{ __('7-day trend') }}</h3>
        <div class="h-56"><canvas id="uChart"></canvas></div>
    </div>
</div>
@endsection

@push('scripts')
<script>
(function () {
    const csrf = document.querySelector('meta[name="csrf-token"]').getAttribute('content');
    const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-TOKEN': csrf, 'X-Requested-With': 'XMLHttpRequest' };

    document.getElementById('adm-save-limit')?.addEventListener('click', function () {
        fetch(@json(url('/admin/users/'.$u->id.'/limit')), {
            method: 'PATCH',
            headers,
            credentials: 'same-origin',
            body: JSON.stringify({ daily_limit: parseInt(document.getElementById('adm-limit').value, 10) })
        }).then(function () { alert(@json(__('Saved'))); });
    });

    document.getElementById('adm-toggle')?.addEventListener('click', function () {
        fetch(@json(url('/admin/users/'.$u->id.'/toggle-disabled')), {
            method: 'POST',
            headers,
            credentials: 'same-origin',
            body: JSON.stringify({})
        }).then(function () { location.reload(); });
    });

    const lineLabels = @json($lineLabels);
    const lineData = @json($lineData);
    new Chart(document.getElementById('uChart'), {
        type: 'line',
        data: { labels: lineLabels, datasets: [{ data: lineData, borderColor: '#D58260', fill: true, backgroundColor: 'rgba(213, 130, 96, 0.15)', tension: 0.4 }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true } } }
    });

    if (window.gsap) gsap.from('.user-admin-enter > *', { opacity: 0, y: 16, stagger: 0.06, duration: 0.45, ease: 'power2.out' });
})();
</script>
@endpush
