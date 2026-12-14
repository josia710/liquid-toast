/*!
 * Notify — liquid-morph toasts for Laravel, Livewire, Alpine or plain JS.
 * MIT License. Motion and look inspired by Sileo (https://github.com/hiaaryan/sileo, MIT, © hiaaryan).
 */

/* ---------------------------------- Constants ---------------------------------- */

const HEIGHT = 40;
const WIDTH = 350;
const DEFAULT_ROUNDNESS = 16;
const BLUR_RATIO = 0.5;
const PILL_PADDING = 10;
const MIN_EXPAND_RATIO = 2.25;
const DEFAULT_DURATION = 6000;
const EXIT_MS = 600;
const SWAP_COLLAPSE_MS = 200;
const HEADER_EXIT_MS = 420;
const STATES = ["success", "loading", "error", "warning", "info", "action"];
const POSITIONS = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"];

/** Fill colours keyed by the *page* theme: a light page gets a dark pill, like Sileo. */
const THEME_FILLS = { light: "#1a1a1a", dark: "#f2f2f2" };

/* ----------------------------------- Springs ----------------------------------- */
/*
 * A tiny damped spring, tuned to Sileo's Motion spring (bounce 0.25, duration 0.6s):
 * it crosses the target at ~0.21s, overshoots ~3.8% at ~0.27s and settles by ~0.5s.
 * Retargeting keeps the current velocity, so interrupted morphs stay fluid.
 */
const BOUNCY = { k: 280, c: 24 };
const FIRM = { k: 280, c: 33.5 }; // critically damped: used when a card closes

const active = new Set();
let rafId = 0;
let lastT = 0;

function frame(now) {
  const dt = Math.min((now - (lastT || now)) / 1000, 1 / 30);
  lastT = now;
  const touched = new Set();
  for (const s of active) {
    let left = dt;
    while (left > 0) {
      const h = Math.min(left, 1 / 240);
      const a = -s.cfg.k * (s.v - s.to) - s.cfg.c * s.vel;
      s.vel += a * h;
      s.v += s.vel * h;
      left -= h;
    }
    if (Math.abs(s.vel) < 0.01 && Math.abs(s.v - s.to) < 0.01) {
      s.v = s.to;
      s.vel = 0;
      active.delete(s);
    }
    touched.add(s.owner);
  }
  for (const o of touched) o.paint();
  rafId = active.size ? requestAnimationFrame(frame) : ((lastT = 0), 0);
}

function spring(owner, v) {
  return { owner, v, to: v, vel: 0, cfg: BOUNCY };
}

function drive(s, to, cfg, immediate) {
  s.cfg = cfg || BOUNCY;
  s.to = to;
  if (immediate) {
    s.v = to;
    s.vel = 0;
    active.delete(s);
    return;
  }
  if (s.v === to && s.vel === 0) return;
  active.add(s);
  if (!rafId) rafId = requestAnimationFrame(frame);
}

/* ------------------------------------ Icons ------------------------------------ */

const svgIcon = (body, extra = "") =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"' +
  extra + ">" + body + "</svg>";

