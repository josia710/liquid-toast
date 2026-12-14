// Browser build entry: exposes window.toast and boots on DOMContentLoaded.
// If the script runs twice (e.g. wire:navigate re-evaluates body scripts), the first instance stays in charge.
import { toast, init } from "./liquid-toast.js";

if (window.LiquidToast) {
  window.LiquidToast.init();
} else {
  window.toast = window.toast || toast;
  window.LiquidToast = { toast, init };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => init(), { once: true });
  else init();
}
