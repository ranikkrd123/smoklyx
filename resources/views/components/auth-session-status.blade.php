@props(['status'])

@if ($status)
    <div {{ $attributes->merge(['class' => 'sx-flash']) }} role="status">
        {{ $status }}
    </div>
@endif
