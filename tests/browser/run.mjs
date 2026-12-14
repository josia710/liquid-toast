// Headless Chrome checks for the JS side: render, morph, promise flows, keyboard, reduced motion, axe.
// Usage: node tests/browser/run.mjs   (CHROME_PATH overrides the browser; DEMO_URL adds the Laravel e2e checks)
import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ORIGIN = "http://liquid-toast.test";
const executablePath = process.env.CHROME_PATH || "/usr/bin/google-chrome";
const axeSource = await readFile(path.join(root, "node_modules/axe-core/axe.min.js"), "utf8");

let passed = 0, failed = 0;
const results = [];
async function test(name, fn) {
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await fn(page);
    if (errors.length) throw new Error("page errors: " + errors.join("; "));
    passed++; results.push("  ✓ " + name);
  } catch (e) {
    failed++; results.push("  ✗ " + name + "\n      " + String(e.message).split("\n")[0]);
  } finally { await page.close(); }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

const browser = await chromium.launch({ executablePath, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await ctx.route(ORIGIN + "/**", async (route) => {
  const url = new URL(route.request().url());
  if (url.pathname === "/api/ok") return route.fulfill({ status: 200, contentType: "application/json", body: '{"pages":3}' });
  if (url.pathname === "/api/fail") return route.fulfill({ status: 503, contentType: "application/json", body: '{"message":"down"}' });
  const file = url.pathname === "/" ? "tests/browser/fixture.html" : url.pathname.slice(1);
  try {
    const body = await readFile(path.join(root, file));
    const type = file.endsWith(".js") ? "application/javascript" : file.endsWith(".css") ? "text/css" : "text/html";
    return route.fulfill({ status: 200, contentType: type, body });
  } catch { return route.fulfill({ status: 404, body: "nope" }); }
});

const open = async (page, opts = {}) => {
  if (opts.reduced) await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(ORIGIN + "/");
  await page.waitForFunction(() => window.toast);
};
const toastEl = (page, id) => page.locator('[data-lt-toast]').filter({ has: page.locator("[data-lt-title]") }).nth(id ?? 0);
const attr = (page, sel, name) => page.$eval(sel, (el, n) => el.getAttribute(n), name);

await test("renders a pill with icon, title and both live regions", async (page) => {
  await open(page);
  await page.evaluate(() => toast.success("Saved"));
  await page.waitForSelector('[data-lt-toast][data-ready="true"]');
  assert((await page.textContent("[data-lt-title]")) === "Saved", "title");
  assert(await page.$('[data-lt-badge][data-state="success"] svg'), "badge icon");
  const w = Number(await attr(page, "[data-lt-pill]", "width"));
  await page.waitForTimeout(700);
  const w2 = Number(await attr(page, "[data-lt-pill]", "width"));
  assert(w2 > 60 && w2 < 200, "pill hugs its text, got " + w2);
  assert(await page.$('[aria-live="polite"]') && await page.$('[aria-live="assertive"]'), "live regions");
  await page.waitForFunction(() => document.querySelector('[aria-live="polite"]').textContent.includes("Success: Saved"));
  assert(await attr(page, "[data-lt-svg] g", "filter"), "goo filter applied");
});

await test("pill expands into a card with a spring that overshoots, then settles", async (page) => {
  await open(page);
  await page.evaluate(() => {
    window.samples = [];
    toast.info("Update", { description: "Version 2.0 is out. Update to get the new features.", autopilot: { expand: 300 } });
    const body = () => document.querySelector("[data-lt-body]");
    const t0 = performance.now();
    (function tick() { const b = body(); if (b) samples.push([performance.now() - t0, +b.getAttribute("height")]); if (performance.now() - t0 < 1500) requestAnimationFrame(tick); })();
  });
  await page.waitForTimeout(1600);
  const samples = await page.evaluate(() => samples);
  const final = samples.at(-1)[1];
  const peak = Math.max(...samples.map((s) => s[1]));
  assert(final > 30, "card opened, height " + final);
  assert(peak > final * 1.01, "overshoot expected: peak " + peak.toFixed(1) + " vs final " + final.toFixed(1));
  assert(Math.abs(samples.at(-5)[1] - final) < 0.5, "settled");
  assert((await attr(page, "[data-lt-toast]", "data-expanded")) === "true", "data-expanded");
  assert((await attr(page, "[data-lt-toast]", "aria-expanded")) === "true", "aria-expanded");
  assert(await page.isVisible("[data-lt-description] p"), "description visible");
});

await test("loading morphs into success on the same element (promise)", async (page) => {
  await open(page);
  await page.evaluate(() => { window.r = null; window.p = new Promise((res) => (window.r = res)); toast.promise(window.p, { loading: "Booking", success: (d) => ({ title: "Booked " + d }), error: "Nope" }); });
  const handle = await page.waitForSelector('[data-lt-toast][data-state="loading"]');
  assert(await page.$('[data-lt-icon="spin"]'), "spinner");
  assert((await attr(page, "[data-lt-toast]", "aria-busy")) === "true", "aria-busy");
  await page.evaluate(() => window.r("DEL"));
  await page.waitForSelector('[data-lt-toast][data-state="success"]');
  assert(await handle.evaluate((el) => el.isConnected && el.dataset.state === "success"), "same element morphed");
  await page.waitForFunction(() => document.querySelector('[data-layer="current"] [data-lt-title]').textContent === "Booked DEL");
  assert((await page.$$("[data-lt-toast]")).length === 1, "one toast");
});

await test("a rejected promise morphs to error and is announced assertively", async (page) => {
  await open(page);
  await page.evaluate(() => toast.promise(() => Promise.reject(new Error("Timed out")), { loading: "Uploading", success: "Done", error: (e) => ({ title: "Upload failed", description: e.message }) }).catch(() => {}));
  await page.waitForSelector('[data-lt-toast][data-state="error"]');
  await page.waitForFunction(() => document.querySelector('[aria-live="assertive"]').textContent.includes("Upload failed"));
});

await test("fetch: an ok Response succeeds and a 503 Response becomes an error", async (page) => {
  await open(page);
  await page.evaluate(() => {
    toast.promise(fetch("/api/ok").then((r) => r.json()), { loading: "Export", success: (d) => d.pages + " pages", error: "x" }, { id: "a" });
    toast.promise(fetch("/api/fail"), { loading: "Export 2", success: "ok", error: (r) => "HTTP " + r.status }, { id: "b" });
  });
  await page.waitForFunction(() => [...document.querySelectorAll('[data-layer="current"] [data-lt-title]')].map((e) => e.textContent).sort().join("|") === "3 pages|HTTP 503");
});

await test("update(), same-id replacement and dismiss()", async (page) => {
  await open(page);
  await page.evaluate(() => toast.info("Step 1", { id: "job" }));
  await page.evaluate(() => toast.update("job", { state: "warning", title: "Step 2" }));
  await page.waitForSelector('[data-lt-toast][data-state="warning"]');
  await page.evaluate(() => toast.success("Step 3", { id: "job" }));
  await page.waitForSelector('[data-lt-toast][data-state="success"]');
  assert((await page.$$("[data-lt-toast]")).length === 1, "still one element");
  await page.evaluate(() => toast.dismiss("job"));
  await page.waitForSelector("[data-lt-toast]", { state: "detached", timeout: 2000 });
});

await test("action buttons run handlers and morph the toast", async (page) => {
  await open(page);
  await page.evaluate(() => { window.clicked = 0; window.addEventListener("undo", () => clicked++); toast.warning("Deleted", { description: "Moved to bin", actions: [{ label: "Undo", event: "undo", onClick: () => new Promise((r) => setTimeout(() => r({ state: "success", title: "Restored" }), 200)) }] }); });
  await page.waitForSelector('[data-lt-toast][data-expanded="true"]');
  await page.click("[data-lt-button]");
  assert((await attr(page, "[data-lt-button]", "aria-disabled")) === "true", "button disabled while busy");
  await page.waitForSelector('[data-lt-toast][data-state="success"]');
  assert((await page.evaluate(() => clicked)) === 1, "event dispatched once");
});

await test("rich content from a template and trusted html", async (page) => {
  await open(page);
  await page.evaluate(() => { toast.info("T", { content: "#tpl", id: "t" }); toast.info("H", { html: "<em>hi</em>", id: "h" }); toast.info("X", { description: "<b>no</b>", id: "x" }); });
  await page.waitForTimeout(100);
  assert(await page.$("[data-lt-description] strong"), "template cloned");
  assert(await page.$("[data-lt-description] em"), "html rendered");
  assert((await page.$$("[data-lt-description] b")).length === 0, "description is escaped");
});

await test("auto-dismiss pauses on hover and resumes after", async (page) => {
  await open(page);
  await page.evaluate(() => toast.success("Short", { duration: 800 }));
  await page.waitForSelector('[data-lt-toast][data-ready="true"]');
  await page.waitForTimeout(300);
  const hb = await page.locator("[data-lt-header]").boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.waitForTimeout(1300);
  assert((await page.$$("[data-lt-toast]")).length === 1, "still there while hovered");
  await page.mouse.move(5, 650);
  await page.waitForSelector("[data-lt-toast]", { state: "detached", timeout: 3000 });
});

await test("max visible per position drops the oldest", async (page) => {
  await open(page);
  await page.evaluate(() => { for (let i = 1; i <= 5; i++) toast.info("T" + i); });
  await page.waitForTimeout(900);
  const titles = await page.$$eval('[data-lt-toast] [data-layer="current"] [data-lt-title]', (n) => n.map((e) => e.textContent));
  assert(titles.join(",") === "T3,T4,T5", "got " + titles.join(","));
});

await test("positions: bottom-left flips the canvas and lives in its own viewport", async (page) => {
  await open(page);
  await page.evaluate(() => { toast.info("Bottom", { position: "bottom-left", description: "Card grows upward" }); toast.info("Top"); });
  await page.waitForTimeout(400);
  assert(await page.$('[data-lt-viewport][data-position="bottom-left"] [data-lt-canvas][data-edge="top"]'), "flipped canvas");
  const box = await page.locator('[data-lt-viewport][data-position="bottom-left"]').boundingBox();
  assert(box.y + box.height >= 690 && box.x === 0, "anchored bottom-left");
});

await test("keyboard: Alt+T focuses the newest toast, Esc dismisses and returns focus", async (page) => {
  await open(page);
  await page.focus("#outside");
  await page.evaluate(() => toast.info("Keyboard", { description: "Card", actions: [{ label: "Open" }], duration: null }));
  await page.waitForSelector('[data-lt-toast][data-ready="true"]');
  await page.keyboard.press("Alt+t");
  assert(await page.evaluate(() => document.activeElement.matches("[data-lt-toast]")), "toast focused");
  await page.waitForSelector('[data-lt-toast][data-expanded="true"]');
  await page.keyboard.press("Tab");
  assert(await page.evaluate(() => document.activeElement.matches("[data-lt-button]")), "button reachable by Tab");
  const ring = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  assert(ring !== "none", "visible focus on button");
  await page.keyboard.press("Escape");
  await page.waitForSelector("[data-lt-toast]", { state: "detached", timeout: 2000 });
  assert(await page.evaluate(() => document.activeElement.id === "outside"), "focus returned");
});

await test("collapsed cards keep their buttons out of the tab order", async (page) => {
  await open(page);
  await page.evaluate(() => toast.info("Folded", { description: "x", actions: [{ label: "Hidden" }], autopilot: false }));
  await page.waitForTimeout(200);
  assert(await page.$eval("[data-lt-content]", (el) => el.inert), "inert while collapsed");
});

await test("reduced motion: no goo filter, no spring, just a fade", async (page) => {
  await open(page, { reduced: true });
  await page.evaluate(() => toast.info("Calm", { description: "No wobble here.", autopilot: { expand: 50 } }));
  await page.waitForSelector('[data-lt-toast][data-expanded="true"]');
  assert(!(await attr(page, "[data-lt-svg] g", "filter")), "filter removed");
  const h1 = Number(await attr(page, "[data-lt-body]", "height"));
  await page.waitForTimeout(50);
  const h2 = Number(await attr(page, "[data-lt-body]", "height"));
  assert(h1 > 30 && h1 === h2, "height jumped straight to its value");
  const tr = await page.$eval("[data-lt-toast]", (el) => getComputedStyle(el).transitionProperty);
  assert(tr === "opacity", "only opacity transitions, got " + tr);
});

await test("theme 'class' follows a .dark class on <html>", async (page) => {
  await open(page);
  await page.evaluate(() => { toast.configure({ theme: "class" }); toast.info("Theme"); });
  await page.waitForSelector("[data-lt-viewport]");
  assert((await attr(page, "[data-lt-pill]", "fill")) === "#1a1a1a", "dark pill on light page");
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page.waitForFunction(() => document.querySelector("[data-lt-pill]").getAttribute("fill") === "#f2f2f2");
  assert((await attr(page, "[data-lt-viewport]", "data-theme")) === "dark", "viewport theme");
});

await test("toasts sit above a modal <dialog> and stay clickable", async (page) => {
  await open(page);
  await page.evaluate(() => {
    const d = document.createElement("dialog");
    d.innerHTML = "<p>Modal</p>";
    d.style.cssText = "width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0";
    document.body.appendChild(d);
    d.showModal();
    window.hits = 0;
    toast.info("Over the modal", { description: "Still on top.", actions: [{ label: "Tap", onClick: () => { window.hits++; } }], duration: null, autopilot: { expand: 50 } });
  });
  await page.waitForSelector('[data-lt-toast][data-expanded="true"]');
  await page.waitForTimeout(700);
  const b = await page.locator("[data-lt-button]").boundingBox();
  const top = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest("[data-lt-button]"), [b.x + b.width / 2, b.y + b.height / 2]);
  assert(top, "button is the topmost element over the modal");
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  assert((await page.evaluate(() => window.hits)) === 1, "button clickable while the modal is open");
  await page.evaluate(() => document.querySelector("dialog").close());
  await page.waitForTimeout(50);
  assert(await page.evaluate(() => document.querySelector("[data-lt-viewport]").parentNode === document.body), "back in <body> after the modal closes");
});

await test("small screens: the card narrows to fit a 360px phone", async (page) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page);
  await page.evaluate(() => toast.success("Saved", { description: "A long enough description to wrap onto a few lines on a phone.", autopilot: { expand: 50 } }));
  await page.waitForSelector('[data-lt-toast][data-expanded="true"]');
  await page.waitForTimeout(700);
  const box = await page.locator("[data-lt-svg]").boundingBox();
  assert(box.x >= 0 && box.x + box.width <= 360, "card inside the screen: " + JSON.stringify(box));
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= 360), "no horizontal scroll");
});

