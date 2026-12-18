@php
    $u = auth()->user();
    $dashUrl = route('dashboard');
    $adminHref = $u && $u->isSuperAdmin()
        ? route('super.dashboard')
        : ($u && $u->isAdmin() ? route('admin.users') : $dashUrl);
    $showAdminTab = $u && $u->isAdmin();

    $initialKey = '';
    if (request()->routeIs('dashboard')) {
        $initialKey = 'dashboard';
    } elseif (request()->routeIs('history')) {
        $initialKey = 'analytics';
    } elseif (request()->routeIs('admin.*') || request()->routeIs('super.*')) {
        $initialKey = 'admin';
    }

    $panicFabLocked = false;
    if ($u && request()->routeIs('dashboard') && $u->settings) {
        $navSt = $u->settings;
        $nowFab = now();
        $panicFabLocked = ($navSt->panic_locked_until && $navSt->panic_locked_until->gt($nowFab))
            || ($navSt->focus_locked_until && $navSt->focus_locked_until->gt($nowFab))
            || ($navSt->delay_locked_until && $navSt->delay_locked_until->gt($nowFab));
    }
@endphp
{{-- Phone / tablet navigation. The log button sits inside the dock so nothing floats over content. --}}
<div
    id="mobile-bottom-dock"
    class="mobile-bottom-dock"
    role="navigation"
    aria-label="{{ __('Main navigation') }}"
    data-initial-active="{{ $initialKey }}"
    data-dashboard-url="{{ $dashUrl }}"
>
    <div class="mobile-bottom-dock__inner">
        <div class="mobile-bottom-dock__track">
            <span class="mobile-nav-indicator" aria-hidden="true"></span>
            <a href="{{ $dashUrl }}" class="mobile-nav-item" data-nav-key="dashboard">
                <i data-lucide="home" aria-hidden="true"></i>
                <span>{{ __('Home') }}</span>
            </a>
            <a href="{{ route('history') }}" class="mobile-nav-item" data-nav-key="analytics">
                <i data-lucide="bar-chart-3" aria-hidden="true"></i>
                <span>{{ __('Trends') }}</span>
            </a>
            <div class="mobile-smoke-fab-wrap" id="mobile-smoke-fab-wrap">
                <button type="button" id="mobile-smoke-fab" class="mobile-smoke-fab" aria-label="{{ __('I Smoked') }}" @if($panicFabLocked) disabled @endif>
                    <i data-lucide="plus" aria-hidden="true"></i>
                </button>
            </div>
            <a href="{{ $dashUrl }}#section-calendar" class="mobile-nav-item" data-nav-key="calendar">
                <i data-lucide="calendar" aria-hidden="true"></i>
                <span>{{ __('Calendar') }}</span>
            </a>
            <a href="{{ $dashUrl }}#section-achievements" class="mobile-nav-item" data-nav-key="achievements">
                <i data-lucide="award" aria-hidden="true"></i>
                <span>{{ __('Badges') }}</span>
            </a>
            @if($showAdminTab)
                <a href="{{ $adminHref }}" class="mobile-nav-item" data-nav-key="admin">
                    <i data-lucide="shield" aria-hidden="true"></i>
                    <span>{{ __('Admin') }}</span>
                </a>
            @endif
        </div>
    </div>
</div>