const ICONS = {
  success: svgIcon('<path d="M20 6 9 17l-5-5"/>'),
  loading: svgIcon('<path d="M21 12a9 9 0 1 1-6.219-8.56"/>', ' data-lt-icon="spin"'),
  error: svgIcon('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  warning: svgIcon('<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>'),
  info: svgIcon('<circle cx="12" cy="12" r="10"/><path d="m4.93 4.93 4.24 4.24"/><path d="m14.83 9.17 4.24-4.24"/><path d="m14.83 14.83 4.24 4.24"/><path d="m9.17 14.83-4.24 4.24"/><circle cx="12" cy="12" r="4"/>'),
  action: svgIcon('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
};

const LABELS = { success: "Success", loading: "Loading", error: "Error", warning: "Warning", info: "Info", action: "Action" };

/* ------------------------------------ Config ----------------------------------- */

const config = {
  position: "top-right",
  duration: DEFAULT_DURATION,
  max: 3,
  theme: "light", // the page theme: "light" | "dark" | "system" | "class"
  roundness: DEFAULT_ROUNDNESS,
  offset: undefined, // number | string | {top,right,bottom,left}
  autopilot: true,
  hotkey: "alt+t",
  reducedMotion: "user", // "user" | "always" | "never"
  livewireEvent: "liquid-toast",
  label: "Notifications",
};

const toasts = new Map(); // id -> Toast
const viewports = new Map(); // position -> viewport element
let liveRegions = null;
let seq = 0;
let hoverCount = 0;
let returnFocus = null;
const mqReduced = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
const mqDark = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;

function reduced() {
  if (config.reducedMotion === "always") return true;
  if (config.reducedMotion === "never") return false;
  return !!(mqReduced && mqReduced.matches);
}

function pageTheme() {
  if (config.theme === "dark" || config.theme === "light") return config.theme;
  // "class": follow a .dark class on <html>, as Tailwind and Flux's appearance switcher set it.
  if (config.theme === "class") return document.documentElement.classList.contains("dark") ? "dark" : "light";
  return mqDark && mqDark.matches ? "dark" : "light";
}

const el = (tag, attrs = {}, ns) => {
  const n = ns ? document.createElementNS(ns, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? "" : String(v));
  return n;
};
const SVGNS = "http://www.w3.org/2000/svg";

/* -------------------------------- Live regions --------------------------------- */

function ensureLiveRegions() {
  if (liveRegions && liveRegions.polite.isConnected) return liveRegions;
  const wrap = el("div", { "data-lt-sr": "" });
  const polite = el("div", { "aria-live": "polite", "aria-atomic": "true", role: "status" });
  const assertive = el("div", { "aria-live": "assertive", "aria-atomic": "true", role: "alert" });
  wrap.append(polite, assertive);
  document.body.appendChild(wrap);
  liveRegions = { polite, assertive };
  return liveRegions;
}

function announce(t) {
  const r = ensureLiveRegions();
  const region = t.view.state === "error" ? r.assertive : r.polite;
  const text = [LABELS[t.view.state] + ":", t.view.title, t.view.descriptionText].filter(Boolean).join(" ");
  region.textContent = "";
  setTimeout(() => (region.textContent = text), 60);
}

/* --------------------------------- Viewports ----------------------------------- */

function viewportFor(position) {
  let vp = viewports.get(position);
  if (vp && vp.isConnected) return vp;
  vp = el("section", { "data-lt-viewport": "", "data-position": position, "aria-label": config.label + " (" + position.replace("-", " ") + ")", tabindex: "-1", popover: supportsPopover ? "manual" : undefined });
  const list = el("ol", { "data-lt-list": "" });
  vp.appendChild(list);
  applyOffset(vp, position);
  vp.addEventListener("focusin", (e) => {
    if (!vp.contains(e.relatedTarget) && e.relatedTarget instanceof HTMLElement && !e.relatedTarget.closest("[data-lt-viewport]")) returnFocus = e.relatedTarget;
  });
  document.body.appendChild(vp);
  viewports.set(position, vp);
  raise(vp);
  syncTheme();
  return vp;
}

/*
 * Toasts live in the browser's top layer (a manual popover), so they stay above
 * <dialog>.showModal() modals such as Flux's. Re-showing moves the viewport back
 * on top when a modal opened after it.
 */
const supportsPopover = typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.showPopover === "function";

/** The open modal <dialog> on top, if any. Everything outside it is inert, so toasts move inside it. */
function modalHost() {
  const open = typeof document !== "undefined" ? [...document.querySelectorAll("dialog[open]")].filter((d) => { try { return d.matches(":modal"); } catch { return false; } }) : [];
  return open[open.length - 1] || document.body;
}

function raise(vp) {
  if (!vp.isConnected) return;
  const host = modalHost();
  if (vp.parentNode !== host) host.appendChild(vp);
  if (liveRegions && liveRegions.polite.parentNode.parentNode !== host) host.appendChild(liveRegions.polite.parentNode);
  if (!supportsPopover) return;
  try {
    if (vp.matches(":popover-open")) vp.hidePopover();
    vp.showPopover();
  } catch {}
}

function raiseAll() {
  for (const vp of viewports.values()) raise(vp);
}

function applyOffset(vp, position) {
  const o = config.offset;
  if (o === undefined || o === null) return;
  const px = (v) => (typeof v === "number" ? v + "px" : v);
  const obj = typeof o === "object" ? o : { top: o, right: o, bottom: o, left: o };
  if (position.startsWith("top") && obj.top != null) vp.style.top = px(obj.top);
  if (position.startsWith("bottom") && obj.bottom != null) vp.style.bottom = px(obj.bottom);
  if (position.endsWith("left") && obj.left != null) vp.style.left = px(obj.left);
  if (position.endsWith("right") && obj.right != null) vp.style.right = px(obj.right);
}

function syncTheme() {
  const theme = pageTheme();
  for (const vp of viewports.values()) {
    vp.setAttribute("data-theme", theme);
    vp.setAttribute("data-motion", reduced() ? "reduced" : "full");
  }
  for (const t of toasts.values()) t.paintFill();
}

function reattach() {
  for (const vp of viewports.values()) if (!vp.isConnected) { document.body.appendChild(vp); raise(vp); }
  if (liveRegions && !liveRegions.polite.isConnected) document.body.appendChild(liveRegions.polite.parentNode);
}

/** Toast width: Sileo's 350px, narrowed on small screens so the card never spills off the edge. */
function fitWidth() {
  if (typeof window === "undefined") return WIDTH;
  const vw = window.innerWidth || document.documentElement.clientWidth;
  const wanted = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--lt-width")) || WIDTH;
  return Math.max(240, Math.min(wanted, vw - 24));
}

let resizeRaf = 0;
function onResize() {
  cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => { for (const t of toasts.values()) t.resize(); });
}

/* ---------------------------------- Timers ------------------------------------- */

function paused() {
  return hoverCount > 0 || (typeof document !== "undefined" && document.hidden);
}

function pauseAll() {
  for (const t of toasts.values()) t.pauseTimer();
}

function resumeAll() {
  if (paused()) return;
  for (const t of toasts.values()) t.startTimer();
}

/* ---------------------------------- Toast -------------------------------------- */

class Toast {
  constructor(id, view, opts) {
    this.id = id;
    this.position = opts.position || config.position;
    this.view = view;
    this.opts = opts;
    this.expanded = false;
    this.exiting = false;
    this.ready = false;
    this.pillW = 0;
    this.w = fitWidth();
    this.contentH = 0;
    this.frozenExpanded = HEIGHT * MIN_EXPAND_RATIO;
    this.timer = 0;
    this.remaining = 0;
    this.startedAt = 0;
    this.autoTimers = [];
    this.swapTimer = 0;
    this.hovered = false;
    this.focused = false;
    this.build();
    this.applyView(view, true);
    this.resetTimer();
  }

  get roundness() {
    return Math.max(0, this.opts.roundness ?? config.roundness);
  }

  get blur() {
    return this.roundness * BLUR_RATIO;
  }

  get align() {
    return this.position.includes("right") ? "right" : this.position.includes("center") ? "center" : "left";
  }

  get edge() {
    return this.position.startsWith("top") ? "bottom" : "top";
  }

  get hasDesc() {
    return !!(this.view.description || this.view.html || this.view.content || (this.view.actions && this.view.actions.length));
  }

  get open() {
    return this.hasDesc && this.expanded && this.view.state !== "loading" && !this.exiting;
  }

  build() {
    const vp = viewportFor(this.position);
    const fid = "lt-goo-" + this.id.replace(/[^\w-]/g, "_") + "-" + ++seq;
    this.filterId = fid;

    const root = el("li", { "data-lt-toast": "", "data-edge": this.edge, "data-position": this.align, tabindex: "0", "aria-roledescription": "notification" });
    const canvas = el("div", { "data-lt-canvas": "", "data-edge": this.edge, "aria-hidden": "true" });
    const svg = el("svg", { "data-lt-svg": "", width: this.w, height: HEIGHT, viewBox: "0 0 " + this.w + " " + HEIGHT, focusable: "false" }, SVGNS);
    const defs = el("defs", {}, SVGNS);
    const filter = el("filter", { id: fid, filterUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" }, SVGNS);
    this.blurNode = el("feGaussianBlur", { in: "SourceGraphic", stdDeviation: this.blur, result: "blur" }, SVGNS);
    filter.append(
      this.blurNode,
      el("feColorMatrix", { in: "blur", type: "matrix", values: "1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -10", result: "goo" }, SVGNS),
      el("feComposite", { in: "SourceGraphic", in2: "goo", operator: "atop" }, SVGNS),
    );
    defs.appendChild(filter);
    this.filterNode = filter;
    const g = el("g", {}, SVGNS);
    this.pill = el("rect", { "data-lt-pill": "", rx: this.roundness, ry: this.roundness, x: 0, y: 0, width: HEIGHT, height: HEIGHT }, SVGNS);
    this.body = el("rect", { "data-lt-body": "", rx: this.roundness, ry: this.roundness, x: 0, y: HEIGHT, width: this.w, height: 0, opacity: 0 }, SVGNS);
    g.append(this.pill, this.body);
    svg.append(defs, g);
    canvas.appendChild(svg);
    this.g = g;
    this.svg = svg;

    const header = el("div", { "data-lt-header": "", "data-edge": this.edge });
    const stack = el("div", { "data-lt-header-stack": "" });
    header.appendChild(stack);
    this.header = header;
    this.stack = stack;

    const content = el("div", { "data-lt-content": "", "data-edge": this.edge, "data-visible": "false" });
    const desc = el("div", { "data-lt-description": "" });
    content.appendChild(desc);
    this.content = content;
    this.desc = desc;

    root.style.width = this.w + "px";
    root.append(canvas, header, content);
    this.root = root;

    this.springs = {
      x: spring(this, 0),
      w: spring(this, HEIGHT),
      h: spring(this, HEIGHT),
      bh: spring(this, 0),
      bo: spring(this, 0),
    };

    this.bindEvents();
    vp.querySelector("[data-lt-list]").appendChild(root);

    this.pillRo = new ResizeObserver(() => this.measurePill());
    this.contentRo = new ResizeObserver(() => this.measureContent());
    this.contentRo.observe(desc);
    requestAnimationFrame(() => {
      this.ready = true;
      this.root.setAttribute("data-ready", "true");
      this.render();
    });
  }

  bindEvents() {
    const r = this.root;
    r.addEventListener("mouseenter", () => {
      this.hovered = true;
      hoverCount++;
      pauseAll();
      setActive(this.id);
      if (this.hasDesc) this.setExpanded(true);
    });
    r.addEventListener("mouseleave", () => {
      this.hovered = false;
      hoverCount = Math.max(0, hoverCount - 1);
      setActive(undefined);
      if (!this.focused) this.setExpanded(false);
      resumeAll();
    });
    r.addEventListener("focusin", () => {
      if (this.focused) return;
      this.focused = true;
      hoverCount++;
      pauseAll();
      setActive(this.id);
      if (this.hasDesc) this.setExpanded(true);
    });
    r.addEventListener("focusout", (e) => {
      if (r.contains(e.relatedTarget)) return;
      this.focused = false;
      hoverCount = Math.max(0, hoverCount - 1);
      setActive(undefined);
      if (!this.hovered) this.setExpanded(false);
      resumeAll();
    });
    r.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        const next = siblingToFocus(this);
        dismiss(this.id);
        if (next) next.root.focus();
        else if (returnFocus && returnFocus.isConnected) returnFocus.focus();
      } else if ((e.key === "Enter" || e.key === " ") && e.target === r && this.hasDesc) {
        e.preventDefault();
        this.setExpanded(!this.expanded);
      }
    });
    r.addEventListener("click", (e) => {
      if (e.target.closest("[data-lt-button], a, button")) return;
      if (this.moved) return;
      if (this.hasDesc && !this.hovered) this.setExpanded(!this.expanded); // touch: tap toggles
    });

    // Swipe (vertical) to dismiss, as in Sileo.
    let startY = null;
    const onMove = (e) => {
      if (startY === null) return;
      const dy = e.clientY - startY;
      if (Math.abs(dy) > 3) this.moved = true;
      r.style.transform = "translateY(" + Math.sign(dy) * Math.min(Math.abs(dy), 20) + "px)";
    };
    const onUp = (e) => {
      if (startY === null) return;
      const dy = e.clientY - startY;
      startY = null;
      r.style.transform = "";
      r.removeEventListener("pointermove", onMove);
      r.removeEventListener("pointerup", onUp);
      r.removeEventListener("pointercancel", onUp);
      if (Math.abs(dy) > 30) dismiss(this.id);
      setTimeout(() => (this.moved = false), 0);
    };
    r.addEventListener("pointerdown", (e) => {
      if (this.exiting || e.button > 0 || e.target.closest("[data-lt-button], a, button, input, textarea, select")) return;
      startY = e.clientY;
      this.moved = false;
      try { r.setPointerCapture(e.pointerId); } catch {}
      r.addEventListener("pointermove", onMove, { passive: true });
      r.addEventListener("pointerup", onUp, { passive: true });
      r.addEventListener("pointercancel", onUp, { passive: true });
    });
  }

  /* -------- view / header -------- */

  applyView(view, first) {
    const prevKey = this.view && this.headerKey;
    this.view = view;
    this.headerKey = view.state + "|" + view.title;
    this.root.setAttribute("data-state", view.state);
    this.root.setAttribute("aria-busy", view.state === "loading" ? "true" : "false");
    this.root.setAttribute("aria-label", LABELS[view.state] + ": " + (view.title || ""));
    this.paintFill();

    if (first || prevKey !== this.headerKey) {
      const old = this.stack.querySelector('[data-layer="current"]');
      const inner = el("div", { "data-lt-header-inner": "", "data-layer": "current" });
      const badge = el("span", { "data-lt-badge": "", "data-state": view.state, "aria-hidden": "true" });
      setContent(badge, view.icon ?? ICONS[view.state] ?? ICONS.info, true);
      const title = el("span", { "data-lt-title": "", "data-state": view.state });
      title.textContent = view.title || "";
      inner.append(badge, title);
      if (old) {
        old.setAttribute("data-layer", "prev");
        old.setAttribute("data-exiting", "true");
        setTimeout(() => old.remove(), HEADER_EXIT_MS);
      }
      this.stack.appendChild(inner);
      this.inner = inner;
      this.pillRo.disconnect();
      this.pillRo.observe(inner);
      this.measurePill();
    }

    // description / rich content / actions
    this.desc.replaceChildren();
    if (view.content) this.desc.appendChild(view.content);
    else if (view.html) setContent(this.desc, view.html, true);
    else if (view.description) {
      const p = el("p", { "data-lt-text": "" });
      p.textContent = view.description;
      this.desc.appendChild(p);
    }
    if (view.actions && view.actions.length) {
      const row = el("div", { "data-lt-actions": "" });
      for (const a of view.actions) row.appendChild(this.actionButton(a));
      this.desc.appendChild(row);
    }
    this.root.toggleAttribute("data-has-content", this.hasDesc);
    this.measureContent();
  }

  actionButton(a) {
    const b = el(a.href ? "a" : "button", { "data-lt-button": "", "data-state": this.view.state, type: a.href ? undefined : "button", href: a.href || undefined });
    b.textContent = a.label;
    b.addEventListener("click", async (e) => {
      if (b.getAttribute("aria-disabled") === "true") return e.preventDefault();
      e.stopPropagation();
      const ctl = controller(this.id);
      if (a.event) {
        window.dispatchEvent(new CustomEvent(a.event, { detail: { ...(a.payload || {}), toastId: this.id } }));
        if (window.Livewire && typeof window.Livewire.dispatch === "function") window.Livewire.dispatch(a.event, { ...(a.payload || {}), toastId: this.id });
      }
      let result;
      if (typeof a.onClick === "function") {
        result = a.onClick(ctl, e);
        if (result && typeof result.then === "function") {
          b.setAttribute("aria-disabled", "true");
          b.setAttribute("aria-busy", "true");
          try { result = await result; } finally { b.removeAttribute("aria-busy"); b.removeAttribute("aria-disabled"); }
        }
      }
      if (a.then) ctl.update(a.then);
      else if (result && typeof result === "object" && (result.state || result.type || result.title)) ctl.update(result);
      else if (a.dismiss) ctl.dismiss();
    });
    return b;
  }

  resize() {
    const w = fitWidth();
    if (w === this.w) return;
    this.w = w;
    this.root.style.width = w + "px";
    this.body.setAttribute("width", w);
    this.measurePill();
    this.render();
  }

  paintFill() {
    const fill = this.view.fill || this.opts.fill || THEME_FILLS[pageTheme()];
    this.pill.setAttribute("fill", fill);
    this.body.setAttribute("fill", fill);
  }

  measurePill() {
    if (!this.inner) return;
    const cs = getComputedStyle(this.header);
    const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) || 16;
    const w = this.inner.scrollWidth + pad + PILL_PADDING;
    if (w > PILL_PADDING && w !== this.pillW) {
      this.pillW = Math.min(w, this.w);
      this.render();
    }
  }

  measureContent() {
    const h = this.hasDesc ? this.desc.scrollHeight : 0;
    if (h !== this.contentH) {
      this.contentH = h;
      this.render();
    }
  }

  setExpanded(v) {
    if (this.expanded === v) return;
    if (v && !canExpand(this)) return;
    this.expanded = v;
    this.render();
  }

  /* -------- layout & paint -------- */

  render() {
    if (!this.root) return;
    const open = this.open;
    const minExpanded = HEIGHT * MIN_EXPAND_RATIO;
    const raw = this.hasDesc ? Math.max(minExpanded, HEIGHT + this.contentH) : minExpanded;
    if (open) this.frozenExpanded = raw;
    const expanded = open ? raw : this.frozenExpanded;
    const svgH = this.hasDesc ? Math.max(expanded, minExpanded) : HEIGHT;
    const pw = Math.max(this.pillW || HEIGHT, HEIGHT);
    const px = this.align === "right" ? this.w - pw : this.align === "center" ? (this.w - pw) / 2 : 0;
    const noMotion = reduced() || !this.ready;
    const immediate = noMotion;

    this.svg.setAttribute("height", svgH);
    this.svg.setAttribute("viewBox", "0 0 " + this.w + " " + svgH);
    const m = this.blur * 2;
    this.filterNode.setAttribute("x", -m);
    this.filterNode.setAttribute("y", -m);
    this.filterNode.setAttribute("width", this.w + m * 2);
    this.filterNode.setAttribute("height", svgH + m * 2);
    if (reduced()) this.g.removeAttribute("filter");
    else this.g.setAttribute("filter", "url(#" + this.filterId + ")");

    const s = this.springs;
    drive(s.x, px, BOUNCY, immediate);
    drive(s.w, pw, BOUNCY, immediate);
    drive(s.h, open && !reduced() ? HEIGHT + this.blur * 3 : HEIGHT, BOUNCY, immediate);
    // Without the goo filter the pill can't fuse with the card, so the card simply covers both.
    const flat = reduced() && open;
    this.body.setAttribute("y", flat ? 0 : HEIGHT);
    drive(s.bh, open ? (flat ? expanded : expanded - HEIGHT) : 0, open ? BOUNCY : FIRM, immediate);
    drive(s.bo, open ? 1 : 0, open ? BOUNCY : FIRM, immediate);

    const r = this.root;
    r.style.setProperty("--_h", (open ? expanded : HEIGHT) + "px");
    r.style.setProperty("--_pw", pw + "px");
    r.style.setProperty("--_px", px + "px");
    r.style.setProperty("--_ht", "translateY(" + (open ? (this.edge === "bottom" ? 3 : -3) : 0) + "px) scale(" + (open ? 0.9 : 1) + ")");
    r.style.setProperty("--_co", open ? "1" : "0");
    r.setAttribute("data-expanded", open ? "true" : "false");
    r.setAttribute("aria-expanded", this.hasDesc ? (open ? "true" : "false") : null);
    if (!this.hasDesc) r.removeAttribute("aria-expanded");
    this.content.setAttribute("data-visible", open ? "true" : "false");
    // Keep collapsed content out of the tab order and the accessibility tree.
    this.content.inert = !open;
    this.paint();
  }

  paint() {
    const s = this.springs;
    const p = this.pill;
    p.setAttribute("x", s.x.v.toFixed(2));
    p.setAttribute("width", Math.max(0, s.w.v).toFixed(2));
    p.setAttribute("height", Math.max(0, s.h.v).toFixed(2));
    this.body.setAttribute("height", Math.max(0, s.bh.v).toFixed(2));
    this.body.setAttribute("opacity", Math.min(1, Math.max(0, s.bo.v)).toFixed(3));
  }

  /* -------- timers -------- */

  resetTimer() {
    this.clearTimer();
    this.clearAuto();
    const d = this.view.duration === undefined ? config.duration : this.view.duration;
    this.remaining = this.view.state === "loading" || d === null || d === Infinity || d <= 0 ? Infinity : d;
    this.scheduleAutopilot();
    if (!paused()) this.startTimer();
  }

  startTimer() {
    if (this.exiting || this.timer || this.remaining === Infinity) return;
    this.startedAt = Date.now();
    this.timer = setTimeout(() => dismiss(this.id), this.remaining);
  }

  pauseTimer() {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.timer = 0;
    this.remaining = Math.max(400, this.remaining - (Date.now() - this.startedAt));
  }

  clearTimer() {
    clearTimeout(this.timer);
    this.timer = 0;
  }

  clearAuto() {
    for (const t of this.autoTimers) clearTimeout(t);
    this.autoTimers = [];
  }

  scheduleAutopilot() {
    const ap = this.view.autopilot ?? config.autopilot;
    if (!this.hasDesc || ap === false || this.view.state === "loading") return;
    const d = this.remaining;
    const cfg = typeof ap === "object" ? ap : {};
    const total = d === Infinity ? DEFAULT_DURATION : d;
    const expandAt = Math.min(total, Math.max(0, cfg.expand ?? total * 0.025));
    const collapseAt = Math.min(total, Math.max(0, cfg.collapse ?? total - 2000));
    this.autoTimers.push(setTimeout(() => this.setExpanded(true), expandAt));
    if (d !== Infinity && collapseAt > expandAt) this.autoTimers.push(setTimeout(() => { if (!this.hovered && !this.focused) this.setExpanded(false); }, collapseAt));
  }

  /* -------- updates -------- */

  update(view) {
    clearTimeout(this.swapTimer);
    const apply = () => {
      this.applyView(view, false);
      this.render();
      this.resetTimer();
      announce(this);
    };
    if (this.open && !reduced()) {
      this.expanded = false;
      this.render();
      this.swapTimer = setTimeout(apply, SWAP_COLLAPSE_MS);
    } else apply();
  }

  remove() {
    if (this.exiting) return;
    this.exiting = true;
    this.clearTimer();
    this.clearAuto();
    clearTimeout(this.swapTimer);
    if (this.hovered || this.focused) hoverCount = Math.max(0, hoverCount - 1);
    this.render();
    this.root.setAttribute("data-exiting", "true");
    this.root.removeAttribute("tabindex");
    this.root.inert = true;
    setTimeout(() => {
      this.pillRo.disconnect();
      this.contentRo.disconnect();
      for (const sp of Object.values(this.springs)) active.delete(sp);
      this.root.remove();
      if (toasts.get(this.id) === this) toasts.delete(this.id);
      resumeAll();
      emit("dismissed", this.id);
    }, reduced() ? 200 : EXIT_MS);
  }
}

