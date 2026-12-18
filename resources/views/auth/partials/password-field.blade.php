{{-- Password input with a show/hide toggle. Params: $id, $name, $label, $autocomplete, $hint (optional) --}}
<div class="sx-field">
    <label class="sx-label" for="{{ $id }}">{{ $label }}</label>
    <div class="sx-inputwrap">
        <input id="{{ $id }}" class="sx-input" type="password" name="{{ $name }}" required autocomplete="{{ $autocomplete }}" @isset($hint) aria-describedby="{{ $id }}-hint" @endisset>
        <button type="button" class="sx-inputwrap__btn" data-sx-reveal="{{ $id }}" aria-pressed="false" aria-label="{{ __('Show password') }}">
            <i data-lucide="eye" data-sx-reveal-off aria-hidden="true"></i>
            <i data-lucide="eye-off" data-sx-reveal-on class="hidden" aria-hidden="true"></i>
        </button>
    </div>
    @isset($hint)
        <p class="sx-help" id="{{ $id }}-hint">{{ $hint }}</p>
    @endisset
    @error($name)
        <p class="sx-error" role="alert">{{ $message }}</p>
    @enderror
</div>
