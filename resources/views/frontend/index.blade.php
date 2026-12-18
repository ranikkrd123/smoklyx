@extends('frontend.layout')

@section('title', config('app.name') . ' — ' . __('Smoke a little less than yesterday'))

@section('content')
@php
    $ctaHref = auth()->check() ? route('dashboard') : (Route::has('register') ? route('register') : route('login'));
    $ctaLabel = auth()->check() ? __('Go to dashboard') : __('Start tracking free');

    $steps = [
        ['icon' => 'plus-circle', 'title' => __('Log it, honestly'), 'desc' => __('One tap when you smoke. Pick what set it off — stress, boredom, after food, company or plain habit.')],
        ['icon' => 'timer', 'title' => __('Watch the gap'), 'desc' => __('A live timer shows how long it has been since the last one. Set a gap you want to hold and see how close you get.')],
        ['icon' => 'trending-down', 'title' => __('Bring the number down'), 'desc' => __('Set a daily limit or a gradual plan. The calendar turns green on the days you stayed under it.')],
    ];

    $features = [
        ['icon' => 'target', 'tone' => 'clay', 'title' => __('A daily limit you choose'), 'desc' => __('See how many you have left today, and a gentle nudge before you reach it.')],
        ['icon' => 'wind', 'tone' => 'sage', 'title' => __('A pause for cravings'), 'desc' => __('Start a 5, 10 or 15 minute delay, or breathe with the circle until the urge passes.')],
        ['icon' => 'lightbulb', 'tone' => 'amber', 'title' => __('Patterns, not lectures'), 'desc' => __('Your busiest hours and most common triggers, worked out from your own log.')],
        ['icon' => 'wallet', 'tone' => 'sage', 'title' => __('What it costs you'), 'desc' => __('Money spent today and this month, and a savings goal to aim the difference at.')],
        ['icon' => 'calendar-days', 'tone' => 'clay', 'title' => __('A month at a glance'), 'desc' => __('Green, amber and red days on one calendar, so a rough day stays one day.')],
        ['icon' => 'award', 'tone' => 'amber', 'title' => __('Small wins that count'), 'desc' => __('Badges, streaks and levels for the things that are actually hard: waiting and staying under.')],
    ];
