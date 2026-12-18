@extends('layouts.glass')

@section('title', __('Add user') . ' — ' . config('app.name'))

@section('content')
<div class="mx-auto max-w-lg space-y-6 admin-user-form-enter">
    <a href="{{ route('admin.users') }}" class="text-sm text-indigo-600">← {{ __('Back to users') }}</a>
    <h1 class="text-2xl text-on-glass">{{ __('Add user') }}</h1>

    <form method="post" action="{{ route('admin.users.store') }}" class="glass-card space-y-4 p-6">
        @csrf
        <div>
            <label class="text-xs font-medium text-on-glass-muted">{{ __('Name') }}</label>
            <input type="text" name="name" value="{{ old('name') }}" required class="sx-input sx-input--sm mt-1 block w-full">
            @error('name')<p class="mt-1 text-sm text-red-500">{{ $message }}</p>@enderror
        </div>
        <div>
            <label class="text-xs font-medium text-on-glass-muted">{{ __('Email') }}</label>
            <input type="email" name="email" value="{{ old('email') }}" required autocomplete="username" class="sx-input sx-input--sm mt-1 block w-full">
            @error('email')<p class="mt-1 text-sm text-red-500">{{ $message }}</p>@enderror
        </div>
        <div>
            <label class="text-xs font-medium text-on-glass-muted">{{ __('Password') }}</label>
            <input type="password" name="password" required autocomplete="new-password" class="sx-input sx-input--sm mt-1 block w-full">
            @error('password')<p class="mt-1 text-sm text-red-500">{{ $message }}</p>@enderror
        </div>
        <div>
            <label class="text-xs font-medium text-on-glass-muted">{{ __('Confirm password') }}</label>
            <input type="password" name="password_confirmation" required autocomplete="new-password" class="sx-input sx-input--sm mt-1 block w-full">
        </div>
        <div>
            <label class="text-xs font-medium text-on-glass-muted">{{ __('Role') }}</label>
            <select name="role" required class="sx-select sx-select--sm mt-1 block w-full">
                @foreach($roles as $value => $label)
                    <option value="{{ $value }}" @selected(old('role') === $value)>{{ $label }}</option>
                @endforeach
            </select>
            @error('role')<p class="mt-1 text-sm text-red-500">{{ $message }}</p>@enderror
        </div>
        <div class="flex flex-wrap gap-3 pt-2">
            <button type="submit" class="btn-gradient text-sm py-2 px-5">{{ __('Create') }}</button>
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
