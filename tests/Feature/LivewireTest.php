<?php

namespace Minf\LiquidToast\Tests\Feature;

use Livewire\Component;
use Livewire\Livewire;
use Minf\LiquidToast\Livewire\WithNotify;
use Minf\LiquidToast\Tests\TestCase;
use PHPUnit\Framework\Attributes\Test;

class SaveProfile extends Component
{
    use WithNotify;

    public function save(): void
    {
        $this->notify()->success('Saved', 'Profile updated')->id('profile');
    }

    public function saveAndLeave(): void
    {
        $this->notify()->success('Saved and left');
        $this->redirect('/page');
    }

    public function dismissIt(): void
    {
        $this->dismissToast('profile');
    }

    public function render(): string
    {
        return '<div>profile</div>';
    }
}

class PlainComponent extends Component
{
    public function save(): void
    {
        notify()->info('From the helper');
    }

    public function render(): string
    {
        return '<div>plain</div>';
    }
}

class LivewireTest extends TestCase
{
    #[Test]
    public function the_trait_dispatches_a_browser_event_without_a_reload(): void
    {
        Livewire::test(SaveProfile::class)
            ->call('save')
            ->assertDispatched('liquid-toast', toasts: [[
                'type' => 'success',
                'title' => 'Saved',
                'description' => 'Profile updated',
                'id' => 'profile',
            ]]);

        $this->assertNull(session('liquid_toast'));
    }

    #[Test]
    public function the_trait_flashes_to_the_session_when_the_component_redirects(): void
    {
        Livewire::test(SaveProfile::class)
            ->call('saveAndLeave')
            ->assertRedirect('/page')
            ->assertNotDispatched('liquid-toast');

        $this->assertSame('Saved and left', session('liquid_toast')[0]['title']);
    }

    #[Test]
    public function the_trait_can_dismiss_a_toast_by_id(): void
    {
        Livewire::test(SaveProfile::class)
            ->call('dismissIt')
            ->assertDispatched('liquid-toast', toasts: [['dismiss' => 'profile']]);
    }

    #[Test]
    public function the_event_name_is_configurable(): void
    {
        config(['liquid-toast.livewire.event' => 'toast']);

        Livewire::test(SaveProfile::class)->call('save')->assertDispatched('toast');
    }

    #[Test]
    public function the_global_helper_is_dispatched_during_a_livewire_update(): void
    {
        Livewire::test(PlainComponent::class)
            ->call('save')
            ->assertDispatched('liquid-toast', toasts: [['type' => 'info', 'title' => 'From the helper']]);

        $this->assertNull(session('liquid_toast'));
    }

    #[Test]
    public function auto_dispatch_can_be_turned_off(): void
    {
        config(['liquid-toast.livewire.auto_dispatch' => false]);

        Livewire::test(PlainComponent::class)->call('save')->assertNotDispatched('liquid-toast');
    }
}