@endphp

    {{-- Hero --}}
    <section class="fe-hero">
        <div class="fe-hero__copy">
            <p class="sx-eyebrow fe-hero-reveal">{{ __('For people who smoke and want to smoke less') }}</p>
            <h1 class="sx-display fe-hero-reveal">{{ __('Smoke a little less than yesterday.') }}</h1>
            <p class="sx-lead fe-hero-reveal">{{ __('Smokly X is a quiet counter for your cigarettes. Log each one in a tap, watch the gaps between them grow, and cut down at a pace you can actually keep.') }}</p>
            <div class="fe-hero__cta fe-hero-reveal">
                <a href="{{ $ctaHref }}" class="sx-btn sx-btn--primary sx-btn--lg">{{ $ctaLabel }}</a>
                <a href="#how-it-works" class="sx-btn sx-btn--ghost sx-btn--lg">{{ __('See how it works') }}</a>
            </div>
            <ul class="fe-hero__notes fe-hero-reveal">
                <li><i data-lucide="check" aria-hidden="true"></i>{{ __('Free to start') }}</li>
                <li><i data-lucide="check" aria-hidden="true"></i>{{ __('No guilt, no lectures') }}</li>
                <li><i data-lucide="check" aria-hidden="true"></i>{{ __('Installs like an app') }}</li>
            </ul>
        </div>

        {{-- An illustration of the dashboard, not real data --}}
        <figure class="fe-sample fe-hero-reveal" aria-label="{{ __('Example of a day in Smokly X') }}">
            <div class="fe-sample__card">
                <div class="fe-sample__head">
                    <span class="sx-pill sx-pill--sage">{{ __('Under your limit') }}</span>
                    <span class="fe-sample__date">{{ __('Example day') }}</span>
                </div>
                <p class="fe-sample__count"><strong>6</strong><span>{{ __('of 10 today') }}</span></p>
                <div class="sx-progress" aria-hidden="true"><span style="width: 60%"></span></div>
                <dl class="fe-sample__stats">
                    <div><dt>{{ __('Since the last one') }}</dt><dd>2h 14m</dd></div>
                    <div><dt>{{ __('Longest gap today') }}</dt><dd>3h 05m</dd></div>
                </dl>
                <div class="fe-sample__week" aria-hidden="true">
                    @foreach ([['M', 92], ['T', 84], ['W', 88], ['T', 70], ['F', 74], ['S', 58], ['S', 46]] as [$day, $h])
                        <div class="fe-sample__bar"><span style="height: {{ $h }}%"></span><em>{{ $day }}</em></div>
                    @endforeach
                </div>
            </div>
            <div class="fe-sample__chip">
                <i data-lucide="wind" aria-hidden="true"></i>
                <span>{{ __('Craving? Wait 10 minutes with me.') }}</span>
            </div>
        </figure>
    </section>

    {{-- How it works --}}
    <section id="how-it-works" class="fe-section fe-reveal">
        <header class="fe-section__head">
            <p class="sx-eyebrow">{{ __('How it works') }}</p>
            <h2 class="sx-h2">{{ __('Three small habits. That’s the whole method.') }}</h2>
        </header>
        <ol class="fe-steps">
            @foreach ($steps as $i => $step)
                <li class="fe-step">
                    <span class="fe-step__num" aria-hidden="true">{{ $i + 1 }}</span>
                    <i data-lucide="{{ $step['icon'] }}" class="fe-step__icon" aria-hidden="true"></i>
                    <h3 class="sx-h4">{{ $step['title'] }}</h3>
                    <p>{{ $step['desc'] }}</p>
                </li>
            @endforeach
        </ol>
    </section>

    {{-- Features --}}
    <section id="features" class="fe-section fe-reveal">
        <header class="fe-section__head">
            <p class="sx-eyebrow">{{ __('What’s inside') }}</p>
            <h2 class="sx-h2">{{ __('Tools for the hard minutes') }}</h2>
            <p class="sx-lead">{{ __('Everything is built around one idea: the urge passes if you give it a little time.') }}</p>
        </header>
        <div class="fe-features">
            @foreach ($features as $f)
                <article class="fe-feature">
                    <span class="fe-feature__icon fe-feature__icon--{{ $f['tone'] }}"><i data-lucide="{{ $f['icon'] }}" aria-hidden="true"></i></span>
                    <h3 class="fe-feature__title">{{ $f['title'] }}</h3>
                    <p class="fe-feature__desc">{{ $f['desc'] }}</p>
                </article>
            @endforeach
        </div>
    </section>

    {{-- A plain-spoken note instead of invented testimonials --}}
    <section class="fe-section fe-reveal">
        <div class="fe-letter">
            <p class="sx-eyebrow">{{ __('A note before you start') }}</p>
            <blockquote>
                <p>{{ __('Most people don’t stop in one go. They cut down, slip, and cut down again. This app is built for that — it never calls a bad day a failure, it just shows you tomorrow’s number.') }}</p>
            </blockquote>
            <p class="fe-letter__foot">{{ __('Smokly X is a tracking tool, not medical treatment. If you want help quitting, a doctor or a quit line can give you support this app can’t.') }}</p>
        </div>
    </section>

    {{-- Final CTA --}}
    <section class="fe-cta fe-reveal">
        <h2 class="sx-h2">{{ __('Start with today’s count.') }}</h2>
        <p>{{ __('It takes a minute to set up, and the first thing you’ll see is where you actually stand.') }}</p>
        <a href="{{ $ctaHref }}" class="sx-btn sx-btn--ink sx-btn--lg">{{ auth()->check() ? __('Open dashboard') : __('Get started free') }}</a>
    </section>
@endsection
