<?php

return [

    /*
    | Where toasts appear: top-left, top-center, top-right,
    | bottom-left, bottom-center or bottom-right.
    */
    'position' => env('LIQUID_TOAST_POSITION', 'top-right'),

    // Milliseconds before a toast leaves. null keeps it until dismissed.
    'duration' => 6000,

    // Most toasts visible per position; the oldest leaves first.
    'max' => 3,

    /*
    | The page theme: "light" (dark pill, as in Sileo's demo),
    | "dark" (light pill), "system" (follows prefers-color-scheme) or
    | "class" (follows a .dark class on <html>, as Tailwind/Flux set it).
    */
    'theme' => env('LIQUID_TOAST_THEME', 'light'),

    // Corner radius of the pill and card, in px. The goo blur is half of this.
    'roundness' => 16,

    // Distance from the viewport edge: a number (px), a CSS length, or ['top' => 24, 'right' => 24].
    'offset' => null,

    // Auto-expand a toast's card shortly after it appears and fold it back before it leaves.
    'autopilot' => true,

    // Keyboard shortcut that moves focus to the newest toast. null turns it off.
    'hotkey' => 'alt+t',

    // "user" follows prefers-reduced-motion, "always" forces the fade-only mode, "never" ignores it.
    'reduced_motion' => 'user',

    // Accessible name of the toast region.
    'label' => 'Notifications',

    // Session key used to flash toasts across redirects.
    'session_key' => 'liquid_toast',

    'assets' => [
        /*
        | "route": <x-liquid-toast::toasts /> links the prebuilt JS and CSS served by the package.
        | "none":  you load them yourself, e.g. through Vite (see the README).
        */
        'mode' => 'route',
        'route_prefix' => '_liquid-toast',
        'middleware' => [],
    ],

    'livewire' => [
        // Browser event name used for Livewire dispatches.
        'event' => 'liquid-toast',

        /*
        | When true, toasts created with notify() during a Livewire update
        | are dispatched to the browser right away instead of waiting for
        | the next page load (unless the component redirects).
        */
        'auto_dispatch' => true,
    ],
];
