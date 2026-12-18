@extends('layouts.auth-premium')

@section('title', __('Log in') . ' — ' . config('app.name', 'Smokly X'))
@section('aside_eyebrow', __('Welcome back'))
@section('aside_title', __('Good to see you again.'))
@section('aside_text', __('Whatever today looked like, logging it is the win. Let’s pick up where you left off.'))

@section('content')
    <p class="sx-eyebrow">{{ __('Welcome back') }}</p>
    <h2 class="sx-auth__title">{{ __('Log in') }}</h2>
    <p class="sx-auth__lead">{{ __('Sign in to continue your journey.') }}</p>

    @if (session('status'))
        <p class="sx-flash" role="status">{{ session('status') }}</p>
    @endif

    <form method="POST" action="{{ route('login') }}" id="login-premium-form" class="sx-auth__form">
        @csrf

        <div class="sx-field">
            <label class="sx-label" for="email">{{ __('Email') }}</label>
            <input id="email" class="sx-input" type="email" name="email" value="{{ old('email') }}" required autofocus autocomplete="username" inputmode="email" placeholder="you@example.com">
            @error('email')
                <p class="sx-error" role="alert">{{ $message }}</p>
            @enderror
        </div>

        @include('auth.partials.password-field', ['id' => 'password', 'name' => 'password', 'label' => __('Password'), 'autocomplete' => 'current-password'])

        <div class="sx-auth__row">
            <label class="sx-check" for="remember_me">
                <input id="remember_me" type="checkbox" name="remember">
                <span>{{ __('Remember me') }}</span>
            </label>
            @if (Route::has('password.request'))
                <a class="sx-auth__link" href="{{ route('password.request') }}">{{ __('Forgot password?') }}</a>
            @endif
        </div>

        <button type="submit" class="sx-btn sx-btn--primary sx-btn--lg sx-btn--block">{{ __('Log in') }}</button>
    </form>

    @include('auth.partials.google')

    <p class="sx-auth__switch">
        {{ __('Need an account?') }}
        <a href="{{ route('register') }}">{{ __('Create account') }}</a>
    </p>
@endsection