function setContent(node, value, trusted) {
  if (value == null || value === false) return;
  if (typeof Node !== "undefined" && value instanceof Node) node.appendChild(value.nodeName === "TEMPLATE" ? value.content.cloneNode(true) : value);
  else if (trusted) node.innerHTML = String(value);
  else node.textContent = String(value);
}

/* ---------------------------- active / expand logic ---------------------------- */

let activeId;

function latestId() {
  let id;
  for (const t of toasts.values()) if (!t.exiting) id = t.id;
  return id;
}

function setActive(id) {
  activeId = id;
  for (const t of toasts.values()) if (!canExpand(t) && t.expanded && !t.hovered && !t.focused) t.setExpanded(false);
}

function canExpand(t) {
  const a = activeId ?? latestId();
  return a === undefined || a === t.id;
}

function siblingToFocus(t) {
  const live = [...toasts.values()].filter((x) => !x.exiting && x !== t && x.position === t.position);
  return live[live.length - 1];
}

/* ---------------------------------- Public API --------------------------------- */

const listeners = new Map();
function emit(name, payload) {
  for (const fn of listeners.get(name) || []) fn(payload);
}

function normalize(input, fallbackState) {
  const o = typeof input === "string" ? { title: input } : { ...(input || {}) };
  let state = o.state || o.type || fallbackState || "info";
  if (!STATES.includes(state)) state = "info";
  let content = o.content;
  if (typeof content === "string" && typeof document !== "undefined") {
    const tpl = document.querySelector(content);
    content = tpl ? (tpl.content ? tpl.content.cloneNode(true) : tpl.cloneNode(true)) : undefined;
  }
  const description = o.description == null ? undefined : String(o.description);
  return {
    state,
    title: o.title ?? LABELS[state],
    description,
    descriptionText: description || (o.html ? stripTags(o.html) : undefined),
    html: o.html,
    content,
    icon: o.icon,
    fill: o.fill,
    duration: o.duration,
    autopilot: o.autopilot,
    actions: (o.actions || (o.button ? [o.button] : [])).map((a) => ({ ...a, label: a.label ?? a.title })),
  };
}

