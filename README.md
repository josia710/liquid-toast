# minf/liquid-toast

Liquid-morph toast notifications for Laravel, Livewire, Alpine and plain JavaScript. A compact pill springs open into a card through a gooey SVG filter, overshoots a little, and settles. Loading turns into success or error on the same element.

The look and motion follow [Sileo](https://github.com/hiaaryan/sileo) by hiaaryan (MIT), rebuilt without React: no runtime dependencies, about 7.9 KB of JS and 2.6 KB of CSS gzipped.

![Demo: a pill springs into a card, loading morphs into success](art/demo.gif)

- Server API in the laravel-notify style: `notify()->success('Saved', 'All changes stored.')`, flashed through the session so it survives redirects.
- Livewire 3 and 4: `$this->notify()->success(...)` (or plain `notify()`) shows the toast without a reload.
- JS API: `toast.success()`, `toast.promise()` for fetch, axios and `$wire`, `toast.update()`, `toast.dismiss()`.
- Five states plus `action`, each with its own icon and colour. Action buttons can morph the toast.
- Accessible: polite and assertive live regions, keyboard access (Alt+T, Tab, Esc), visible focus, and a fade-only mode for reduced motion. Checked with axe.

## Contents

- [Install](#install)
- [From PHP](#from-php)
- [From Livewire](#from-livewire)
- [From JavaScript](#from-javascript)
- [Promise toasts](#promise-toasts)
- [Actions](#actions)
- [Rich content](#rich-content)
- [Configuration](#configuration)
- [Theming](#theming)
- [Accessibility](#accessibility)
- [Reduced motion](#reduced-motion)
- [Using Vite instead of the prebuilt files](#using-vite-instead-of-the-prebuilt-files)
- [Without Laravel (npm)](#without-laravel-npm)
- [Testing](#testing)
- [Versioning and releases](#versioning-and-releases)
- [Credits](#credits)

## Install

```bash
composer require minf/liquid-toast
```

Add the component once to your layout, just before `</body>`:

```blade
<x-liquid-toast::toasts />
```

That's the whole setup. The component prints the config, links the prebuilt JS and CSS (served by the package with a cache-busting hash), and hands over any toasts flashed by the previous request. There's no build step, and Alpine isn't required.

Requirements: PHP 8.2+, Laravel 12 or 13 (Laravel 11 is end-of-life and every 11.x release now carries open security advisories, so Composer refuses it by default). Livewire 3.5+ or 4 is optional. Browsers: anything with CSS `linear()` easing and `color-mix()` (Chrome/Edge 113+, Safari 17.2+, Firefox 113+). Older browsers still get working toasts, with simpler easing.

Publish the config if you want to change the defaults:

```bash
php artisan vendor:publish --tag=liquid-toast-config
```

## From PHP

```php
notify()->success('Profile saved', 'Everyone on your team sees the new name.');
notify()->error('Payment failed', 'Your card was declined. Try another card.');
notify()->warning('Storage almost full');
notify()->info('New version available');
notify('Copied');                       // info, title only

use Minf\LiquidToast\Facades\Notify;
Notify::success('Saved');

return redirect()->route('profile');    // the toast shows on the next page
```

Every call returns a `Toast` you can keep configuring:

```php
notify()->success('Invoice sent')
    ->description('INV-42 went to ada@example.com.')
    ->id('invoice-42')               // a later toast with this id morphs this one
    ->duration(10_000)               // ms; ->persistent() keeps it until dismissed
    ->position('bottom-center')
    ->action('Undo', event: 'invoice-undo', payload: ['id' => 42],
        then: ['type' => 'info', 'title' => 'Invoice recalled']);
```

Or pass options as an array: `notify()->success('Saved', null, ['duration' => 3000, 'html' => view('toasts.summary')])`.

| Method | What it does |
| --- | --- |
| `->description(string)` | Plain text for the card, escaped in the browser |
| `->html(string\|Htmlable)` | Trusted HTML for the card, such as a rendered view. Never pass user input |
| `->template('#selector')` | Clone a `<template>` on the page into the card |
| `->id(string)` | Stable id. Showing another toast with it morphs the existing one |
| `->duration(?int)` / `->persistent()` | Time on screen in ms, or `null` to keep it |
| `->position(string)` | `top-left`, `top-center`, `top-right`, `bottom-left`, `bottom-center`, `bottom-right` |
| `->icon(svg)` / `->fill(color)` | Custom badge icon (trusted SVG) and pill colour |
| `->autopilot(bool\|array)` | Auto expand/collapse timing, e.g. `['expand' => 300, 'collapse' => 4000]` |
| `->action(label, event:, payload:, href:, then:, dismiss:)` | A button in the card (see [Actions](#actions)) |

## From Livewire

Use the trait and call `$this->notify()`. The toast is sent as a browser event at the end of the request, so it appears without a reload. If the component redirects, the toast is flashed to the session instead and shows on the next page.

```php
use Minf\LiquidToast\Livewire\WithNotify;

class ProfileForm extends Component
{
    use WithNotify;

    public function save(): void
    {
        // ...
        $this->notify()->success('Headline saved')
            ->action('Undo', event: 'headline-undo', then: ['type' => 'info', 'title' => 'Restored']);
    }

    public function cancelExport(): void
    {
        $this->dismissToast('export');
    }
}
```

You don't strictly need the trait. With `livewire.auto_dispatch` on (the default), the global `notify()` helper also dispatches during Livewire updates.

Action events are dispatched as a window `CustomEvent` and through `Livewire.dispatch()`, so a component can listen with `#[On('headline-undo')]`.

## From JavaScript

The prebuilt script exposes `window.toast`. With Alpine on the page, `$toast` is available too.

```js
const id = toast.success('Changes saved', { description: 'Refresh the page to see them.' });
toast.error('Payment failed');
toast.warning('Storage almost full', { duration: 10000 });
toast.info('New version', { position: 'bottom-center' });
toast.loading('Exporting PDF', { id: 'export' });   // stays until updated

toast.update('export', { state: 'success', title: 'PDF ready' }); // morphs in place
toast.dismiss('export');   // or toast.dismiss() for all
toast.clear('top-right');  // everything in one position
toast.configure({ position: 'bottom-right', theme: 'system' });
```

```html
<button x-on:click="$toast.success('Copied')">Copy</button>
```

Options: `id`, `title`, `state`, `description`, `html`, `content`, `icon`, `duration`, `position`, `fill`, `roundness`, `autopilot`, `actions`. Full types are in [`dist/liquid-toast.d.ts`](dist/liquid-toast.d.ts).

## Promise toasts

`toast.promise(promiseOrFn, { loading, success, error })` shows a loading pill, then morphs it into success or error. Each message can be a string, an options object, or a function of the result. It returns the original promise.

```js
// fetch: a 4xx/5xx Response counts as an error (set rejectOnHttpError: false to opt out)
toast.promise(fetch('/api/export', { method: 'POST' }), {
  loading: 'Exporting PDF',
  success: 'PDF ready',
  error: (res) => ({ title: 'Export failed', description: 'The server answered ' + res.status + '.' }),
});

// axios rejects on its own
toast.promise(axios.post('/api/invite', data), {
  loading: 'Sending invite',
  success: (r) => 'Invite sent to ' + r.data.email,
  error: (e) => e.response?.data?.message ?? 'Could not send the invite',
});
```

```blade
{{-- Livewire: $wire calls return promises --}}
<button x-on:click="$toast.promise($wire.publish(), {
    loading: 'Publishing',
    success: (r) => ({ title: 'Published', description: 'Live at ' + r.url }),
    error: 'Could not publish',
})">Publish</button>
```

## Actions

```js
toast.warning('Resume deleted', {
  description: 'It moves to the bin for 30 days.',
  actions: [{
    label: 'Undo',
    // Return a promise and the button stays disabled until it settles.
    // Return toast options and the toast morphs into them.
    onClick: async (t) => {
      await axios.post('/resumes/42/restore');
      return { state: 'success', title: 'Resume restored' };
    },
  }],
});
```

An action can also have `event` (with `payload`), `href`, `then` (options to morph into after the click) and `dismiss: true`. The PHP `->action()` method takes the same keys, except `onClick`.

## Rich content

```js
toast.info('Weekly summary', { content: '#weekly-template' });   // clones a <template>
toast.info('Weekly summary', { content: someDomNode });
toast.info('Weekly summary', { html: '<p>Your CV was viewed <strong>12 times</strong>.</p>' });
```

`description` is always escaped. `html` and `icon` strings are inserted as HTML, so only pass markup you control.

## Configuration

`config/liquid-toast.php`:

| Key | Default | Meaning |
| --- | --- | --- |
| `position` | `top-right` | Default position (env `LIQUID_TOAST_POSITION`) |
| `duration` | `6000` | ms on screen; `null` keeps toasts until dismissed |
| `max` | `3` | Visible toasts per position. The oldest leaves first |
| `theme` | `light` | The **page** theme: `light` (dark pill), `dark` (light pill), `system` (prefers-color-scheme), `class` (a `.dark` class on `<html>`, as Tailwind and Flux set it) |
| `roundness` | `16` | Corner radius in px. The goo blur is half of it |
| `offset` | `null` | Distance from the edge: number, CSS length, or per side |
| `autopilot` | `true` | Expand the card shortly after it appears and fold it before it leaves |
| `hotkey` | `alt+t` | Moves focus to the newest toast. `null` turns it off |
| `reduced_motion` | `user` | `user` follows the OS, `always` forces the fade, `never` ignores it |
| `assets.mode` | `route` | `route` serves the prebuilt files; `none` if you bundle them yourself |
| `livewire.event` | `liquid-toast` | Browser event name |
| `livewire.auto_dispatch` | `true` | Dispatch `notify()` toasts during Livewire updates |

The component accepts per-layout overrides: `<x-liquid-toast::toasts position="bottom-center" theme="system" :assets="false" nonce="..." />`. With a CSP, pass `nonce`. A `csp_nonce()` helper is picked up automatically if one exists.

## Theming

Everything is driven by CSS custom properties, so you can override them anywhere:

```css
:root {
  --lt-width: 380px;
  --lt-duration: 600ms;          /* morph length */
  --lt-font: "Geist", system-ui;
  --lt-state-success: oklch(0.72 0.2 150);
  --lt-text: rgba(255, 255, 255, 0.7);
}
```

The pill colour is `#1a1a1a` on light pages and `#f2f2f2` on dark pages, or `fill` per toast. Tones for the light pill are defined separately (darker), so they keep 4.5:1 contrast. The DOM uses `data-lt-*` attributes (`[data-lt-toast][data-state="error"]`, `[data-lt-title]`, `[data-lt-button]`...) if you need to style deeper.

## Accessibility

- Announcements go through two visually hidden live regions: `role=status` (polite) for most states and `role=alert` (assertive) for errors. The animated DOM itself isn't live, so screen readers don't hear the header crossfade twice.
- Every toast can be focused. Focus or hover expands it and pauses every timer, and the remaining time is kept. Timers also pause while the tab is hidden.
- **Alt+T** jumps to the newest toast. **Tab** reaches its buttons. **Enter/Space** toggles the card. **Esc** dismisses it and returns focus to where you were.
- Buttons have a visible focus ring. A collapsed card is `inert`, so hidden buttons can't be tabbed into.
- A loading toast sets `aria-busy`. A busy action button sets `aria-disabled`, so it can't be pressed twice.
- Swipe up or down to dismiss on touch. A tap toggles the card.
- Toasts live in the browser's top layer (a manual popover). While a modal `<dialog>` is open (Flux modals included), they move inside it, so they stay visible and clickable instead of going inert behind the backdrop.
- Toasts on screen survive `wire:navigate` page changes.
- `forced-colors` (Windows High Contrast) gets system colours.
- The test suite runs axe-core (WCAG 2.2 AA plus best practices) with every state expanded, on light and dark pages.

## Reduced motion

With `prefers-reduced-motion: reduce` (or `reduced_motion => 'always'`), the goo filter is removed, springs jump straight to their end values, the header blur and the scale are dropped, and toasts just fade in 150 ms. The spinner still turns, slower, because it carries meaning.

## Using Vite instead of the prebuilt files

Set `'assets' => ['mode' => 'none']` in `config/liquid-toast.php` (or use `<x-liquid-toast::toasts :assets="false" />`), then import the module from the vendor folder:

```js
// resources/js/app.js
import { toast, init } from '../../vendor/minf/liquid-toast/dist/liquid-toast.esm.js';
import '../../vendor/minf/liquid-toast/dist/liquid-toast.css';

window.toast = toast;
init(); // reads the config/flash data printed by <x-liquid-toast::toasts />, listens for Livewire events
```

Call `init()` after Alpine/Livewire are imported if you want the `$toast` magic. It also registers on `alpine:init`.

## Without Laravel (npm)

The JS core has no Laravel dependency and is published separately:

```bash
npm i liquid-toast
```

```js
import { toast } from 'liquid-toast';
import 'liquid-toast/style.css';

toast.success('Saved');
```

Or from a CDN, no bundler: `<script src="https://unpkg.com/liquid-toast/dist/liquid-toast.js"></script>` plus the CSS.

## Testing

```bash
composer test                 # PHPUnit: helper, facade, session flash, Blade component, Livewire dispatch
vendor/bin/phpstan analyse    # level 8 with Larastan
vendor/bin/pint --test
npm ci && npm run build && npm run test:browser   # headless Chrome: render, morph, promise, keyboard, reduced motion, axe
```

Set `CHROME_PATH` if Chrome isn't at `/usr/bin/google-chrome`, and `DEMO_URL` to also run the Laravel end-to-end checks against the demo app.

In your own app's tests, assert on the session: `$this->post('/profile')->assertSessionHas('liquid_toast')`. For Livewire, use `->assertDispatched('liquid-toast')`.

## Versioning and releases

Semantic versioning. `dist/` is committed so Composer users never need Node. Before tagging:

1. `npm run build` and commit `dist/`.
2. Update `CHANGELOG.md` and the `version` in `package.json`. Composer reads the version from the git tag.
3. `git tag v0.1.0 && git push --tags`. Packagist picks it up through the GitHub hook. Then run `npm publish` (the package is unscoped, so no access flag is needed).

While the API settles, stay on `0.x`. A minor bump may break, a patch never does. Tag `1.0.0` once it has been in production for a while.

## Credits

- Look and motion: [Sileo](https://github.com/hiaaryan/sileo) by [hiaaryan](https://github.com/hiaaryan), MIT. See [NOTICE.md](NOTICE.md) for exactly what was adapted.
- Icons: [Lucide](https://lucide.dev), ISC.

## License

MIT. See [LICENSE](LICENSE).
