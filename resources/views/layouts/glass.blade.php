<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="light scroll-smooth">
<head>
    <meta charset="utf-8">
    @include('layouts.partials.viewport-mobile')
    @include('layouts.partials.head-common')
    @if (config('webpush.public_key'))
        <meta name="vapid-public-key" content="{{ config('webpush.public_key') }}">
    @endif
    <title>@yield('title', config('app.name', 'Smokly X'))</title>
    @vite(['resources/css/app.css', 'resources/js/app.js'])
    <script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js" crossorigin="anonymous" referrerpolicy="no-referrer"></script>
    @stack('head')
    <script src="https://unpkg.com/lucide@0.468.0/dist/umd/lucide.min.js" crossorigin="anonymous"></script>
</head>
<body @class(['glass-body', 'antialiased', 'has-mobile-dock' => auth()->check()]) @auth data-dashboard-url="{{ route('dashboard') }}" data-pwa-subscribe="{{ url('/subscribe') }}" data-pwa-logged-in="1" @endauth>
    <a href="#main" class="sx-skip-link">{{ __('Skip to content') }}</a>
    @auth
        @php
            $smoklyxPwaPromptStrings = [
                'title' => __('Install Smokly X'),
                'body' => __('Add the app to your home screen and turn on notifications for reminders and nudges.'),
                'install' => __('Install app'),
                'push' => __('Enable notifications'),
                'later' => __('Maybe later'),
                'ios' => __('On iPhone or iPad: tap Share, then “Add to Home Screen”.'),
            ];
        @endphp
        <script type="application/json" id="smoklyx-pwa-prompt-strings">@json($smoklyxPwaPromptStrings)</script>
    @endauth
    @include('layouts.partials.pwa-splash')
    @include('layouts.partials.nav-glass')
    <main id="main" class="glass-page">
        @if (session('status'))
            @php $flashStatus = session('status'); @endphp
            @if (! in_array($flashStatus, ['profile-updated', 'password-updated', 'verification-link-sent'], true))
                <div class="sx-flash" role="status">{{ $flashStatus }}</div>
            @endif
        @endif
        @if ($errors->any())
            <div class="sx-flash sx-flash--error" role="alert">
                <ul>@foreach ($errors->all() as $e)<li>{{ $e }}</li>@endforeach</ul>
            </div>
        @endif
        @yield('content')
    </main>
    @include('layouts.partials.footer-glass')
    @auth
        @include('layouts.partials.nav-bottom-mobile')
    @endauth
    <div id="alert-modal" class="fixed inset-0 z-50 hidden items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="alert-modal-text">
        <div class="modal-glass max-w-md w-full p-6 text-center">
            <p id="alert-modal-text" class="text-lg font-semibold text-on-glass"></p>
            <button type="button" id="alert-modal-close" class="btn-gradient mt-6">{{ __('OK') }}</button>
        </div>
    </div>
    <script>
        // Charts share the page's type and ink colours.
        if (window.Chart) {
            Chart.defaults.color = '#7A6F68';
            Chart.defaults.borderColor = 'rgba(35, 31, 29, 0.08)';
            Chart.defaults.font.family = "Inter, ui-sans-serif, system-ui, sans-serif";
            Chart.defaults.font.size = 12;
        }
    </script>
    @stack('scripts')
    <script>
        (function () {
            function runLucide() {
                if (window.lucide && typeof lucide.createIcons === 'function') {
                    lucide.createIcons({ attrs: { 'stroke-width': 2 } });
                }
            }
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', runLucide);
            } else {
                runLucide();
            }
        })();
    </script>
</body>
</html>
