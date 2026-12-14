<?php

namespace Minf\LiquidToast\Livewire;

use Livewire\Component;
use Livewire\LivewireManager;
use Minf\LiquidToast\Notifier;
use Minf\LiquidToast\Toast;

use function Livewire\before;
use function Livewire\store;

/** @internal */
class LivewireIntegration
{
    public static function register(): void
    {
        if (! function_exists('Livewire\before')) {
            return;
        }

        // Runs before Livewire collects the component's dispatched events.
        before('dehydrate', function (Component $component): void {
            if (method_exists($component, 'pullNotifyQueue')) {
                $queued = $component->pullNotifyQueue();

                if ($queued !== []) {
                    static::deliver($component, array_map(fn (Toast $t) => $t->toArray(), $queued));
                }
            }

            static::autoDispatch($component);
        });
    }

    /**
     * notify()->success(...) inside a Livewire update: show it now instead of on the next page load.
     */
    protected static function autoDispatch(Component $component): void
    {
        if (! config('liquid-toast.livewire.auto_dispatch', true) || ! static::isUpdateRequest() || static::redirecting($component)) {
            return;
        }

        $notifier = app(Notifier::class);
        $created = $notifier->created();

        if ($created === []) {
            return;
        }

        $component->dispatch(static::event(), toasts: array_map(fn (Toast $t) => $t->toArray(), $created));
        $notifier->forgetCreated();
    }

    /**
     * @param  array<int, array<string, mixed>>  $toasts
     */
    public static function deliver(Component $component, array $toasts): void
    {
        if (static::redirecting($component)) {
            $notifier = app(Notifier::class);
            foreach ($toasts as $toast) {
                $notifier->push($toast);
            }

            return;
        }

        $component->dispatch(static::event(), toasts: $toasts);
    }

    public static function redirecting(Component $component): bool
    {
        return function_exists('Livewire\store') && store($component)->get('redirect') !== null;
    }

    protected static function isUpdateRequest(): bool
    {
        return app(LivewireManager::class)->isLivewireRequest();
    }

    public static function event(): string
    {
        return (string) config('liquid-toast.livewire.event', 'liquid-toast');
    }
}