for (const theme of ["light", "dark"]) {
  await test("axe: no violations with every state expanded (" + theme + " page)", async (page) => {
    await open(page);
    await page.evaluate((th) => {
      if (th === "dark") { document.body.style.background = "#121211"; document.body.style.color = "#f1f0ec"; }
      toast.configure({ theme: th, max: 6 });
      const desc = "Changes saved to the database. Refresh the page to see them.";
      ["success", "error", "warning", "info", "action"].forEach((s, i) => toast[s](s + " title", { description: desc, actions: [{ label: "Undo" }], duration: null, position: ["top-left", "top-center", "top-right", "bottom-left", "bottom-right"][i] }));
      toast.loading("Loading title", { position: "bottom-center" });
    }, theme);
    await page.waitForTimeout(400);
    // Expand every card so axe sees descriptions and buttons.
    await page.evaluate(() => document.querySelectorAll("[data-lt-toast]").forEach((el) => el.focus()));
    await page.evaluate(() => document.querySelectorAll("[data-lt-content]").forEach((c) => { c.inert = false; c.style.visibility = "visible"; c.style.opacity = 1; }));
    await page.waitForTimeout(800);
    await page.addScriptTag({ content: axeSource });
    const res = await page.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"] }));
    const v = res.violations.filter((x) => !["region", "page-has-heading-one", "landmark-one-main"].includes(x.id));
    assert(v.length === 0, v.map((x) => x.id + ": " + x.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")).join(" | "));
  });
}

if (process.env.DEMO_URL) {
  const base = process.env.DEMO_URL;
  await test("Laravel: a flashed toast survives the redirect", async (page) => {
    await page.goto(base);
    await page.click('[data-testid="form-save"]');
    await page.waitForSelector('[data-lt-toast][data-state="success"]');
    assert((await page.textContent("[data-lt-title]")) === "Profile saved", "title");
  });
  await test("Laravel: a Livewire action shows a toast without a reload", async (page) => {
    await page.goto(base);
    await page.evaluate(() => (window.marker = 1));
    await page.click('[data-testid="lw-save"]');
    await page.waitForSelector('[data-lt-toast][data-state="success"]', { timeout: 5000 });
    assert(await page.evaluate(() => window.marker === 1), "no reload");
    assert((await page.textContent('[data-layer="current"] [data-lt-title]')) === "Headline saved", "title");
  });
  await test("Laravel: $wire call wrapped in toast.promise morphs loading → success", async (page) => {
    await page.goto(base);
    await page.click('[data-testid="lw-publish"]');
    await page.waitForSelector('[data-lt-toast][data-state="loading"]');
    await page.waitForSelector('[data-lt-toast][data-state="success"]', { timeout: 5000 });
  });
  await test("Laravel: toasts survive wire:navigate", async (page) => {
    await page.goto(base);
    await page.evaluate(() => toast.info("Still here", { duration: null }));
    await page.waitForSelector('[data-lt-toast][data-ready="true"]');
    await page.click('[data-testid="nav-about"]');
    await page.waitForURL("**/about");
    await page.waitForTimeout(300);
    assert(await page.isVisible('[data-lt-toast] [data-lt-title]'), "toast still visible after navigate");
    assert((await page.textContent('[data-layer="current"] [data-lt-title]')) === "Still here", "same toast");
    // Back again, then one event must give exactly one toast (no second copy of the script listening).
    await page.click('[data-testid="nav-home"]');
    await page.waitForURL(base);
    await page.evaluate(() => { toast.dismiss(); });
    await page.waitForTimeout(700);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("liquid-toast", { detail: { toasts: [{ type: "success", title: "Once" }] } })));
    await page.waitForTimeout(300);
    const titles = await page.$$eval("[data-lt-toast]", (n) => n.map((e) => e.textContent.trim()));
    assert(titles.length === 1, "exactly one toast after navigating twice, got " + JSON.stringify(titles));
  });
  await test("Laravel: server-side action button morphs via 'then'", async (page) => {
    await page.goto(base);
    await page.click('[data-testid="lw-archive"]');
    await page.waitForSelector('[data-lt-toast][data-expanded="true"] [data-lt-button]');
    await page.click("[data-lt-button]");
    await page.waitForFunction(() => document.querySelector('[data-layer="current"] [data-lt-title]').textContent === "CV restored");
  });
}

await browser.close();
console.log(results.join("\n"));
console.log("\n" + passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