function stripTags(html) {
  const d = document.createElement("div");
  d.innerHTML = html;
  return d.textContent.trim().replace(/\s+/g, " ");
}

function show(input, fallbackState) {
  if (typeof document === "undefined") return undefined;
  const o = typeof input === "string" ? { title: input } : input || {};
  const view = normalize(o, fallbackState);
  const id = o.id != null ? String(o.id) : "lt-" + ++seq;
  const existing = toasts.get(id);
  if (existing && !existing.exiting) {
    existing.update(view);
    return id;
  }
  const position = POSITIONS.includes(o.position) ? o.position : config.position;
  const t = new Toast(id, view, { position, fill: o.fill, roundness: o.roundness });
  toasts.set(id, t);
  raise(viewportFor(position));
  enforceMax(position);
  setActive(activeId);
  announce(t);
  emit("shown", id);
  return id;
}

function enforceMax(position) {
  const live = [...toasts.values()].filter((t) => !t.exiting && t.position === position);
  let extra = live.length - Math.max(1, config.max);
  for (const t of live) {
    if (extra <= 0) break;
    if (t.view.state === "loading" || t.hovered || t.focused) continue;
    t.remove();
    extra--;
  }
}

function update(id, input) {
  const t = toasts.get(String(id));
  if (!t || t.exiting) return false;
  const base = { title: t.view.title, description: t.view.description, html: t.view.html, actions: t.view.actions, icon: undefined, state: t.view.state };
  const o = typeof input === "string" ? { title: input } : input || {};
  const merged = { ...base, ...o };
  if ((o.state || o.type) && !("actions" in o)) merged.actions = [];
  if ((o.state || o.type) && !("description" in o) && !("html" in o)) { merged.description = undefined; merged.html = undefined; }
  t.update(normalize(merged, merged.state));
  return true;
}

