<?php

namespace Minf\LiquidToast\Tests;

use Livewire\LivewireServiceProvider;
use Minf\LiquidToast\LiquidToastServiceProvider;
use Orchestra\Testbench\TestCase as Orchestra;

abstract class TestCase extends Orchestra
{
    protected function getPackageProviders($app): array
    {
        return [LivewireServiceProvider::class, LiquidToastServiceProvider::class];
    }

    protected function defineEnvironment($app): void
    {
        $app['config']->set('app.key', 'base64:2fl+Ktvkfl+Fuz4Qp/A75G2RTiWVA/ZoKZvp6fiiM10=');
        $app['config']->set('session.driver', 'array');
    }

    protected function defineRoutes($router): void
    {
        $router->middleware('web')->group(function () use ($router) {
            $router->get('/save', function () {
                notify()->success('Saved', 'Your profile is up to date.');

                return redirect('/page');
            });
            $router->get('/page', fn () => view('liquid-toast-test::page'));
            $router->get('/same-request', function () {
                notify()->warning('Heads up')->action('Undo', event: 'undo', payload: ['id' => 7]);

                return view('liquid-toast-test::page');
            });
        });
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->app['view']->addNamespace('liquid-toast-test', __DIR__.'/views');
    }
}
