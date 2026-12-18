@extends('layouts.glass')

@section('title', __('Edit user') . ' — ' . config('app.name'))

@section('content')
<div class="mx-auto max-w-lg space-y-6 admin-user-form-enter">
    <a href="{{ route('admin.users') }}" class="text-sm text-indigo-600">← {{ __('Back to users') }}</a>
    <h1 class="text-2xl text-on-glass">{{ __('Edit user') }}: {{ $editUser->name }}</h1>

    <form method="post" action="{{ route('admin.users.update', $editUser) }}" class="glass-card space-y-4 p-6">
        @csrf
        @method('PATCH')
        <div>
            <label class="text-xs font-medium text-on-glass-muted">{{ __('Name') }}</label>
            <input type="text" name="name" value="{{ old('name', $editUser->name) }}" required class="mt-1 block w-full rounded-xl border border-ink-200 bg-ink-50 px-3 py-2 text-on-glass">
            @error('name')<p class="mt-1 text-sm text-red-500">{{ $message }}</p>@enderror
        </div>
        <div>
            <label class="text-xs font-medium text-on-glass-muted">{{ __('Email') }}</label>
            <input type="email" name="email" value="{{ old('email', $editUser->email) }}" required autocomplete="username" class="mt-1 block w-full rounded-xl border border-ink-200 bg-ink-50 px-3 py-2 text-on-glass">
            @error('email')<p class="mt-1 text-sm text-red-500">{{ $message }}</p>@enderror
        </div>
        @if(count($roles) > 0)
            <div>
                <label class="text-xs font-medium text-on-glass-muted">{{ __('Role') }}</label>
                <select name="role" required class="sx-select sx-select--sm mt-1 block w-full">
                    @foreach($roles as $value => $label)
                        <option value="{{ $value }}" @selected(old('role', $editUser->role) === $value)>{{ $label }}</option>
                    @endforeach
                </select>
                @error('role')<p class="mt-1 text-sm text-red-500">{{ $message }}</p>@enderror
            </div>
        @endif
        @if(! $editUser->isSuperAdmin())
            <div class="flex items-center gap-2 pt-1">
                <input type="hidden" name="is_disabled" value="0">
                <input type="checkbox" name="is_disabled" id="is_disabled" value="1" class="rounded border-ink-200 text-indigo-600 focus:ring-indigo-500" @checked(old('is_disabled', $editUser->is_disabled))>
                <label for="is_disabled" class="text-sm text-on-glass">{{ __('Account disabled') }}</label>
            </div>
        @endif
        <div>
            <label class="text-xs font-medium text-on-glass-muted">{{ __('New password') }} <span class="font-normal opacity-70">({{ __('leave blank to keep') }})</span></label>
            <input type="password" name="password" autocomplete="new-password" class="sx-input sx-input--sm mt-1 block w-full">
            @error('password')<p class="mt-1 text-sm text-red-500">{{ $message }}</p>@enderror
        </div>
        <div>
            <label class="text-xs font-medium text-on-glass-muted">{{ __('Confirm new password') }}</label>
            <input type="password" name="password_confirmation" autocomplete="new-password" class="sx-input sx-input--sm mt-1 block w-full">
        </div>
        <div class="flex flex-wrap gap-3 pt-2">
            <button type="submit" class="btn-gradient text-sm py-2 px-5">{{ __('Save') }}</button>
            <a href="{{ route('admin.users') }}" class="rounded-full border border-ink-200 px-4 py-2 text-sm text-on-glass hover:bg-ink-100">{{ __('Cancel') }}</a>
        </div>
    </form>
</div>
@endsection

@push('scripts')
<script>
    if (window.gsap) gsap.from('.admin-user-form-enter > *', { opacity: 0, y: 14, stagger: 0.06, duration: 0.4, ease: 'power2.out' });
</script>
@endpush
