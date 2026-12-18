@php
    $brandName = $brandName ?? config('app.name', 'Smokly X');
@endphp
<span class="brand-wordmark">
    <svg class="brand-wordmark__mark" viewBox="0 0 28 28" aria-hidden="true" focusable="false">
        <circle cx="14" cy="14" r="14" fill="currentColor"/>
        <path d="M8 20c0-7.6 4.6-12 12-12 0 7.400-4.400 12-12 12Z" fill="#FBF7F2"/>
        <path d="M8.400 19.600 15 13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
    </svg>
    @if ($brandName === 'Smokly X')
        <span>Smokly <span class="brand-wordmark__accent">X</span></span>
    @else
        <span>{{ $brandName }}</span>
    @endif
</span>
