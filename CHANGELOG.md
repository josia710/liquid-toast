# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-14

### Added
- Liquid-morph toasts: a gooey SVG pill that springs into a card, after Sileo.
- States: success, error, warning, info, loading and action, morphing in place.
- PHP API: `notify()` helper, `Notify` facade, fluent `Toast`, session flash across redirects.
- `<x-liquid-toast::toasts />` Blade component with prebuilt assets served by the package.
- Livewire 3/4 support: `WithNotify` trait and automatic dispatch of `notify()` during updates.
- JS API: `toast.*`, `toast.promise` (fetch, axios, `$wire`), `toast.update`, `toast.dismiss`, `toast.configure`, Alpine `$toast`.
- Action buttons, rich HTML and `<template>` content.
- Accessibility: live regions, Alt+T / Tab / Esc, visible focus, inert collapsed cards, reduced-motion fade.
- Standalone npm build (ESM + IIFE + types).
- Defaults chosen so the package doesn't clash with other notification packages: config key `liquid-toast`, view namespace `liquid-toast::`, session key `liquid_toast`, browser event `liquid-toast`.

[Unreleased]: https://github.com/josia710/liquid-toast/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/josia710/liquid-toast/releases/tag/v0.1.0