function dismiss(id) {
  if (id === undefined) {
    for (const t of toasts.values()) t.remove();
    return;
  }
  const t = toasts.get(String(id));
  if (t) t.remove();
}

function clear(position) {
  for (const t of toasts.values()) if (!position || t.position === position) t.remove();
}

function controller(id) {
  const c = {
    id,
    update: (o) => update(id, o),
    dismiss: () => dismiss(id),
  };
  for (const s of STATES) c[s] = (title, o = {}) => update(id, { ...o, title, state: s });
  return c;
}

function resolveOpt(v, arg) {
  return typeof v === "function" ? v(arg) : v;
}

function promise(p, msgs = {}, extra = {}) {
  const id = show({ ...extra, ...toOpts(msgs.loading, "Loading…"), state: "loading", duration: null });
  const run = typeof p === "function" ? p() : p;
  Promise.resolve(run).then(
    (data) => {
      if (data && typeof Response !== "undefined" && data instanceof Response && !data.ok && msgs.rejectOnHttpError !== false) {
        update(id, { ...toOpts(resolveOpt(msgs.error, data), "Request failed (" + data.status + ")"), state: "error" });
        return;
      }
      update(id, { ...toOpts(resolveOpt(msgs.success, data), "Done"), state: "success" });
    },
    (err) => update(id, { ...toOpts(resolveOpt(msgs.error, err), (err && err.message) || "Something went wrong"), state: "error" }),
  );
  return run;
}

