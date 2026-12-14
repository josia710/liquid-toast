<?php

namespace Minf\LiquidToast;

use Closure;
use Illuminate\Contracts\Support\Arrayable;
use Illuminate\Contracts\Support\Htmlable;
use InvalidArgumentException;
use JsonSerializable;

/**
 * One toast. Every setter writes through to the notifier, so chaining after
 * notify()->success(...) still reaches the browser.
 *
 * @implements Arrayable<string, mixed>
 */
class Toast implements Arrayable, JsonSerializable
{
    public const TYPES = ['success', 'error', 'warning', 'info', 'loading', 'action'];

    public const POSITIONS = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'];

    /** @var array<string, mixed> */
    protected array $attributes = [];

    /** @var array<int, array<string, mixed>> */
    protected array $actions = [];

    protected ?Closure $onChange = null;

    public function __construct(string $type, string $title, ?string $description = null)
    {
        $this->type($type);
        $this->attributes['title'] = $title;

        if ($description !== null) {
            $this->attributes['description'] = $description;
        }
    }

    /** @internal */
    public function onChange(?Closure $callback): static
    {
        $this->onChange = $callback;

        return $this;
    }

    public function type(string $type): static
    {
        if (! in_array($type, self::TYPES, true)) {
            throw new InvalidArgumentException("Unknown toast type [{$type}]. Use one of: ".implode(', ', self::TYPES).'.');
        }

        return $this->set('type', $type);
    }

    public function title(string $title): static
    {
        return $this->set('title', $title);
    }

    /** Plain text, escaped in the browser. */
    public function description(?string $description): static
    {
        return $this->set('description', $description);
    }

    /** Rich content. Rendered as HTML, so only pass markup you trust (e.g. a rendered view). */
    public function html(string|Htmlable $html): static
    {
        return $this->set('html', $html instanceof Htmlable ? $html->toHtml() : $html);
    }

    /** A CSS selector of a <template> on the page to clone into the card. */
    public function template(string $selector): static
    {
        return $this->set('content', $selector);
    }

    /** Milliseconds on screen; null keeps it until dismissed. */
    public function duration(?int $milliseconds): static
    {
        return $this->set('duration', $milliseconds);
    }

    public function persistent(): static
    {
        return $this->duration(null);
    }

    /** A stable id: a later toast with the same id morphs this one in place. */
    public function id(string $id): static
    {
        return $this->set('id', $id);
    }

    public function position(string $position): static
    {
        if (! in_array($position, self::POSITIONS, true)) {
            throw new InvalidArgumentException("Unknown toast position [{$position}].");
        }

        return $this->set('position', $position);
    }

    /** Raw SVG/HTML for the badge. Trusted markup only. */
    public function icon(string|Htmlable $svg): static
    {
        return $this->set('icon', $svg instanceof Htmlable ? $svg->toHtml() : $svg);
    }

    public function fill(string $color): static
    {
        return $this->set('fill', $color);
    }

    /**
     * @param  bool|array{expand?: int, collapse?: int}  $autopilot
     */
    public function autopilot(bool|array $autopilot): static
    {
        return $this->set('autopilot', $autopilot);
    }

    /**
     * Add a button to the card.
     *
     * @param  string|null  $event  Browser event (and Livewire event) dispatched on click.
     * @param  array<string, mixed>  $payload  Sent with the event.
     * @param  string|null  $href  Navigate instead of (or as well as) dispatching.
     * @param  array<string, mixed>|null  $then  Morph the toast after the click, e.g. ['type' => 'success', 'title' => 'Restored'].
     */
    public function action(string $label, ?string $event = null, array $payload = [], ?string $href = null, ?array $then = null, bool $dismiss = false): static
    {
        $action = array_filter([
            'label' => $label,
            'event' => $event,
            'payload' => $payload ?: null,
            'href' => $href,
            'then' => $then,
            'dismiss' => $dismiss ?: null,
        ], fn ($value) => $value !== null);

        $this->actions[] = $action;

        return $this->changed();
    }

    /**
     * @param  array<string, mixed>  $options
     */
    public function with(array $options): static
    {
        foreach ($options as $key => $value) {
            match ($key) {
                'actions' => array_map(fn (array $a) => $this->action(
                    $a['label'], $a['event'] ?? null, $a['payload'] ?? [], $a['href'] ?? null, $a['then'] ?? null, (bool) ($a['dismiss'] ?? false),
                ), $value),
                'type' => $this->type($value),
                'position' => $this->position($value),
                'html' => $this->html($value),
                'icon' => $this->icon($value),
                default => $this->set($key, $value),
            };
        }

        return $this;
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        $data = $this->attributes;

        if ($this->actions !== []) {
            $data['actions'] = $this->actions;
        }

        return array_filter($data, fn ($value, $key) => $value !== null || $key === 'duration', ARRAY_FILTER_USE_BOTH);
    }

    /**
     * @return array<string, mixed>
     */
    public function jsonSerialize(): array
    {
        return $this->toArray();
    }

    protected function set(string $key, mixed $value): static
    {
        $this->attributes[$key] = $value;

        return $this->changed();
    }

    protected function changed(): static
    {
        if ($this->onChange) {
            ($this->onChange)($this);
        }

        return $this;
    }
}
