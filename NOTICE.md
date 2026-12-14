# Notice

This package is an independent, framework-free reimplementation of the look and motion of **Sileo** (`sileo` 0.1.6 on npm, https://github.com/hiaaryan/sileo, commit `b70fd82`), by hiaaryan. Sileo is a React component published under the MIT License (declared in its `package.json`; its repository has no separate LICENSE file, so the standard MIT text is reproduced in [LICENSE](LICENSE) with hiaaryan's copyright).

No React code was copied. These parts were adapted from Sileo's source, under its MIT license:

- Layout and timing constants: 40px pill height, 350px width, 16px roundness, blur = roundness × 0.5, 10px pill padding, 2.25× minimum card height, 600ms morph, 6s default duration, 200ms collapse-before-swap, auto-expand at 2.5% and auto-collapse 2s before the end.
- The gooey SVG filter: `feGaussianBlur` → `feColorMatrix` alpha threshold (`0 0 0 20 -10`) → `feComposite atop`, and the trick of growing the pill by 3 × blur while it is open so it fuses with the card.
- The spring feel (Motion spring, bounce 0.25, 0.6s). Here it's a hand-rolled damped spring tuned to the same curve.
- The CSS `linear()` spring easing curve, the header blur crossfade, the state colours (oklch), and the theme fills (#1a1a1a / #f2f2f2).
- The DOM/CSS structure (canvas, header stack, badge, title, content, button) and the swipe-to-dismiss thresholds.

The state icons are from [Lucide](https://lucide.dev) (check, x, circle-alert, life-buoy, loader-circle, arrow-right), ISC License, Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT), and all other copyright for Lucide is held by Lucide Contributors 2022.

Added here, not in Sileo: the Laravel/Livewire integration, multiple action buttons, rich and template content, live regions, keyboard access, reduced-motion fallback, pause with remaining time kept, max-visible handling, and the tests.
