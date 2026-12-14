<?php

namespace Minf\LiquidToast\Tests\Feature;

use Illuminate\Support\HtmlString;
use InvalidArgumentException;
use Minf\LiquidToast\Facades\Notify;
use Minf\LiquidToast\Notifier;
use Minf\LiquidToast\Tests\TestCase;
use PHPUnit\Framework\Attributes\Test;

class NotifierTest extends TestCase
{
    #[Test]
    public function the_helper_returns_the_scoped_notifier(): void
    {
        $this->assertInstanceOf(Notifier::class, notify());
        $this->assertSame(notify(), app(Notifier::class));
    }

    #[Test]
    public function the_helper_and_facade_flash_toasts_to_the_session(): void
    {
        notify()->success('Saved', 'All changes stored.');
        Notify::error('Failed');
        notify('Quick one');

        $flashed = session('liquid_toast');
        $this->assertCount(3, $flashed);
        $this->assertSame(['type' => 'success', 'title' => 'Saved', 'description' => 'All changes stored.'], $flashed[0]);
        $this->assertSame('error', $flashed[1]['type']);
        $this->assertSame(['type' => 'info', 'title' => 'Quick one'], $flashed[2]);
        $this->assertContains('liquid_toast', session('_flash.new'));
    }

    #[Test]
    public function chained_options_after_creation_still_reach_the_session(): void
    {
        notify()->info('Draft saved')
            ->id('draft')
            ->duration(2000)
            ->position('bottom-center')
            ->action('Undo', event: 'undo-draft', payload: ['id' => 3], then: ['type' => 'success', 'title' => 'Restored']);

        $this->assertSame([
            'type' => 'info',
            'title' => 'Draft saved',
            'id' => 'draft',
            'duration' => 2000,
            'position' => 'bottom-center',
            'actions' => [[
                'label' => 'Undo',
                'event' => 'undo-draft',
                'payload' => ['id' => 3],
                'then' => ['type' => 'success', 'title' => 'Restored'],
            ]],
        ], session('liquid_toast')[0]);
    }

    #[Test]
    public function persistent_toasts_keep_a_null_duration(): void
    {
        notify()->loading('Exporting PDF')->id('pdf')->persistent();

        $this->assertArrayHasKey('duration', session('liquid_toast')[0]);
        $this->assertNull(session('liquid_toast')[0]['duration']);
    }

    #[Test]
    public function html_content_is_kept_verbatim_and_options_array_works(): void
    {
        notify()->success('Invoice sent', null, [
            'html' => new HtmlString('<strong>INV-42</strong> to Ada'),
            'actions' => [['label' => 'View', 'href' => '/invoices/42']],
        ]);

        $toast = session('liquid_toast')[0];
        $this->assertSame('<strong>INV-42</strong> to Ada', $toast['html']);
        $this->assertSame([['label' => 'View', 'href' => '/invoices/42']], $toast['actions']);
    }

    #[Test]
    public function unknown_types_and_positions_are_rejected(): void
    {
        $this->expectException(InvalidArgumentException::class);
        notify()->make('party', 'Nope');
    }

    #[Test]
    public function unknown_positions_are_rejected(): void
    {
        $this->expectException(InvalidArgumentException::class);
        notify()->success('Saved')->position('middle');
    }

    #[Test]
    public function pull_returns_and_forgets_pending_toasts(): void
    {
        notify()->success('One');
        $this->assertCount(1, notify()->pull());
        $this->assertSame([], notify()->pull());
        $this->assertNull(session('liquid_toast'));
    }

    #[Test]
    public function toasts_survive_a_redirect_and_render_once(): void
    {
        $this->get('/save')->assertRedirect('/page')->assertSessionHas('liquid_toast');

        $html = $this->get('/page')->assertOk()->getContent();
        $this->assertStringContainsString('data-lt-flash', $html);
        $this->assertStringContainsString('Saved', $html);
        $this->assertStringContainsString('Your profile is up to date.', $html);

        // A further page load shows nothing again.
        $this->assertStringNotContainsString('data-lt-flash', $this->get('/page')->getContent());
    }

    #[Test]
    public function toasts_created_in_the_same_request_render_without_a_redirect(): void
    {
        $html = $this->get('/same-request')->assertOk()->getContent();
        $this->assertStringContainsString('Heads up', $html);
        $this->assertStringContainsString('undo', $html);
        $this->assertStringNotContainsString('data-lt-flash', $this->get('/page')->getContent());
    }

    #[Test]
    public function the_component_prints_config_and_versioned_asset_links(): void
    {
        config(['liquid-toast.position' => 'bottom-right', 'liquid-toast.theme' => 'system']);

        $html = $this->get('/page')->getContent();
        $this->assertStringContainsString('data-lt-config', $html);
        $this->assertStringContainsString('"position":"bottom-right"', $html);
        $this->assertStringContainsString('"theme":"system"', $html);
        $this->assertMatchesRegularExpression('#/_liquid-toast/liquid-toast\.js\?v=[a-f0-9]{10}#', $html);
        $this->assertMatchesRegularExpression('#/_liquid-toast/liquid-toast\.css\?v=[a-f0-9]{10}#', $html);
    }

    #[Test]
    public function flashed_json_cannot_break_out_of_its_script_tag(): void
    {
        notify()->info('</script><script>alert(1)</script>');

        $html = $this->get('/page')->getContent();
        $this->assertStringNotContainsString('</script><script>alert(1)', $html);
    }

    #[Test]
    public function the_asset_routes_serve_the_prebuilt_files(): void
    {
        $js = $this->get('/_liquid-toast/liquid-toast.js');
        $js->assertOk();
        $this->assertStringStartsWith('application/javascript', $js->headers->get('Content-Type'));

        $css = $this->get('/_liquid-toast/liquid-toast.css');
        $css->assertOk();
        $this->assertStringStartsWith('text/css', $css->headers->get('Content-Type'));
    }
}
