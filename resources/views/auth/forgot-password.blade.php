@extends('layouts.auth-premium')

@section('title', __('Forgot password') . ' — ' . config('app.name', 'Smokly X'))
@section('aside_eyebrow', __('Password recovery'))
@section('aside_title', __('It happens to everyone.'))
@section('aside_text', __('We’ll email you a link to choose a new password. Your log stays exactly as you left it.'))

@section('content')
    <p class="sx-eyebrow">{{ __('Password recovery') }}</p>
    <h2 class="sx-auth__title">{{ __('Forgot password?') }}</h2>
    <p class="sx-auth__lead">{{ __('No problem. Enter your email and we will send you a reset link.') }}</p>

    @if (session('status'))
        <p class="sx-flash" role="status">{{ session('status') }}</p>
    @endif

    <form method="POST" action="{{ route('password.email') }}" id="forgot-password-premium-form" class="sx-auth__form">
        @csrf

        <div class="sx-field">
            <label class="sx-label" for="email">{{ __('Email') }}</label>
            <input id="email" class="sx-input" type="email" name="email" value="{{ old('email') }}" required autofocus autocomplete="username" inputmode="email" placeholder="you@example.com">
            @error('email')
                <p class="sx-error" role="alert">{{ $message }}</p>
            @enderror
        </div>

        <button type="submit" class="sx-btn sx-btn--primary sx-btn--lg sx-btn--block">{{ __('Email Password Reset Link') }}</button>
    </form>

    <p class="sx-auth__switch">
        <a href="{{ route('login') }}">{{ __('Back to log in') }}</a>
    </p>
@endsection
