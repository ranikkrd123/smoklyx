@extends('layouts.glass')

@section('title', __('Leaderboard') . ' — ' . config('app.name'))

@section('content')
<div class="space-y-8 lb-enter">
    <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
            <h1 class="text-3xl text-on-glass">{{ __('Community leaderboard') }}</h1>
            <p class="text-on-glass-muted mt-1">{{ __('Ranked by this week’s logs. Names and weekly totals are visible to other signed-in members.') }}</p>
        </div>
        <a href="{{ route('dashboard') }}" class="sx-btn sx-btn--ghost sx-btn--sm">&larr; {{ __('Back to dashboard') }}</a>
    </div>

    <div class="grid lg:grid-cols-2 gap-6">
        <div class="glass-card p-5 card-hover">
            <h2 class="text-lg font-semibold text-on-glass mb-4">{{ __('Least cigarettes (this week)') }}</h2>
            <ol class="space-y-2">
                @foreach($least as $i => $row)
                    <li class="flex justify-between items-center gap-3 text-on-glass text-sm py-2.5 border-b border-ink-100 last:border-0">
                        <span><span class="text-on-glass-muted w-8 inline-block tabular-nums">#{{ $i + 1 }}</span> {{ $row['user']->name }}</span>
                        <span class="font-semibold">{{ (int) $row['score'] }}</span>
                    </li>
                @endforeach
            </ol>
        </div>
        <div class="glass-card p-5 card-hover">
            <h2 class="text-lg font-semibold text-on-glass mb-4">{{ __('Most improved (vs prior week)') }}</h2>
            <ol class="space-y-2">
                @forelse($improved as $i => $row)
                    <li class="flex justify-between items-center gap-3 text-on-glass text-sm py-2.5 border-b border-ink-100 last:border-0">
                        <span><span class="text-on-glass-muted w-8 inline-block tabular-nums">#{{ $i + 1 }}</span> {{ $row['user']->name }}</span>
                        <span class="font-semibold text-emerald-600">−{{ $row['improvement'] }} / {{ __('day') }}</span>
                    </li>
                @empty
                    <li class="text-on-glass-muted text-sm">{{ __('Not enough data yet.') }}</li>
                @endforelse
            </ol>
        </div>
    </div>
</div>
@endsection

@push('scripts')
<script>
    if (window.gsap) gsap.from('.lb-enter > *', { opacity: 0, y: 20, stagger: 0.08, duration: 0.5, ease: 'power2.out' });
</script>
@endpush
