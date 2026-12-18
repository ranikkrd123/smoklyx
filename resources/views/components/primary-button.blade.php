<button {{ $attributes->merge(['type' => 'submit', 'class' => 'sx-btn sx-btn--primary']) }}>
    {{ $slot }}
</button>
