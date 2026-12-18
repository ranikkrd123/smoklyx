<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="light scroll-smooth">
    <head>
        <meta charset="utf-8">
        @include('layouts.partials.viewport-mobile')
        @include('layouts.partials.head-common')
        <title>{{ config('app.name', 'Smokly X') }}</title>
        @vite(['resources/css/app.css', 'resources/js/app.js'])
        <script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js" crossorigin="anonymous"></script>
        <script src="https://unpkg.com/lucide@0.468.0/dist/umd/lucide.min.js" crossorigin="anonymous"></script>
    </head>
    <body class="glass-body antialiased">
        @include('layouts.partials.nav-glass')
        <main id="main" class="sx-guest">
            <div class="glass-card sx-guest__card guest-card">
                {{ $slot }}
            </div>
        </main>
        <script>
            if (window.gsap) gsap.from('.guest-card', { y: 16, duration: 0.45, ease: 'power2.out' });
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
