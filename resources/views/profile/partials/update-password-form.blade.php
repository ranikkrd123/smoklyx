<section class="profile-premium-animate profile-premium-card p-5 sm:p-6">
    <div class="flex gap-4 mb-6">
        <div class="profile-premium-icon">
            <i data-lucide="key" class="w-5 h-5" aria-hidden="true"></i>
        </div>
        <div class="min-w-0">
            <h2 class="text-lg font-semibold text-on-glass">{{ __('Update password') }}</h2>
            <p class="text-sm text-on-glass-muted mt-0.5">{{ __('Use a long, unique password. You can change it anytime.') }}</p>
        </div>
    </div>

    <form method="post" action="{{ route('password.update') }}" class="space-y-5">
        @csrf
        @method('put')

        <div>
            <label class="profile-premium-label" for="update_password_current_password">{{ __('Current password') }}</label>
            <input
                id="update_password_current_password"
                name="current_password"
                type="password"
                class="profile-premium-input"
                autocomplete="current-password"
            />
            <x-input-error :messages="$errors->updatePassword->get('current_password')" class="mt-2 !text-red-600" />
        </div>

        <div>
            <label class="profile-premium-label" for="update_password_password">{{ __('New password') }}</label>
            <input
                id="update_password_password"
                name="password"
                type="password"
                class="profile-premium-input"
                autocomplete="new-password"
            />
            <x-input-error :messages="$errors->updatePassword->get('password')" class="mt-2 !text-red-600" />
        </div>

        <div>
            <label class="profile-premium-label" for="update_password_password_confirmation">{{ __('Confirm new password') }}</label>
            <input
                id="update_password_password_confirmation"
                name="password_confirmation"
                type="password"
                class="profile-premium-input"
                autocomplete="new-password"
            />
            <x-input-error :messages="$errors->updatePassword->get('password_confirmation')" class="mt-2 !text-red-600" />
        </div>

        <div class="flex flex-wrap items-center gap-3 pt-1">
            <button type="submit" class="btn-gradient text-sm font-semibold py-2.5 px-6 rounded-full">
                {{ __('Update password') }}
            </button>
            @if (session('status') === 'password-updated')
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
