<button {{ $attributes->merge(['type' => 'submit', 'class' => 'sx-btn sx-btn--danger']) }}>
    {{ $slot }}
</button>
