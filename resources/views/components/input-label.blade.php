@props(['value'])

<label {{ $attributes->merge(['class' => 'sx-label block']) }}>
    {{ $value ?? $slot }}
</label>
