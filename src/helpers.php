<?php

use Minf\LiquidToast\Notifier;

if (! function_exists('notify')) {
    /**
     * Get the notifier, or flash a toast straight away: notify('Saved') or notify()->success('Saved', 'All changes stored.').
     */
    function notify(?string $title = null, ?string $description = null, string $type = 'info'): Notifier
    {
        $notifier = app(Notifier::class);

        if ($title !== null) {
            $notifier->make($type, $title, $description);
        }

        return $notifier;
    }
}
