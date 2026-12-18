@extends('layouts.glass')

@section('title', __('Profile') . ' — ' . config('app.name'))

@push('head')
@vite(['resources/js/profile-premium.js'])
@endpush

@section('content')
@php
    $parts = preg_split('/\s+/', trim($user->name));
    $profileInitials = strtoupper(mb_substr($parts[0] ?? '?', 0, 1) . mb_substr($parts[1] ?? '', 0, 1));
    if ($profileInitials === '') {
        $profileInitials = '?';
    }
@endphp
<div class="profile-premium-root mx-auto space-y-6 sm:space-y-8 pb-4">
    <div class="profile-premium-animate profile-premium-hero p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5">
        <div class="profile-premium-avatar" aria-hidden="true">{{ $profileInitials }}</div>
        <div class="min-w-0 flex-1">
            <p class="text-xs font-semibold uppercase tracking-widest text-indigo-700 mb-1">{{ __('Account') }}</p>
            <h1 class="text-2xl sm:text-3xl text-on-glass">{{ $user->name }}</h1>
            <p class="text-sm text-on-glass-muted mt-1 truncate">{{ $user->email }}</p>
            <div class="mt-4 flex flex-wrap gap-2">
                <a href="{{ route('dashboard') }}" class="inline-flex items-center gap-2 rounded-full border border-ink-200 bg-ink-50 px-3 py-1.5 text-xs font-medium text-on-glass hover:bg-ink-100 transition-colors">
                    <i data-lucide="layout-dashboard" class="w-3.5 h-3.5" aria-hidden="true"></i>
                    {{ __('Back to dashboard') }}
                </a>
            </div>
        </div>
    </div>

    <div class="space-y-5 sm:space-y-6">
        @include('profile.partials.update-profile-information-form')
        @include('profile.partials.update-password-form')
        @include('profile.partials.delete-user-form')
    </div>

    <div class="profile-premium-animate profile-premium-card p-5 sm:p-6">
        <div class="flex gap-4">
            <div class="profile-premium-icon !bg-amber-100 !text-amber-700">
                <i data-lucide="sparkles" class="w-5 h-5" aria-hidden="true"></i>
            </div>
            <div class="min-w-0 flex-1">
                <h2 class="text-base font-semibold text-on-glass">{{ __('Guided tour') }}</h2>
                <p class="text-sm text-on-glass-muted mt-1">{{ __('Run the dashboard walkthrough again. You will be redirected to the dashboard when the tour starts.') }}</p>
                <form method="post" action="{{ route('onboarding.restart') }}" class="mt-4">
                    @csrf
                    <button type="submit" class="inline-flex items-center gap-2 rounded-xl border border-ink-200 bg-ink-50 px-4 py-2.5 text-sm font-medium text-on-glass hover:bg-ink-100 transition-colors">
                        <i data-lucide="play-circle" class="w-4 h-4" aria-hidden="true"></i>
                        {{ __('Restart tour') }}
                    </button>
                </form>
            </div>
        </div>
    </div>
</div>
@endsection
