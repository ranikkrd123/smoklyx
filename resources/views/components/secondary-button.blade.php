<button {{ $attributes->merge(['type' => 'button', 'class' => 'sx-btn sx-btn--ghost']) }}>
    {{ $slot }}
</button>
