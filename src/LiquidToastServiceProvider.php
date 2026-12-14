<?php

namespace Minf\LiquidToast;

use Illuminate\Support\Facades\Blade;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;
use Livewire\Livewire;
use Minf\LiquidToast\Http\AssetController;
use Minf\LiquidToast\Livewire\LivewireIntegration;
use Minf\LiquidToast\View\Components\Toasts;

class LiquidToastServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->mergeConfigFrom(__DIR__.'/../config/liquid-toast.php', 'liquid-toast');

        // Scoped, so long-lived workers (Octane, queues) start each request clean.
        $this->app->scoped(Notifier::class, fn ($app) => new Notifier(
            $app->bound('session.store') ? $app['session.store'] : null,
            (string) $app['config']->get('liquid-toast.session_key', 'liquid-toast'),
        ));
        $this->app->alias(Notifier::class, 'liquid-toast');
    }

    public function boot(): void
    {
        $this->loadViewsFrom(__DIR__.'/../resources/views', 'liquid-toast');
        Blade::componentNamespace('Minf\\LiquidToast\\View\\Components', 'liquid-toast');
        Blade::component('liquid-toast::toasts', Toasts::class);

        $this->registerRoutes();

        if (class_exists(Livewire::class)) {
            LivewireIntegration::register();
        }

        if ($this->app->runningInConsole()) {
            $this->publishes([__DIR__.'/../config/liquid-toast.php' => config_path('liquid-toast.php')], ['liquid-toast', 'liquid-toast-config']);
            $this->publishes([__DIR__.'/../resources/views' => resource_path('views/vendor/liquid-toast')], ['liquid-toast', 'liquid-toast-views']);
            $this->publishes([__DIR__.'/../dist' => public_path('vendor/liquid-toast')], ['liquid-toast', 'liquid-toast-assets']);
        }
    }

    protected function registerRoutes(): void
    {
        if (config('liquid-toast.assets.mode', 'route') !== 'route' || $this->app->routesAreCached()) {
            return;
        }

        Route::prefix((string) config('liquid-toast.assets.route_prefix', '_liquid-toast'))
            ->middleware((array) config('liquid-toast.assets.middleware', []))
            ->group(function () {
                Route::get('liquid-toast.js', [AssetController::class, 'script'])->name('liquid-toast.script');
                Route::get('liquid-toast.css', [AssetController::class, 'style'])->name('liquid-toast.style');
            });
    }
}
