<?php

namespace Minf\LiquidToast;

use Closure;
use Illuminate\Contracts\Session\Session;

/**
 * Collects toasts for the current request and flashes them to the session,
 * so they survive a redirect and show on the next page.
 */
class Notifier
{
    /** @var array<int, Toast> */
    protected array $toasts = [];

    /** When set, toasts go here instead of the session (used by the Livewire trait). */
    protected ?Closure $sink = null;

    /** @var array<int, array<string, mixed>>|null Toasts flashed by an earlier request and not shown yet. */
    protected ?array $carried = null;

    public function __construct(
        protected ?Session $session,
        protected string $sessionKey = 'liquid_toast',
    ) {}

    /** A notifier that hands each toast to a callback instead of the session. */
    public static function to(Closure $sink): self
    {
        $notifier = new self(null);
        $notifier->sink = $sink;

        return $notifier;
    }

    /**
     * @param  array<string, mixed>  $options
     */
    public function success(string $title, ?string $description = null, array $options = []): Toast
    {
        return $this->make('success', $title, $description, $options);
    }

    /**
     * @param  array<string, mixed>  $options
     */
    public function error(string $title, ?string $description = null, array $options = []): Toast
    {
        return $this->make('error', $title, $description, $options);
    }

    /**
     * @param  array<string, mixed>  $options
     */
    public function warning(string $title, ?string $description = null, array $options = []): Toast
    {
        return $this->make('warning', $title, $description, $options);
    }

    /**
     * @param  array<string, mixed>  $options
     */
    public function info(string $title, ?string $description = null, array $options = []): Toast
    {
        return $this->make('info', $title, $description, $options);
    }

    /**
     * A persistent spinner toast. Give it an id and send a later toast with the same id to resolve it.
     *
     * @param  array<string, mixed>  $options
     */
    public function loading(string $title, ?string $description = null, array $options = []): Toast
    {
        return $this->make('loading', $title, $description, $options);
    }

    /**
     * @param  array<string, mixed>  $options
     */
    public function action(string $title, ?string $description = null, array $options = []): Toast
    {
        return $this->make('action', $title, $description, $options);
    }

    /**
     * @param  array<string, mixed>  $options
     */
    public function make(string $type, string $title, ?string $description = null, array $options = []): Toast
    {
        $toast = new Toast($type, $title, $description);

        if ($options !== []) {
            $toast->with($options);
        }

        $this->toasts[] = $toast;

        if ($this->sink) {
            ($this->sink)($toast);

            return $toast;
        }

        $toast->onChange(fn () => $this->flash());
        $this->flash();

        return $toast;
    }

    /**
     * Toasts not yet shown, as arrays (includes ones flashed by the previous request).
     *
     * @return array<int, array<string, mixed>>
     */
    public function pending(): array
    {
        $flashed = $this->session?->get($this->sessionKey, []) ?? [];

        return is_array($flashed) ? array_values($flashed) : [];
    }

    /**
     * Take every pending toast and forget it, so a page shows each toast once.
     *
     * @return array<int, array<string, mixed>>
     */
    public function pull(): array
    {
        $pending = $this->pending();
        $this->clear();

        return $pending;
    }

    public function clear(): void
    {
        $this->toasts = [];
        $this->carried = [];
        $this->session?->forget($this->sessionKey);
    }

    /**
     * Queue a toast given as an array (for example one built in JavaScript-land or by the Livewire hook).
     *
     * @param  array<string, mixed>  $toast
     */
    public function push(array $toast): Toast
    {
        $type = (string) ($toast['type'] ?? 'info');
        $title = (string) ($toast['title'] ?? ucfirst($type));
        unset($toast['type'], $toast['title']);
        $description = isset($toast['description']) ? (string) $toast['description'] : null;
        unset($toast['description']);

        return $this->make($type, $title, $description, $toast);
    }

    /**
     * Toasts created during this request.
     *
     * @return array<int, Toast>
     */
    public function created(): array
    {
        return $this->toasts;
    }

    /** Forget the toasts created during this request (after they were dispatched another way). */
    public function forgetCreated(): void
    {
        $this->toasts = [];
        $this->flash();
    }

    protected function flash(): void
    {
        if (! $this->session) {
            return;
        }

        $this->carried ??= array_values((array) $this->session->get($this->sessionKey, []));
        $toasts = array_merge($this->carried, array_map(fn (Toast $t) => $t->toArray(), $this->toasts));

        if ($toasts === []) {
            $this->session->forget($this->sessionKey);

            return;
        }

        $this->session->flash($this->sessionKey, $toasts);
    }
}
