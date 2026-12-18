@extends('layouts.glass')

@section('title', __('Analytics') . ' — ' . config('app.name'))

@push('head')
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js" crossorigin="anonymous"></script>
@endpush

@section('content')
@php
    $h = $hourly;
    $lineLabels = $lineChart->pluck('date')->map(fn ($x) => \Carbon\Carbon::parse($x)->format('M j'))->all();
    $lineData = $lineChart->pluck('count')->all();
    $hourLabels = collect(range(0, 23))->map(fn ($i) => sprintf('%02d:00', $i))->all();
@endphp
<div class="space-y-6 hist-enter">
    <h1 class="text-3xl text-on-glass">{{ __('History & analytics') }}</h1>
    <p class="text-on-glass-muted -mt-3">{{ __('Trends for the last week and when you usually smoke.') }}</p>

    <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="glass-card p-5 card-hover">
            <p class="text-xs font-semibold tracking-wider text-on-glass-muted uppercase">{{ __('Week total') }}</p>
            <p class="text-3xl font-serif font-medium text-on-glass mt-1 tabular-nums">{{ $weekTotal }}</p>
        </div>
        <div class="glass-card p-5 card-hover">
            <p class="text-xs font-semibold tracking-wider text-on-glass-muted uppercase">{{ __('Month total') }}</p>
            <p class="text-3xl font-serif font-medium text-on-glass mt-1 tabular-nums">{{ $monthTotal }}</p>
        </div>
        <div class="glass-card p-5 card-hover">
            <p class="text-xs font-semibold tracking-wider text-on-glass-muted uppercase">{{ __('Life lost (month)') }}</p>
            <p class="text-on-glass text-sm mt-2">{{ $lifeMonth['minutes'] }} {{ __('min') }} · {{ $lifeMonth['hours'] }} {{ __('hrs') }} · {{ $lifeMonth['days'] }} {{ __('days') }}</p>
        </div>
        <div class="glass-card p-5 card-hover">
            <p class="text-xs font-semibold tracking-wider text-on-glass-muted uppercase">{{ __('Spent (month)') }}</p>
            <p class="text-3xl font-serif font-medium text-on-glass mt-1 tabular-nums">₹{{ number_format($moneyMonth, 2) }}</p>
        </div>
    </div>

    <div class="grid lg:grid-cols-2 gap-4">
        <div class="glass-card p-4 sm:p-5 card-hover hist-chart-card">
            <h3 class="text-sm font-semibold text-on-glass mb-2">{{ __('Last 7 days') }}</h3>
            <div class="h-56 sm:h-64 hist-chart"><canvas id="hLine"></canvas></div>
        </div>
        <div class="glass-card p-4 sm:p-5 card-hover hist-chart-card">
            <h3 class="text-sm font-semibold text-on-glass mb-2">{{ __('This week') }}</h3>
            <div class="h-56 sm:h-64 hist-chart"><canvas id="hBar"></canvas></div>
        </div>
    </div>

    <div class="glass-card p-4 sm:p-5 card-hover hist-chart-card">
        <h3 class="text-sm font-semibold text-on-glass mb-2">{{ __('Hourly pattern (30d)') }}</h3>
        <p class="text-xs text-on-glass-muted mb-2">{{ $h['peak_label'] }}</p>
        <div class="h-56 sm:h-64 hist-chart"><canvas id="hHourly"></canvas></div>
    </div>
</div>
@endsection

@push('scripts')
<script>
(function () {
    const lineLabels = @json($lineLabels);
    const lineData = @json($lineData);
    const barLabels = @json($barChart['labels']);
    const barData = @json($barChart['data']);
    const hourLabels = @json($hourLabels);
    const hourData = @json($h['hours']);
    const common = {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 1200, easing: 'easeOutQuart' },
        plugins: { legend: { display: false } }
    };

    const c1 = new Chart(document.getElementById('hLine'), {
        type: 'line',
        data: {
            labels: lineLabels,
            datasets: [{
                data: lineData,
                borderColor: '#C8613A',
                backgroundColor: 'rgba(200, 97, 58, 0.15)',
                fill: true,
                tension: 0.4,
                borderWidth: 2
            }]
        },
        options: { ...common, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { stepSize: 1 } } } }
    });
    const c2 = new Chart(document.getElementById('hBar'), {
        type: 'bar',
        data: {
            labels: barLabels,
            datasets: [{
                data: barData,
                backgroundColor: 'rgba(168, 77, 43, 0.55)',
                borderRadius: 8
            }]
        },
        options: { ...common, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { stepSize: 1 } } } }
    });
    const c3 = new Chart(document.getElementById('hHourly'), {
        type: 'bar',
        data: {
            labels: hourLabels,
            datasets: [{
                data: hourData,
                backgroundColor: 'rgba(128, 158, 124, 0.55)',
                borderRadius: 4
            }]
        },
        options: {
            ...common,
            scales: {
                x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
                y: { beginAtZero: true, ticks: { stepSize: 1 } }
            }
        }
    });

    if (window.gsap) {
        gsap.from('.hist-enter > *', { opacity: 0, y: 20, stagger: 0.07, duration: 0.5, ease: 'power2.out' });
        gsap.from('.hist-chart', {
            opacity: 0,
            scale: 0.95,
            duration: 0.55,
            delay: 0.25,
            ease: 'power2.out',
            onComplete: function () {
                c1.update();
                c2.update();
                c3.update();
            }
        });
    }
})();
</script>
@endpush
