{{-- minf/liquid-toast: config, prebuilt assets and this request's toasts. --}}
@once
<script type="application/json" data-lt-config>@json($settings)</script>
@if ($withAssets)
<link rel="stylesheet" href="{{ $styleUrl }}" data-navigate-track @if($nonceValue) nonce="{{ $nonceValue }}" @endif>
<script src="{{ $scriptUrl }}" defer data-navigate-once @if($nonceValue) nonce="{{ $nonceValue }}" @endif></script>
@endif
@endonce
@if (count($toasts))
<script type="application/json" data-lt-flash>@json($toasts)</script>
@endif
