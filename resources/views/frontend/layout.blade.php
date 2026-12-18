<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="light scroll-smooth">
<head>
    <meta charset="utf-8">
    @include('layouts.partials.viewport-mobile')
    @include('layouts.partials.head-common')
    <title>@yield('title', config('app.name'))</title>
    <meta name="description" content="@yield('description', __('A calm, private way to count your cigarettes, stretch the time between them and cut down at your own pace.'))">
    @vite(['resources/css/app.css', 'resources/js/app.js', 'resources/js/frontend-landing.js'])
    <script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js" crossorigin="anonymous" referrerpolicy="no-referrer"></script>
    @stack('head')
    <script src="https://unpkg.com/lucide@0.468.0/dist/umd/lucide.min.js" crossorigin="anonymous"></script>
</head>
<body class="glass-body fe-landing-body antialiased">
    <a href="#main" class="sx-skip-link">{{ __('Skip to content') }}</a>
    @include('layouts.partials.nav-glass')
    <main id="main" class="fe-landing-main">
        @yield('content')
    </main>
    @include('layouts.partials.footer-glass')
    @stack('scripts')
</body>
</html>
