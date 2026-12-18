@extends('layouts.auth-premium')

@section('title', __('Create account') . ' — ' . config('app.name', 'Smokly X'))

@section('content')
    <p class="sx-eyebrow">{{ __('Start your journey today') }}</p>
    <h2 class="sx-auth__title">{{ __('Create account') }}</h2>
    <p class="sx-auth__lead">{{ __('Takes about a minute. Free, and you track on your own terms.') }}</p>

    <form method="POST" action="{{ route('register') }}" id="register-premium-form" class="sx-auth__form">
        @csrf

        <div class="sx-field">
            <label class="sx-label" for="name">{{ __('Name') }}</label>
            <input id="name" class="sx-input" type="text" name="name" value="{{ old('name') }}" required autofocus autocomplete="name" placeholder="{{ __('Your name') }}">
            @error('name')
                <p class="sx-error" role="alert">{{ $message }}</p>
            @enderror
        </div>

        <div class="sx-field">
            <label class="sx-label" for="email">{{ __('Email') }}</label>
            <input id="email" class="sx-input" type="email" name="email" value="{{ old('email') }}" required autocomplete="username" inputmode="email" placeholder="you@example.com">
            @error('email')
                <p class="sx-error" role="alert">{{ $message }}</p>
            @enderror
        </div>

        @include('auth.partials.password-field', ['id' => 'password', 'name' => 'password', 'label' => __('Password'), 'autocomplete' => 'new-password', 'hint' => __('At least 8 characters.')])
        @include('auth.partials.password-field', ['id' => 'password_confirmation', 'name' => 'password_confirmation', 'label' => __('Confirm Password'), 'autocomplete' => 'new-password'])

        <button type="submit" class="sx-btn sx-btn--primary sx-btn--lg sx-btn--block">{{ __('Create Account') }}</button>
        <p class="sx-auth__fine">{{ __('Small steps = Big change') }}</p>
    </form>

    @include('auth.partials.google')

    <p class="sx-auth__switch">
        {{ __('Already have an account?') }}
        <a href="{{ route('login') }}">{{ __('Log in') }}</a>
    </p>
@endsection
