<?php

namespace Minf\LiquidToast\Http;

use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Serves the prebuilt assets so the package works with no build step. */
class AssetController
{
    public const JS = __DIR__.'/../../dist/liquid-toast.js';

    public const CSS = __DIR__.'/../../dist/liquid-toast.css';

    public function script(): BinaryFileResponse
    {
        return $this->serve(self::JS, 'application/javascript; charset=utf-8');
    }

    public function style(): BinaryFileResponse
    {
        return $this->serve(self::CSS, 'text/css; charset=utf-8');
    }

    public static function version(string $file): string
    {
        return substr(md5((string) @filemtime($file).(string) @filesize($file)), 0, 10);
    }

    protected function serve(string $file, string $type): BinaryFileResponse
    {
        $versioned = request()->query('v') === static::version($file);

        return response()->file($file, [
            'Content-Type' => $type,
            'Cache-Control' => $versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
