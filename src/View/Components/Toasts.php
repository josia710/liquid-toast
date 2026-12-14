<?php

namespace Minf\LiquidToast\View\Components;

use Illuminate\Contracts\View\View;
use Illuminate\View\Component;
use Minf\LiquidToast\Http\AssetController;
use Minf\LiquidToast\Notifier;

/**
 * <x-liquid-toast::toasts /> — put it once in your layout, before </body>.
 */
class Toasts extends Component
{
    public function __construct(
        public ?string $position = null,
        public ?string $theme = null,
        public ?bool $assets = null,
        public ?string $nonce = null,
    ) {}

    public function render(): View
    {
        $config = config('liquid-toast');
        $assets = $this->assets ?? (($config['assets']['mode'] ?? 'route') === 'route');

        /** @var view-string $view */
        $view = 'liquid-toast::components.toasts';

        return view($view, [
            'settings' => array_filter([
                'position' => $this->position ?? $config['position'] ?? null,
                'duration' => $config['duration'] ?? null,
                'max' => $config['max'] ?? null,
                'theme' => $this->theme ?? $config['theme'] ?? null,
                'roundness' => $config['roundness'] ?? null,
                'offset' => $config['offset'] ?? null,
                'autopilot' => $config['autopilot'] ?? null,
                'hotkey' => $config['hotkey'] ?? null,
                'reducedMotion' => $config['reduced_motion'] ?? null,
                'livewireEvent' => $config['livewire']['event'] ?? null,
                'label' => $config['label'] ?? null,
            ], fn ($v) => $v !== null),
            'toasts' => app(Notifier::class)->pull(),
            'withAssets' => $assets,
            'scriptUrl' => $assets ? route('liquid-toast.script', ['v' => AssetController::version(AssetController::JS)]) : null,
            'styleUrl' => $assets ? route('liquid-toast.style', ['v' => AssetController::version(AssetController::CSS)]) : null,
            'nonceValue' => $this->nonce ?? (function_exists('csp_nonce') ? csp_nonce() : null),
        ]);
    }
}
