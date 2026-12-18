@extends('layouts.glass')

@section('title', __('Admins') . ' — ' . config('app.name'))

@section('content')
<div class="space-y-8 max-w-2xl">
    <div class="flex justify-between items-center">
        <h1 class="text-3xl text-on-glass">{{ __('Administrators') }}</h1>
        <a href="{{ route('super.dashboard') }}" class="text-sm text-indigo-600">{{ __('Overview') }}</a>
    </div>

    <div class="glass-card p-6 card-hover">
        <h2 class="text-lg font-semibold text-on-glass mb-4">{{ __('Create admin') }}</h2>
        <form method="post" action="{{ route('super.admins.store') }}" class="space-y-4">
            @csrf
            <div>
                <label class="text-xs text-on-glass-muted">{{ __('Name') }}</label>
                <input type="text" name="name" value="{{ old('name') }}" required class="sx-input sx-input--sm mt-1 w-full">
            </div>
            <div>
                <label class="text-xs text-on-glass-muted">{{ __('Email') }}</label>
                <input type="email" name="email" value="{{ old('email') }}" required class="sx-input sx-input--sm mt-1 w-full">
            </div>
            <div>
                <label class="text-xs text-on-glass-muted">{{ __('Password') }}</label>
                <input type="password" name="password" required class="sx-input sx-input--sm mt-1 w-full">
            </div>
            <div>
                <label class="text-xs text-on-glass-muted">{{ __('Confirm') }}</label>
                <input type="password" name="password_confirmation" required class="sx-input sx-input--sm mt-1 w-full">
            </div>
            <button type="submit" class="btn-gradient">{{ __('Create') }}</button>
        </form>
    </div>

    <div class="glass-card overflow-hidden rounded-2xl">
        <table class="min-w-full text-sm text-on-glass">
            <thead class="text-xs text-on-glass-muted border-b border-ink-200">
                <tr>
                    <th class="px-4 py-3 text-left">{{ __('Name') }}</th>
                    <th class="px-4 py-3 text-left">{{ __('Email') }}</th>
                    <th class="px-4 py-3 text-left">{{ __('Role') }}</th>
                </tr>
            </thead>
            <tbody>
                @foreach($admins as $a)
                    <tr class="border-b border-ink-200">
                        <td class="px-4 py-3">{{ $a->name }}</td>
                        <td class="px-4 py-3">{{ $a->email }}</td>
                        <td class="px-4 py-3">{{ $a->role }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>
        <div class="p-2 text-on-glass-muted text-sm">{{ $admins->links() }}</div>
    </div>
</div>
@endsection
