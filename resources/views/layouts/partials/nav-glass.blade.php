@php
    $u = auth()->user();
    $navInitials = '—';
    if ($u) {
        $parts = preg_split('/\s+/', trim($u->name));
        $navInitials = strtoupper(mb_substr($parts[0] ?? '?', 0, 1) . mb_substr($parts[1] ?? '', 0, 1));
        if ($navInitials === '') {
            $navInitials = '?';
        }
    }
    $onDashboard = $u && request()->routeIs('dashboard');
    $navSmokeLocked = false;
    if ($onDashboard && $u->settings) {
        $navSt = $u->settings;
        $navSmokeLocked = ($navSt->panic_locked_until && $navSt->panic_locked_until->isFuture())
            || ($navSt->focus_locked_until && $navSt->focus_locked_until->isFuture());
    }
    $navLinks = [];
    if ($u) {
        $navLinks[] = ['label' => __('Dashboard'), 'href' => route('dashboard'), 'active' => request()->routeIs('dashboard')];
        $navLinks[] = ['label' => __('Analytics'), 'href' => route('history'), 'active' => request()->routeIs('history')];
        $navLinks[] = ['label' => __('Leaderboard'), 'href' => route('leaderboard'), 'active' => request()->routeIs('leaderboard')];
        if ($u->isAdmin()) {
            $navLinks[] = ['label' => __('Admin'), 'href' => route('admin.users'), 'active' => request()->routeIs('admin.*')];
        }
        if ($u->isSuperAdmin()) {
            $navLinks[] = ['label' => __('Super'), 'href' => route('super.dashboard'), 'active' => request()->routeIs('super.*')];
        }
    } else {
        $navLinks[] = ['label' => __('Features'), 'href' => url('/') . '#features', 'active' => false];
        $navLinks[] = ['label' => __('How it works'), 'href' => url('/') . '#how-it-works', 'active' => false];
    }
@endphp
{{-- One bar for every screen size. Below 1024px the links live in the bottom dock instead. --}}
<header id="premium-nav" class="sx-topbar">
    <div class="sx-topbar__inner">
        <a href="{{ $u ? route('dashboard') : url('/') }}" class="sx-brand" aria-label="{{ config('app.name', 'Smokly X') }}">
            @include('layouts.partials.brand-wordmark')
        </a>

        <nav class="sx-topbar__links" aria-label="{{ __('Primary') }}">
            @foreach ($navLinks as $link)
                <a href="{{ $link['href'] }}" class="sx-navlink" @if($link['active']) aria-current="page" @endif>{{ $link['label'] }}</a>
            @endforeach
        </nav>

        <div class="sx-topbar__actions">
            @auth
                @if ($onDashboard)
                    <div class="sx-topbar__quick" id="nav-dash-actions-desktop">
                        <button type="button" class="sx-btn sx-btn--ghost sx-btn--sm js-btn-panic" aria-label="{{ __('Quit Now') }}">
                            <i data-lucide="wind" class="w-4 h-4" aria-hidden="true"></i>
                            <span>{{ __('Pause') }}</span>
                        </button>
                        <button type="button"
                            class="sx-btn sx-btn--primary sx-btn--sm js-btn-smoke @if($navSmokeLocked) opacity-50 cursor-not-allowed @endif"
                            aria-label="{{ __('I Smoked') }}"
                            aria-disabled="{{ $navSmokeLocked ? 'true' : 'false' }}"
                            data-smoke-locked="{{ $navSmokeLocked ? '1' : '0' }}">
                            <i data-lucide="plus" class="w-4 h-4" aria-hidden="true"></i>
                            <span>{{ __('Log') }}</span>
                        </button>
                    </div>
                    <button type="button" class="sx-iconbtn sx-topbar__mind js-nav-mind-reset" aria-label="{{ __('Mind reset') }}" title="{{ __('Mind reset') }}">
                        <i data-lucide="brain" aria-hidden="true"></i>
                    </button>
                @endif
                <button type="button" id="pwa-install-btn" class="sx-iconbtn" aria-label="{{ __('Install app') }}" title="{{ __('Install app') }}">
                    <i data-lucide="download" aria-hidden="true"></i>
                    <span class="sx-topbar__install-label">{{ __('Install app') }}</span>
                </button>
                <a href="{{ route('profile.edit') }}" class="sx-avatar" title="{{ $u->name }}" aria-label="{{ __('Profile') }}: {{ $u->name }}" @if(request()->routeIs('profile.*')) aria-current="page" @endif>{{ $navInitials }}</a>
                <form method="POST" action="{{ route('logout') }}" class="inline-flex m-0">
                    @csrf
                    <button type="submit" class="sx-iconbtn sx-iconbtn--danger" aria-label="{{ __('Log out') }}" title="{{ __('Log out') }}">
                        <i data-lucide="log-out" aria-hidden="true"></i>
                    </button>
                </form>
            @else
                <button type="button" id="pwa-install-btn" class="sx-iconbtn" aria-label="{{ __('Install app') }}" title="{{ __('Install app') }}">
                    <i data-lucide="download" aria-hidden="true"></i>
                    <span class="sx-topbar__install-label">{{ __('Install app') }}</span>
                </button>
                <a href="{{ route('login') }}" class="sx-navlink">{{ __('Log in') }}</a>
                @if (Route::has('register'))
                    <a href="{{ route('register') }}" class="sx-btn sx-btn--primary sx-btn--sm">{{ __('Start free') }}</a>
                @endif
            @endauth
        </div>
    </div>
</header>
