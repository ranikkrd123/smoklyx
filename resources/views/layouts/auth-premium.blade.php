<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="light scroll-smooth">
<head>
    <meta charset="utf-8">
    @include('layouts.partials.viewport-mobile')
    @include('layouts.partials.head-common')
    <title>@yield('title', config('app.name', 'Smokly X'))</title>
    @vite(['resources/css/app.css', 'resources/js/register-premium.js'])
    <script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js" crossorigin="anonymous" referrerpolicy="no-referrer"></script>
    <script src="https://unpkg.com/lucide@0.468.0/dist/umd/lucide.min.js" crossorigin="anonymous"></script>
</head>
<body class="auth-premium-body antialiased">
    @include('layouts.partials.pwa-splash')
    {{-- Sign-in pages are a quiet two-column sheet: a reassuring note on one side, the form on the other. --}}
    <div class="sx-auth">
        <aside class="sx-auth__aside">
            <a href="{{ url('/') }}" class="sx-brand sx-auth__brand" aria-label="{{ config('app.name', 'Smokly X') }}">
                @include('layouts.partials.brand-wordmark')
            </a>
            <div class="sx-auth__note reg-visual-headline">
                <p class="sx-eyebrow">@yield('aside_eyebrow', __('One day at a time'))</p>
                <h1 class="sx-auth__headline">@yield('aside_title', __('You don’t have to quit today. You just have to notice.'))</h1>
                <p class="sx-auth__sub reg-visual-subtext">@yield('aside_text', __('Count honestly, stretch the gaps, and let the numbers come down at your pace.'))</p>
            </div>
            <ul class="sx-auth__points">
                <li><i data-lucide="mouse-pointer-click" aria-hidden="true"></i><span>{{ __('Log a cigarette in one tap') }}</span></li>
                <li><i data-lucide="heart" aria-hidden="true"></i><span>{{ __('No guilt, no lectures') }}</span></li>
                <li><i data-lucide="smartphone" aria-hidden="true"></i><span>{{ __('Works on any phone, installs like an app') }}</span></li>
            </ul>
        </aside>

        <main id="main" class="sx-auth__main">
            <a href="{{ url('/') }}" class="sx-brand sx-auth__brand-mobile" aria-label="{{ config('app.name', 'Smokly X') }}">
                @include('layouts.partials.brand-wordmark')
            </a>
            <div class="sx-auth__card reg-card-animate">
                @yield('content')
            </div>
            <p class="sx-auth__back"><a href="{{ url('/') }}">&larr; {{ __('Back to home') }}</a></p>
        </main>
    </div>
</body>
</html>
