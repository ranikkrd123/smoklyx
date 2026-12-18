@extends('layouts.glass')

@section('title', __('Top smokers') . ' — ' . config('app.name'))

@section('content')
<div class="space-y-6">
    <div class="flex flex-wrap justify-between items-center gap-3">
        <h1 class="text-3xl text-on-glass">{{ __('Top smokers (7 days)') }}</h1>
        <a href="{{ route('admin.users') }}" class="text-sm text-indigo-600">{{ __('All users') }}</a>
    </div>
    <div class="glass-card overflow-hidden rounded-2xl">
        <ol class="divide-y divide-ink-100">
            @foreach($users as $i => $user)
                <li class="px-4 py-3 flex justify-between items-center gap-3 text-on-glass hover:bg-ink-50">
                    <span><span class="text-on-glass-muted w-8 inline-block">#{{ $i + 1 }}</span> {{ $user->name }}</span>
                    <span class="font-semibold">{{ (int) $user->cigs }} {{ __('cigs') }}</span>
                </li>
            @endforeach
        </ol>
    </div>
</div>
@endsection
