<section class="profile-premium-animate profile-premium-card profile-premium-danger-zone p-5 sm:p-6">
    <div class="flex gap-4 mb-4">
        <div class="profile-premium-icon !bg-red-100 !text-red-700">
            <i data-lucide="trash-2" class="w-5 h-5" aria-hidden="true"></i>
        </div>
        <div class="min-w-0">
            <h2 class="text-lg font-semibold text-on-glass">{{ __('Delete account') }}</h2>
            <p class="text-sm text-on-glass-muted mt-0.5">
                {{ __('Permanently remove your account and associated data. This cannot be undone.') }}
            </p>
        </div>
    </div>

    <button
        type="button"
        class="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-100 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-500/25 transition-colors"
        x-data=""
        x-on:click.prevent="$dispatch('open-modal', 'confirm-user-deletion')"
    >
        <i data-lucide="alert-triangle" class="w-4 h-4 shrink-0" aria-hidden="true"></i>
        {{ __('Delete account') }}
    </button>

    <x-modal name="confirm-user-deletion" :show="$errors->userDeletion->isNotEmpty()" focusable variant="glass">
        <form method="post" action="{{ route('profile.destroy') }}" class="p-6 sm:p-8">
            @csrf
            @method('delete')

            <div class="flex h-11 w-11 items-center justify-center rounded-xl bg-red-100 text-red-700 mb-4">
                <i data-lucide="alert-circle" class="w-6 h-6" aria-hidden="true"></i>
            </div>

            <h2 class="text-lg font-semibold text-on-glass">
                {{ __('Are you sure?') }}
            </h2>

            <p class="mt-2 text-sm text-on-glass-muted leading-relaxed">
                {{ __('Once your account is deleted, all of its resources and data will be permanently deleted. Enter your password to confirm.') }}
            </p>

            <div class="mt-6">
                <label for="password" class="profile-premium-label">{{ __('Password') }}</label>
                <input
                    id="password"
                    name="password"
                    type="password"
                    class="profile-premium-input"
                    placeholder="{{ __('Current password') }}"
                    autocomplete="current-password"
                />
                <x-input-error :messages="$errors->userDeletion->get('password')" class="mt-2 !text-red-600" />
            </div>

            <div class="mt-8 flex flex-wrap justify-end gap-3">
                <button
                    type="button"
                    class="rounded-xl border border-ink-200 bg-ink-50 px-4 py-2.5 text-sm font-medium text-on-glass hover:bg-ink-100 transition-colors"
                    x-on:click="$dispatch('close')"
                >
                    {{ __('Cancel') }}
                </button>
                <button
                    type="submit"
                    class="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition-colors"
                >
                    {{ __('Delete forever') }}
                </button>
            </div>
        </form>
    </x-modal>
</section>
