<?php

namespace Minf\LiquidToast\Facades;

use Illuminate\Support\Facades\Facade;
use Minf\LiquidToast\Notifier;
use Minf\LiquidToast\Toast;

/**
 * @method static Toast success(string $title, ?string $description = null, array<string, mixed> $options = [])
 * @method static Toast error(string $title, ?string $description = null, array<string, mixed> $options = [])
 * @method static Toast warning(string $title, ?string $description = null, array<string, mixed> $options = [])
 * @method static Toast info(string $title, ?string $description = null, array<string, mixed> $options = [])
 * @method static Toast loading(string $title, ?string $description = null, array<string, mixed> $options = [])
 * @method static Toast action(string $title, ?string $description = null, array<string, mixed> $options = [])
 * @method static Toast make(string $type, string $title, ?string $description = null, array<string, mixed> $options = [])
 * @method static array<int, array<string, mixed>> pull()
 * @method static array<int, array<string, mixed>> pending()
 * @method static void clear()
 *
 * @see Notifier
 */
class Notify extends Facade
{
    protected static function getFacadeAccessor(): string
    {
        return Notifier::class;
    }
}