function toOpts(v, fallbackTitle) {
  if (v == null) return { title: fallbackTitle };
  return typeof v === "string" ? { title: v } : v;
}

function configure(opts = {}) {
  Object.assign(config, opts);
  for (const [pos, vp] of viewports) applyOffset(vp, pos);
  syncTheme();
  return { ...config };
}

function factory(state) {
  return (title, opts) => show({ ...(typeof title === "object" ? title : { ...(opts || {}), title }), state }, state);
}

export const toast = Object.assign((title, opts) => show(typeof title === "object" ? title : { ...(opts || {}), title }), {
  show: (opts) => show(opts),
  success: factory("success"),
  error: factory("error"),
  warning: factory("warning"),
  info: factory("info"),
  loading: factory("loading"),
  action: factory("action"),
  update,
  dismiss,
  clear,
  promise,
  configure,
  on(name, fn) {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(fn);
    return () => listeners.get(name).delete(fn);
  },
  get config() {
    return { ...config };
  },
  get ids() {
    return [...toasts.values()].filter((t) => !t.exiting).map((t) => t.id);
  },
});

/* ------------------------------------ Boot ------------------------------------- */

let booted = false;

function readIslands(root = document) {
  for (const s of root.querySelectorAll("script[data-lt-flash]:not([data-consumed])")) {
    s.setAttribute("data-consumed", "");
    try {
      const list = JSON.parse(s.textContent || "[]");
      for (const item of Array.isArray(list) ? list : [list]) show(item);
    } catch (e) {
      console.warn("[liquid-toast] could not read flashed toasts", e);
    }
  }
}

