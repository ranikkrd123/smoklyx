<footer class="sx-footer">
    <div class="sx-footer__inner">
        <p class="sx-footer__motto">{{ __('Track mindfully. Improve gradually.') }}</p>
        <nav class="sx-footer__links" aria-label="{{ __('Footer') }}">
            @auth
                <a href="{{ route('dashboard') }}">{{ __('Dashboard') }}</a>
                <a href="{{ route('history') }}">{{ __('Analytics') }}</a>
                <a href="{{ route('leaderboard') }}">{{ __('Leaderboard') }}</a>
                <a href="{{ route('profile.edit') }}">{{ __('Profile') }}</a>
            @else
                <a href="{{ url('/') }}">{{ __('Home') }}</a>
                <a href="{{ route('login') }}">{{ __('Log in') }}</a>
                @if (Route::has('register'))
                    <a href="{{ route('register') }}">{{ __('Create account') }}</a>
                @endif
            @endauth
        </nav>
        <p class="sx-footer__note">&copy; {{ date('Y') }} {{ config('app.name', 'Smokly X') }} · {{ __('A self-tracking tool, not medical advice. If you want help quitting, talk to a doctor.') }}</p>
    </div>
</footer>
