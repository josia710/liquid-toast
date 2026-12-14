<?php

namespace Minf\LiquidToast\Livewire;

use Minf\LiquidToast\Notifier;
use Minf\LiquidToast\Toast;

/**
 * Use in a Livewire 3/4 component: $this->notify()->success('Saved').
 * Toasts are sent as a browser event when the request ends, or flashed to
 * the session if the component redirects, so they always reach the user.
 */
trait WithNotify
{
    /** @var array<int, Toast> */
    protected array $notifyQueue = [];

    public function notify(): Notifier
    {
        return Notifier::to(function (Toast $toast): void {
            $this->notifyQueue[] = $toast;
        });
    }

    /** Dismiss a toast in the browser by id. */
    public function dismissToast(string $id): void
    {
        $this->dispatch((string) config('liquid-toast.livewire.event', 'liquid-toast'), toasts: [['dismiss' => $id]]);
    }

    /**
     * @internal Called by the package before Livewire collects dispatched events.
     *
     * @return array<int, Toast>
     */
    public function pullNotifyQueue(): array
    {
        $queued = $this->notifyQueue;
        $this->notifyQueue = [];

        return $queued;
    }
}