function onLivewireEvent(e) {
  const d = e.detail;
  const payload = Array.isArray(d) ? d[0] : d;
  if (!payload) return;
  const items = payload.toasts || (payload.toast ? [payload.toast] : [payload]);
  for (const item of items) {
    if (item && item.dismiss) dismiss(item.dismiss);
    else if (item && item.updateId) update(item.updateId, item);
    else show(item);
  }
}

function onKeydown(e) {
  const hk = (config.hotkey || "").toLowerCase();
  if (!hk) return;
  const parts = hk.split("+");
  const key = parts.pop();
  const want = { alt: parts.includes("alt"), ctrl: parts.includes("ctrl"), shift: parts.includes("shift"), meta: parts.includes("meta") };
  if (e.altKey !== want.alt || e.ctrlKey !== want.ctrl || e.shiftKey !== want.shift || e.metaKey !== want.meta) return;
  if (e.code !== "Key" + key.toUpperCase() && e.key.toLowerCase() !== key) return;
  const last = [...toasts.values()].filter((t) => !t.exiting).pop();
  if (!last) return;
  e.preventDefault();
  if (!last.root.contains(document.activeElement)) returnFocus = document.activeElement;
  last.root.focus();
}

/**
 * Wire up the page: reads <script data-lt-config> and <script data-lt-flash>,
 * listens for Livewire "liquid-toast" browser events, the hotkey and Alpine's $toast magic.
 * Safe to call more than once.
 */
