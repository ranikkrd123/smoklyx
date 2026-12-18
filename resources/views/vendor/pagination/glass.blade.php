@if ($paginator->hasPages())
    <nav role="navigation" aria-label="{{ __('Pagination Navigation') }}" class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p class="text-sm text-on-glass-muted">
            @if ($paginator->firstItem())
                <span class="text-on-glass font-medium">{{ $paginator->firstItem() }}</span>
                –
                <span class="text-on-glass font-medium">{{ $paginator->lastItem() }}</span>
                {{ __('of') }}
                <span class="text-on-glass font-medium">{{ $paginator->total() }}</span>
            @else
                {{ $paginator->count() }}
            @endif
        </p>
        <div class="inline-flex flex-wrap items-center gap-1 rounded-xl border border-ink-200 bg-ink-50 p-1">
            @if ($paginator->onFirstPage())
                <span class="inline-flex min-h-[2.25rem] min-w-[2.25rem] cursor-not-allowed items-center justify-center rounded-lg px-2 text-sm text-on-glass-muted opacity-50">{{ __('pagination.previous') }}</span>
            @else
                <a href="{{ $paginator->previousPageUrl() }}" rel="prev" class="inline-flex min-h-[2.25rem] items-center justify-center rounded-lg px-3 py-1.5 text-sm font-medium text-on-glass hover:bg-ink-100">{{ __('pagination.previous') }}</a>
            @endif

            @foreach ($elements as $element)
                @if (is_string($element))
                    <span class="inline-flex min-h-[2.25rem] items-center justify-center px-2 text-sm text-on-glass-muted">{{ $element }}</span>
                @endif
                @if (is_array($element))
                    @foreach ($element as $page => $url)
                        @if ($page == $paginator->currentPage())
                            <span class="inline-flex min-h-[2.25rem] min-w-[2.25rem] items-center justify-center rounded-lg bg-indigo-100 px-3 text-sm font-semibold text-on-glass ring-1 ring-indigo-400/40">{{ $page }}</span>
                        @else
                            <a href="{{ $url }}" class="inline-flex min-h-[2.25rem] min-w-[2.25rem] items-center justify-center rounded-lg px-3 text-sm text-on-glass-muted hover:bg-ink-100 hover:text-on-glass">{{ $page }}</a>
                        @endif
                    @endforeach
                @endif
            @endforeach

            @if ($paginator->hasMorePages())
                <a href="{{ $paginator->nextPageUrl() }}" rel="next" class="inline-flex min-h-[2.25rem] items-center justify-center rounded-lg px-3 py-1.5 text-sm font-medium text-on-glass hover:bg-ink-100">{{ __('pagination.next') }}</a>
            @else
                <span class="inline-flex min-h-[2.25rem] min-w-[2.25rem] cursor-not-allowed items-center justify-center rounded-lg px-2 text-sm text-on-glass-muted opacity-50">{{ __('pagination.next') }}</span>
            @endif
        </div>
    </nav>
@endif
