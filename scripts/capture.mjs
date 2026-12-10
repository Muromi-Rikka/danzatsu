import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { CLOCK_SHIM } from "../apps/gallery/visual/capture.ts";
import { FROZEN_NOW } from "../apps/gallery/visual/env.ts";

// The gate's baseline is the project's own React gallery: `.reference` is a capture of
// `?c=<slug>&bare=1&theme=light` rendered by the react project, so a port fails when it
// drifts from the React implementation, and React itself fails only when the shipped CSS
// changed underneath its own capture.
//
// Both sides of the comparison run under the visual harness's frozen clock: demos that
// advance on timers would otherwise be caught at a different beat on every load, and a
// frozen capture could never equal a live page.
const BASE = process.env.CAPTURE_URL ?? "http://127.0.0.1:47080";
/** Stage width: the gate renders both sides at exactly this width. */
const WIDTH = Number(process.env.CAPTURE_WIDTH ?? "760");
const OUT = ".reference";
const slugs = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const list = slugs.length
  ? slugs
  : (await readFile("packages/agent-ui-core/src/manifest.ts", "utf8"))
      .match(/slug: "([^"]+)"/g)
      .map((entry) => entry.slice(7, -1));

// Serialized into the page by page.evaluate, so it cannot live at module scope.
// oxlint-disable-next-line unicorn/consistent-function-scoping
const probe = (root) => {
  // oxlint-disable-next-line unicorn/consistent-function-scoping
  const pick = (element) => {
    const style = getComputedStyle(element);
    return Object.fromEntries(
      [
        "display",
        "grid-template-columns",
        "gap",
        "padding",
        "border-radius",
        "background-color",
        "border",
        "box-shadow",
        "font-family",
        "font-size",
        "font-weight",
        "line-height",
        "color",
        "width",
        "height",
        "min-width",
        "overflow",
        "container-type",
        "transition",
      ].map((key) => [key, style.getPropertyValue(key)]),
    );
  };

  const vars = {};
  const style = getComputedStyle(root);
  for (const name of style) {
    if (name.startsWith("--ui-")) vars[name] = style.getPropertyValue(name).trim();
  }
  return {
    metrics: pick(root),
    children: [...root.children].slice(0, 4).map((child) => pick(child)),
    vars,
    a11y: [...root.querySelectorAll("[role],[aria-label],[aria-expanded],[tabindex]")]
      .slice(0, 40)
      .map((element) => element.outerHTML.slice(0, 200)),
  };
};

const cssOf = async () => {
  // The source text, not `cssRules[].cssText`: serialization is lossy. A shorthand holding a
  // custom property (`border: 1px solid var(--ui-input)`) comes back as longhands with empty
  // values, and re-injecting that text drops the border the live page draws.
  const chunks = [];
  const sources = document.querySelectorAll('style, link[rel="stylesheet"]');
  for (const source of sources) {
    if (source.tagName === "STYLE") {
      chunks.push(source.textContent ?? "");
      continue;
    }
    try {
      chunks.push(await (await fetch(source.href)).text());
    } catch {
      // cross-origin sheet, skip
    }
  }
  return chunks.filter(Boolean).join("\n");
};

await mkdir(OUT, { recursive: true });

/** The harness's fixed beat: both the capture and the gate sample the demo here. */
const DEMO_MS = 450;

/**
 * Timers never fire under the frozen clock, so the demo has to be walked forward in 25 ms
 * slices — the harness's own chunk — each followed by a real frame. Walking (rather than one
 * jump) matters for parts that redraw from `requestAnimationFrame(time)`: they only see the
 * progress they were given a frame at.
 */
async function mountStage(page) {
  for (let step = 0; step < 80; step += 1) {
    const now = await page.evaluate(() => window.vrtNow?.() ?? 0);
    const mounted = (await page.locator('.gallery__frame [class*="ui-"]').count()) > 0;
    if (mounted && now >= DEMO_MS) return true;
    await page.evaluate(() => window.vrtAdvance?.(25));
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))));
  }
  return (await page.locator('.gallery__frame [class*="ui-"]').count()) > 0;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
let ok = 0;
let failed = 0;
for (const slug of list) {
  try {
    await page.addInitScript(CLOCK_SHIM, { frozen: FROZEN_NOW, trace: false });
    await page.goto(`${BASE}/?c=${slug}&bare=1&w=${WIDTH}&theme=light`, {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });
    // `attached`, not `visible`: a toast/tray stage can be a closed popover.
    if (!(await mountStage(page))) throw new Error("stage did not mount");
    // Same settle as the gate: fonts in, two frames out, then park animations at t=0 /
    // finished so the captured inline state cannot be caught mid-flight.
    await page.evaluate(
      () =>
        new Promise((done) => {
          void document.fonts.ready.then(() =>
            requestAnimationFrame(() => requestAnimationFrame(() => done(null))),
          );
        }),
    );
    await page.evaluate(() => {
      for (const animation of document.getAnimations()) {
        if (animation.effect?.getComputedTiming().endTime !== Infinity) {
          animation.finish();
        } else {
          animation.pause();
          animation.currentTime = 0;
        }
      }
    });
    // Capture the bare stage, not the frame: the shipped stage rules (padding, box sizing,
    // the bare-mode resets) must be reproduced in the reference page or the same markup
    // renders with different computed values.
    const root = await page.$(".gallery__stage--bare");
    if (!root) throw new Error("no .gallery__stage--bare");
    const html = await root.evaluate((element) => element.outerHTML);
    const data = await root.evaluate(probe);
    const base = await root.evaluate((frame) => {
      for (const candidate of [frame, ...frame.querySelectorAll("[class]")]) {
        for (const name of candidate.classList) if (name.startsWith("ui-")) return name;
      }
      return null;
    });
    const css = await page.evaluate(cssOf);
    await writeFile(
      `${OUT}/${slug}.json`,
      `${JSON.stringify(
        { slug, html, css, base, ...data, metrics: { ...data.metrics, width: `${WIDTH}px` } },
        null,
        2,
      )}\n`,
      "utf8",
    );
    ok += 1;
    process.stdout.write(`ok ${slug}\n`);
  } catch (error) {
    failed += 1;
    await writeFile(
      `${OUT}/${slug}.json`,
      `${JSON.stringify({ slug, error: String(error) }, null, 2)}\n`,
      "utf8",
    );
    process.stdout.write(`fail ${slug}: ${String(error).slice(0, 120)}\n`);
  }
}
await browser.close();
process.stdout.write(`\n${ok} captured, ${failed} failed\n`);