export function init(opts) {
  if (typeof document === "undefined") return toast;
  const cfgNode = document.querySelector("script[data-lt-config]");
  if (cfgNode) {
    try { configure(JSON.parse(cfgNode.textContent || "{}")); } catch {}
  }
  if (opts) configure(opts);
  readIslands();
  if (booted) return toast;
  booted = true;
  window.addEventListener(config.livewireEvent, onLivewireEvent);
  document.addEventListener("keydown", onKeydown);
  window.addEventListener("resize", onResize, { passive: true });
  // wire:navigate swaps <body>; put the live toasts back so they survive the page change.
  document.addEventListener("livewire:navigated", () => {
    reattach();
    readIslands();
  });
  document.addEventListener("visibilitychange", () => (document.hidden ? pauseAll() : resumeAll()));
  if (mqDark) mqDark.addEventListener("change", syncTheme);
  if (typeof MutationObserver === "function") {
    new MutationObserver(() => config.theme === "class" && syncTheme()).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    // A modal opening or closing changes what is inert; follow it so toasts stay usable.
    new MutationObserver((records) => {
      if (viewports.size && records.some((r) => r.target.nodeName === "DIALOG")) queueMicrotask(raiseAll);
    }).observe(document.body, { attributes: true, attributeFilter: ["open"], subtree: true });
  }
  document.addEventListener("close", () => viewports.size && queueMicrotask(raiseAll), true);
  if (mqReduced) mqReduced.addEventListener("change", () => { syncTheme(); for (const t of toasts.values()) t.render(); });
  const registerAlpine = (A) => {
    if (!A || A.__liquidToast) return;
    A.__liquidToast = true;
    A.magic("toast", () => toast);
  };
  if (window.Alpine) registerAlpine(window.Alpine);
  document.addEventListener("alpine:init", () => registerAlpine(window.Alpine));
  return toast;
}

export default toast;
