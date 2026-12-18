<section class="profile-premium-animate profile-premium-card p-5 sm:p-6">
    <div class="flex gap-4 mb-6">
        <div class="profile-premium-icon">
            <i data-lucide="user" class="w-5 h-5" aria-hidden="true"></i>
        </div>
        <div class="min-w-0">
            <h2 class="text-lg font-semibold text-on-glass">{{ __('Profile information') }}</h2>
            <p class="text-sm text-on-glass-muted mt-0.5">{{ __('Update your name and email.') }}</p>
        </div>
    </div>

    <form id="send-verification" method="post" action="{{ route('verification.send') }}">
        @csrf
    </form>

    <form method="post" action="{{ route('profile.update') }}" class="space-y-5">
        @csrf
        @method('patch')

        <div>
            <label class="profile-premium-label" for="name">{{ __('Name') }}</label>
            <input
                id="name"
                name="name"
                type="text"
                class="profile-premium-input"
                value="{{ old('name', $user->name) }}"
                required
                autofocus
                autocomplete="name"
            />
            <x-input-error class="mt-2 !text-red-600" :messages="$errors->get('name')" />
        </div>

        <div>
            <label class="profile-premium-label" for="email">{{ __('Email') }}</label>
            <input
                id="email"
                name="email"
                type="email"
                class="profile-premium-input"
                value="{{ old('email', $user->email) }}"
                required
                autocomplete="username"
            />
            <x-input-error class="mt-2 !text-red-600" :messages="$errors->get('email')" />

            @if ($user instanceof \Illuminate\Contracts\Auth\MustVerifyEmail && ! $user->hasVerifiedEmail())
                <div class="mt-3 rounded-xl border border-amber-200 bg-amber-100 px-3 py-2.5">
                    <p class="text-sm text-on-glass">
                        {{ __('Your email address is unverified.') }}
                        <button type="submit" form="send-verification" class="underline font-medium text-amber-700 hover:text-amber-900 ml-1">
                            {{ __('Resend verification email') }}
                        </button>
                    </p>
                    @if (session('status') === 'verification-link-sent')
                        <p class="mt-2 text-sm font-medium text-emerald-700">
                            {{ __('A new verification link has been sent to your email address.') }}
                        </p>
                    @endif
                </div>
            @endif
        </div>

        <div class="flex flex-wrap items-center gap-3 pt-1">
            <button type="submit" class="btn-gradient text-sm font-semibold py-2.5 px-6 rounded-full">
                {{ __('Save changes') }}
            </button>
            @if (session('status') === 'profile-updated')
                <p
                    x-data="{ show: true }"
                    x-show="show"
                    x-transition
                    x-init="setTimeout(() => show = false, 2500)"
                    class="text-sm font-medium text-emerald-600"
                >{{ __('Saved.') }}</p>
            @endif
        </div>
    </form>
</section>
