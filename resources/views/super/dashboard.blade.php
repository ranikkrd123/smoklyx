@extends('layouts.glass')

@section('title', __('Super admin') . ' — ' . config('app.name'))

@push('head')
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js" crossorigin="anonymous"></script>
@endpush

@section('content')
<div class="space-y-6 super-enter">
    <h1 class="text-3xl text-on-glass">{{ __('Global overview') }}</h1>

    <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="glass-card p-5 card-hover">
            <p class="text-xs font-semibold tracking-wider text-on-glass-muted uppercase">{{ __('Users') }}</p>
            <p class="text-3xl font-serif font-medium text-on-glass mt-1 tabular-nums">{{ $totalUsers }}</p>
        </div>
        <div class="glass-card p-5 card-hover">
            <p class="text-xs font-semibold tracking-wider text-on-glass-muted uppercase">{{ __('Admins') }}</p>
            <p class="text-3xl font-serif font-medium text-on-glass mt-1 tabular-nums">{{ $totalAdmins }}</p>
        </div>
        <div class="glass-card p-5 card-hover">
            <p class="text-xs font-semibold tracking-wider text-on-glass-muted uppercase">{{ __('All-time cigs') }}</p>
            <p class="text-3xl font-serif font-medium text-on-glass mt-1 tabular-nums">{{ $totalCigs }}</p>
        </div>
        <div class="glass-card p-5 card-hover">
            <p class="text-xs font-semibold tracking-wider text-on-glass-muted uppercase">{{ __('Today platform') }}</p>
            <p class="text-3xl font-serif font-medium text-on-glass mt-1 tabular-nums">{{ $todayCigs }}</p>
        </div>
    </div>

    <div class="glass-card p-4 card-hover">
        <h3 class="text-sm font-semibold text-on-glass mb-2">{{ __('Platform usage (7d)') }}</h3>
        <div class="h-64"><canvas id="superChart"></canvas></div>
    </div>

    <div>
        <a href="{{ route('super.admins') }}" class="btn-gradient inline-block text-center">{{ __('Manage admins') }}</a>
        <a href="{{ route('admin.users') }}" class="ml-3 text-sm text-indigo-600">{{ __('User admin') }}</a>
    </div>
</div>
@endsection

@push('scripts')
<script>
(function () {
    const L = @json($labels);
    const U = @json($usage);
    new Chart(document.getElementById('superChart'), {
        type: 'line',
        data: {
            labels: L,
            datasets: [{
                label: 'Cigarettes',
                data: U,
                borderColor: '#D58260',
                backgroundColor: 'rgba(213, 130, 96, 0.2)',
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 1000 },
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false } },
                y: { beginAtZero: true }
            }
        }
    });
    if (window.gsap) {
        gsap.from('.super-enter > *', { opacity: 0, y: 20, stagger: 0.06, duration: 0.5, ease: 'power2.out' });
    }
})();
</script>
@endpush
