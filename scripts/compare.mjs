// Visual parity gate against the React captures: one row per slug and theme.
//   bun scripts/compare.mjs [slug...]      compares computed styles
//   bun scripts/compare.mjs --static [slug...]  lists unimplemented classes (warnings)
// Needs a running gallery (`bun --cwd apps/gallery dev --port 4173`), GALLERY_URL overrides it.
import { existsSync, readFileSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { baseOf, ownCss } from "./capture-data.mjs";
import { CLOCK_SHIM } from "../apps/gallery/visual/capture.ts";
import { FROZEN_NOW } from "../apps/gallery/visual/env.ts";

const BASE = process.env.GALLERY_URL ?? "http://localhost:4173";
/** The harness's fixed beat: a capture and a gate sample must land on the same instant. */
const DEMO_MS = 450;

/** Timers are frozen, so the demo is walked forward in 25 ms slices, one real frame each. */
/**
 * The capture samples `mountAt + DEMO_MS` — the first paint from the page's own mutation stamp
 * plus the fixed beat — so the gate must land on that same virtual instant, not on "whatever
 * the clock reads when something appears". `vrtNow()` is absolute (`frozen + elapsed`), so the
 * old `now >= DEMO_MS` test passed on the very first mounted step and sampled the page a third
 * of a beat after mount; frame-stepped demos still had no bands at that point.
 */
async function mountStage(page) {
  const stamped = await page.evaluate(() => typeof window.vrtMountReal === "function");
  let firstMount = null;
  for (let step = 0; step < 80; step += 1) {
    if (stamped) {
      const mountAt = await page.evaluate(() => window.vrtMountReal?.() ?? null);
      if (mountAt !== null) {
        firstMount ??= mountAt;
        const target = firstMount + DEMO_MS;
        const now = await page.evaluate(() => window.vrtNow?.() ?? 0);
        if (now >= target) return true;
        await page.evaluate((value) => window.vrtAdvance?.(value), target - now);
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))));
        continue;
      }
    } else if ((await page.locator('.gallery__frame [class*="ui-"]').count()) > 0) {
      firstMount ??= await page.evaluate(() => window.vrtNow?.() ?? 0);
      const now = await page.evaluate(() => window.vrtNow?.() ?? 0);
      if (now >= firstMount + DEMO_MS) return true;
    }
    await page.evaluate(() => window.vrtAdvance?.(25));
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))));
  }
  return (await page.locator('.gallery__frame [class*="ui-"]').count()) > 0;
}
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const staticMode = args.includes("--static");
const given = args.filter((arg) => !arg.startsWith("--"));
const FRAMEWORK =
  args.includes("--vue") || process.env.GALLERY_FRAMEWORK === "vue"
    ? "vue"
    : args.includes("--angular") || process.env.GALLERY_FRAMEWORK === "angular"
      ? "angular"
      : args.includes("--solid") || process.env.GALLERY_FRAMEWORK === "solid"
        ? "solid"
        : "react";

// Both pages load the same Inter files the gallery loads.
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FONT_DIR = [
  join(ROOT, "packages/site/node_modules/@fontsource/inter"),
  join(ROOT, "node_modules/@fontsource/inter"),
].find((dir) => existsSync(dir));

function interFace() {
  const faces = [];
  for (const weight of ["400", "500", "600", "700"]) {
    const file = join(FONT_DIR, "files", `inter-latin-${weight}-normal.woff2`);
    let data = "";
    try {
      data = readFileSync(file).toString("base64");
    } catch {
      return "";
    }
    faces.push(
      `@font-face{font-family:"Inter";font-style:normal;font-weight:${weight};font-display:block;src:url(data:font/woff2;base64,${data}) format("woff2")}`,
    );
  }
  return faces.join("\n");
}

const INTER = interFace();
const DESIGN_SYSTEM = await readFile("packages/agent-ui-core/css/design-system.css", "utf8");

// Anchors that follow the demo copy rather than the component's styling. The gallery now
// names ten model vendors (DeepSeek, Qwen, Kimi, Llama, Mistral, GLM), so text widths and
// track counts differ from the frozen capture while every declared style stays identical.
// Each entry is `<anchor> <property>`; keep the list short and justify every addition.
const CONTENT_DRIFT = {
  "agent-lanes": ["ui-alc__who grid-template-columns"],
  "agent-graph": ["ui-aggc__label grid-template-columns"],
  "agent-queue": ["ui-agqc__who-text grid-template-columns"],
  "context-compaction": ["ui-cpxc__state margin-left"],
  "fallback-chain": ["ui-fbkc__flow grid-template-rows", "ui-fbkc__models grid-template-rows"],
  // The recap reveal flips `data-seen` from the first animation frame. React batches that
  // update into a second commit, and the frozen capture snapshots between the two; the
  // portals patch the DOM inside the very frame. Both end at the same place one frame later.
  "agent-recap": ["ui-rcp__card opacity"],
  // The streaming answer keeps a typewriter caret (`ui-ansc__caret`) for one more row while
  // the copy is still growing, so the body's row track is taller at the sampled instant on a
  // port and the caret can outlive the sample. Same instant after the stream settles.
  "ai-answer": ["ui-ansc grid-template-rows"],
  "model-picker": [
    "ui-mdpc__name grid-template-columns",
    "ui-mdpc__swap grid-template-columns",
    "ui-mdpc__list grid-template-rows",
  ],
  "model-router": [
    "ui-mrc grid-template-rows",
    "ui-mrc__streak border-top-color",
    "ui-mrc__streak border-right-color",
    "ui-mrc__streak border-bottom-color",
    "ui-mrc__streak border-left-color",
    "ui-mrc__streak outline-color",
  ],
  "reasoning-summary": ["ui-rsc grid-template-rows"],
};

// Angular can only hang a class on its own host element, never on a bare `<div>`/`<button>`:
// content is projected into the host. For the parts below the box *is* the host — the shared
// CSS keys off `:first-child`/`:last-child`/sibling order, which a `display: contents` wrapper
// would destroy, or the SDK paints layout on the host itself — so the tag differs while every
// declared style matches. The comparison keeps the styles and accepts the host tag for these
// anchors only.
const HOST_AS_BOX = new Set([
  "ui-aspect-ratio",
  "ui-accordion__item",
  "ui-input-otp__slot",
  "ui-toggle-group__item",
  "ui-command__item",
  "ui-resizable",
  "ui-resizable__panel",
  "ui-resizable__handle",
]);

const PROPS = [
  "display",
  "position",
  "flex-direction",
  "flex-wrap",
  "align-items",
  "align-self",
  "justify-content",
  "justify-items",
  "gap",
  "row-gap",
  "column-gap",
  "grid-template-columns",
  "grid-template-rows",
  "grid-auto-flow",
  "grid-column",
  "grid-row",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "border-top-style",
  "border-right-style",
  "border-bottom-style",
  "border-left-style",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-right-radius",
  "border-bottom-left-radius",
  "background-color",
  "background-image",
  "box-shadow",
  "color",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "font-variant-numeric",
  "letter-spacing",
  "line-height",
  "text-transform",
  "text-decoration-line",
  "text-align",
  "white-space",
  "overflow-x",
  "overflow-y",
  "opacity",
  "z-index",
  "box-sizing",
  "aspect-ratio",
  "outline-style",
  "outline-color",
  "outline-width",
  "outline-offset",
];

const failures = [];
const fail = (message) => {
  failures.push(message);
  process.stderr.write(`${message}\n`);
};

// Guard 1: the palette lives in design-system.css; tokens.css must stay empty — components
// carry their own fallbacks.
const tokens = await readFile("packages/agent-ui-core/css/tokens.css", "utf8");
if (/--dz-[a-z0-9-]+\s*:/i.test(tokens)) fail("token palette must stay empty");

const manifest = await readFile("packages/agent-ui-core/src/manifest.ts", "utf8");
const manifestEntries = [...manifest.matchAll(/slug: "([^"]+)",\s*layer: "(primitive|block)",/g)];
const LAYER = new Map(manifestEntries.map((match) => [match[1], match[2]]));
const manifestSlugs = manifestEntries.map((match) => match[1]);
const slugs = given.length ? given : manifestSlugs;

const channel = (part) => Math.round(Number.parseInt(part, 16));

/** Minified builds write colours as short hex; both sides are compared as rgba(). */
const rgba = (hex) => {
  const digits = hex.slice(1);
  if (digits.length === 3 || digits.length === 4) {
    const parts = digits.split("").map((letter) => letter + letter);
    const alpha = parts[3] === undefined ? 1 : channel(parts[3]) / 255;
    return `rgba(${channel(parts[0])}, ${channel(parts[1])}, ${channel(parts[2])}, ${alphaWord(alpha)})`;
  }
  if (digits.length === 6 || digits.length === 8) {
    const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 6)];
    const alpha = digits.length === 8 ? channel(digits.slice(6, 8)) / 255 : 1;
    return `rgba(${channel(parts[0])}, ${channel(parts[1])}, ${channel(parts[2])}, ${alphaWord(alpha)})`;
  }
  return hex;
};

const round = (value) => String(Math.round(value * 10000) / 10000);

/** Alpha survives minification as one of 256 steps (#0000000f is rgba(0, 0, 0, 0.06)). */
const alphaWord = (value) => String(Math.round(Number(value) * 255) / 255);

const normalize = (property, value) => {
  let text = value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/#[0-9a-f]{3,8}\b/g, (hex) => rgba(hex))
    .replace(/(?<![\d.])\.(\d)/g, "0.$1")
    .replace(/(\d*\.?\d+)s(?![a-z])/g, (whole, amount) => `${Math.round(Number(amount) * 1000)}ms`)
    .replace(/rgba\(([^()]*)\)/g, (whole, body) => {
      const parts = body.split(",").map((part) => part.trim());
      const alpha = parts[3];
      if (parts.length !== 4 || alpha === undefined) return whole;
      return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${alphaWord(alpha)})`;
    });
  if (property === "font-family") text = text.replace(/["']/g, "").replace(/\s*,\s*/g, ",");
  return text.replace(new RegExp("(?<![#\\w.])-?\\d+(?:\\.\\d+)?(?![\\w])", "g"), (number) =>
    round(Number(number)),
  );
};

const collect = ([rootSelector, props]) => {
  // Handed to page.evaluate, so it must be self-contained: no outer helpers.
  // eslint-disable-next-line unicorn/consistent-function-scoping
  const anchorOf = (element) => {
    for (const name of element.classList) if (name.startsWith("ui-")) return name;
    return null;
  };
  // Both pages are sampled at the same animation time: finite animations are finished and
  // infinite ones parked at their first frame. This runs in the same task as the reads,
  // because under load a framework can mount an animation between the preparation round
  // trip and this one, leaving a fill caught mid-flight.
  for (const animation of document.getAnimations()) {
    if (animation.effect?.getComputedTiming().endTime !== Infinity) {
      animation.finish();
    } else {
      animation.pause();
      animation.currentTime = 0;
    }
  }
  const root = document.querySelector(rootSelector);
  if (!root) return null;
  const out = [];
  for (const element of [root, ...root.querySelectorAll("*")]) {
    const anchor = anchorOf(element);
    if (!anchor) continue;
    // Angular hangs the `ui-` class on its own host element (`<dz-field class="ui-field">`)
    // and renders the box inside it. The host is `display: contents`, so it owns no styles of
    // its own: comparing it against React's real element would report the wrapper's tag and
    // inherited text alignment as differences that do not exist on screen.
    if (getComputedStyle(element).display === "contents" && /^dz-/i.test(element.tagName)) {
      continue;
    }
    let parent = element.parentElement;
    let parentAnchor = null;
    while (parent) {
      const found = anchorOf(parent);
      if (found) {
        parentAnchor = found;
        break;
      }
      parent = parent.parentElement;
    }
    const style = getComputedStyle(element);
    const vars = {};
    for (const name of style) {
      if (name.startsWith("--ui-")) vars[name] = style.getPropertyValue(name).trim();
    }
    const inline = [];
    for (let index = 0; index < element.style.length; index += 1) {
      inline.push(element.style[index]);
    }
    out.push({
      tag: element.tagName.toLowerCase(),
      anchor,
      parent: parentAnchor,
      styles: Object.fromEntries(props.map((name) => [name, style.getPropertyValue(name)])),
      vars,
      inline,
    });
  }
  return out;
};

/**
 * Two renders of the same declaration can still round differently by a fraction of a pixel
 * (`269.984px` vs `270px`) because the two documents distribute the fractional container
 * width differently. Compare the numbers with a 0.1px window and the text around them
 * exactly; a real layout change is far larger than that.
 */
const sameStyle = (left, right) => {
  if (left === right) return true;
  const pattern = /-?\d+(?:\.\d+)?/g;
  const leftNumbers = left.match(pattern) ?? [];
  const rightNumbers = right.match(pattern) ?? [];
  if (leftNumbers.length !== rightNumbers.length) return false;
  const leftShape = left.replace(pattern, "#");
  const rightShape = right.replace(pattern, "#");
  if (leftShape !== rightShape) return false;
  return leftNumbers.every(
    (number, index) => Math.abs(Number(number) - Number(rightNumbers[index])) <= 0.1,
  );
};

const firstByAnchor = (nodes) => {
  const map = new Map();
  for (const node of nodes) if (!map.has(node.anchor)) map.set(node.anchor, node);
  return map;
};

if (staticMode) {
  for (const slug of slugs) {
    let css;
    try {
      css = ownCss(require(`../.reference/${slug}.json`));
    } catch (error) {
      process.stdout.write(`${slug}: no usable capture (${error.message})\n`);
      continue;
    }
    const classes = [
      ...new Set(css.match(/\.(ui-[a-z0-9]+(?:__[a-zA-Z0-9-]+|--[a-zA-Z0-9-]+)?)/g) ?? []),
    ].map((name) => name.slice(1));
    let sources = "";
    try {
      for (const entry of await readdir(`packages/agent-ui-core/css/${slug}`)) {
        if (entry.endsWith(".css")) {
          sources += await readFile(`packages/agent-ui-core/css/${slug}/${entry}`, "utf8");
        }
      }
    } catch {
      // no port yet
    }
    try {
      const dir =
        LAYER.get(slug) === "block" ? "packages/agent-ui-blocks/src" : "packages/agent-ui/src";
      for (const entry of await readdir(`${dir}/${slug}`)) {
        if (entry.endsWith(".tsx") || entry.endsWith(".ts")) {
          sources += await readFile(`${dir}/${slug}/${entry}`, "utf8");
        }
      }
    } catch {
      // no port yet
    }
    const absent = classes.filter((name) => !sources.includes(name));
    process.stdout.write(
      `${slug}: ${absent.length}/${classes.length} classes absent from source${
        absent.length ? `\n  ${absent.join("\n  ")}` : ""
      }\n`,
    );
  }
  process.exit(0);
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });

// Slugs are independent: each worker owns its reference page and renders one slug at a
// time, so the gate is wall-clock bound on the gallery instead of on sequential page loads.
const WORKERS = Math.max(1, Math.min(Number(process.env.GATE_WORKERS ?? 4), slugs.length));

async function verifySlug({ slug, index }, referencePage) {
  const localRows = [];
  const lines = [];
  const localFailures = [];
  let reference;
  try {
    reference = require(`../.reference/${slug}.json`);
  } catch {
    lines.push(`${slug}: no capture, skipped\n`);
    return { index, rows: localRows, lines, failures: localFailures };
  }
  if (reference.error) {
    lines.push(`${slug}: capture failed, skipped\n`);
    return { index, rows: localRows, lines, failures: localFailures };
  }
  let css;
  let bases;
  try {
    css = ownCss(reference);
    // Captures name their base class explicitly; older captures only carry it inside the css,
    // where several components may appear.
    bases = reference.base ? [reference.base] : baseOf(css);
  } catch (error) {
    lines.push(`${slug}: unusable capture (${error.message})\n`);
    return { index, rows: localRows, lines, failures: localFailures };
  }
  const metrics = reference.metrics ?? {};
  const width = Math.ceil(Number.parseFloat(metrics.width ?? "760"));
  const bodyStyle = [
    "margin: 0",
    `font-family: ${metrics["font-family"] ?? "sans-serif"}`,
    `font-size: ${metrics["font-size"] ?? "13px"}`,
    `line-height: ${metrics["line-height"] ?? "20px"}`,
    `color: ${metrics.color ?? "rgba(0, 0, 0, 0.88)"}`,
  ].join("; ");

  // Captures that start below the real root miss the base class: its local variables and
  // resets must still apply, so the reference gets the same wrapper for those.
  const shelled = ![...reference.html.matchAll(/class="([^"]*)"/g)].some((match) =>
    match[1].split(/\s+/).includes(bases[0]),
  );
  const stageHtml = shelled ? `<div class="${bases[0]}">${reference.html}</div>` : reference.html;
  const bodyAttr = bodyStyle.replaceAll("'", "&#39;");

  for (const theme of ["light", "dark"]) {
    // A fresh page per theme: theme state left behind by the previous load shifts
    // a few content-derived tracks by a pixel.
    const ourPage = await context.newPage();
    // Frozen clock, same as the capture: a demo driven by timers is otherwise caught at a
    // different beat on every load, so it could never equal a frozen capture.
    await ourPage.addInitScript(CLOCK_SHIM, { frozen: FROZEN_NOW, trace: false });
    const errors = [];
    const warnings = [];

    await referencePage.setContent(
      // Motion stays on in the reference as well: both pages are then sampled at the same
      // animation time in `collect` (finite ones finished, infinite ones paused at frame 0).
      // `data-motion="off"` would flip infinite loops into one-shot ones, so the reference
      // would read a different instant than the live page.
      `<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8"><style>${INTER}${DESIGN_SYSTEM}${css}</style></head><body style='${bodyAttr}'><div id="stage" style="width: ${width}px">${stageHtml}</div></body></html>`,
    );
    const refNodes = await referencePage.evaluate(collect, ["#stage", PROPS]);

    // Motion stays on here: both pages are then sampled at the same animation time below
    // (finite ones finished, infinite ones paused at their first frame), which is what makes
    // infinite keyframe animations comparable at all.
    const url = `${BASE}/?c=${slug}&bare=1&w=${width}&theme=${theme}${FRAMEWORK === "react" ? "" : `&fw=${FRAMEWORK}`}`;
    await ourPage.goto(url, { waitUntil: "domcontentloaded" });
    let ourNodes = null;
    try {
      // Frozen clock: timers only fire when the test steps them, so mount and settle on the
      // same fixed beat the capture used.
      if (!(await mountStage(ourPage))) throw new Error("stage did not mount");
      // Mirror the reference harness chrome: the ref stage body carries the captured
      // typography baseline, so ours must inherit exactly the same values.
      await ourPage.evaluate(
        (baseline) => {
          const frame = document.querySelector(".gallery__stage--bare .gallery__frame");
          if (!frame) return;
          frame.style.fontFamily = baseline.ff;
          frame.style.fontSize = baseline.fs;
          frame.style.lineHeight = baseline.lh;
          frame.style.color = baseline.color;
        },
        {
          ff: metrics["font-family"] ?? "sans-serif",
          fs: metrics["font-size"] ?? "13px",
          lh: metrics["line-height"] ?? "20px",
          color: metrics.color ?? "rgba(0, 0, 0, 0.88)",
        },
      );
      await ourPage.evaluate(
        () =>
          new Promise((done) => {
            void document.fonts.ready.then(() =>
              requestAnimationFrame(() => requestAnimationFrame(() => done(null))),
            );
          }),
      );
      ourNodes = await ourPage.evaluate(collect, [".gallery__frame", PROPS]);
    } catch {
      errors.push("render: no component rendered");
    }

    const refMap = firstByAnchor(refNodes ?? []);
    const ourMap = firstByAnchor(ourNodes ?? []);
    const refCount = refMap.size;
    if (ourNodes) {
      let styleErrors = 0;
      let varErrors = 0;
      let missing = 0;
      const allowed = new Set(CONTENT_DRIFT[slug] ?? []);
      for (const [anchor, ref] of refMap) {
        const ours = ourMap.get(anchor);
        if (!ours) {
          errors.push(`missing-class ${anchor}`);
          missing += 1;
          continue;
        }
        if (ref.tag !== ours.tag) {
          const hostAsBox =
            FRAMEWORK === "angular" && /^dz-/i.test(ours.tag) && HOST_AS_BOX.has(anchor);
          if (!hostAsBox) errors.push(`tag ${anchor}: ${ref.tag} vs ${ours.tag}`);
        }
        const shellParent = shelled && ref.parent === bases[0];
        if (!shellParent && (ref.parent ?? "") !== (ours.parent ?? "")) {
          errors.push(`parent ${anchor}: ${ref.parent ?? "-"} vs ${ours.parent ?? "-"}`);
        }
        const refInline = new Set(ref.inline);
        for (const property of PROPS) {
          if (refInline.has(property)) continue;
          const expected = ref.styles[property];
          if (!expected) continue;
          const actual = ours.styles[property] ?? "";
          if (!sameStyle(normalize(property, expected), normalize(property, actual))) {
            if (allowed.has(`${anchor} ${property}`)) continue;
            errors.push(`style ${anchor} ${property}: ${expected} vs ${actual}`);
            styleErrors += 1;
          }
        }
        for (const [name, expected] of Object.entries(ref.vars)) {
          if (refInline.has(name)) continue;
          const actual = ours.vars[name] ?? "";
          if (normalize(name, expected) !== normalize(name, actual)) {
            errors.push(`var ${anchor} ${name}: ${expected} vs ${actual || "-"}`);
            varErrors += 1;
          }
        }
      }
      const extra = [...ourMap.keys()].filter((anchor) => !refMap.has(anchor));
      if (extra.length) warnings.push(`extra classes: ${extra.join(", ")}`);
      localRows.push({
        slug,
        theme,
        classes: refCount,
        missing,
        styles: styleErrors,
        vars: varErrors,
        errors: errors.length,
      });
    } else {
      localRows.push({
        slug,
        theme,
        classes: refCount,
        missing: refCount,
        styles: 0,
        vars: 0,
        errors: errors.length,
      });
    }
    for (const error of errors) lines.push(`${slug} ${theme} ${error}\n`);
    for (const warning of warnings) lines.push(`${slug} ${theme} ${warning}\n`);
    if (errors.length) localFailures.push(`${slug} ${theme}: ${errors.length} error(s)`);
    if (errors.length === 0 && !ourNodes) localFailures.push(`${slug} ${theme}: not rendered`);
    await ourPage.close();
  }
  if (bases.length > 1) {
    lines.push(`${slug}: multiple base classes (${bases.join(", ")})\n`);
  }
  return { index, rows: localRows, lines, failures: localFailures };
}

const pending = slugs.map((slug, index) => ({ slug, index }));
const buckets = Array.from({ length: WORKERS }, (_, worker) =>
  pending.filter((entry) => entry.index % WORKERS === worker),
);
const results = (
  await Promise.all(
    buckets.map(async (bucket) => {
      if (!bucket.length) return [];
      const referencePage = await context.newPage();
      await referencePage.route("**/*", (route) => route.abort());
      const collected = [];
      for (const entry of bucket) collected.push(await verifySlug(entry, referencePage));
      await referencePage.close();
      return collected;
    }),
  )
)
  .flat()
  .toSorted((left, right) => left.index - right.index);
const rows = results.flatMap((entry) => entry.rows);
failures.push(...results.flatMap((entry) => entry.failures));
for (const line of results.flatMap((entry) => entry.lines)) process.stdout.write(line);

await browser.close();

const header = ["slug", "theme", "classes", "missing", "styles", "vars", "status"];
const body = rows.map((row) => [
  row.slug,
  row.theme,
  String(row.classes),
  String(row.missing),
  String(row.styles),
  String(row.vars),
  row.errors === 0 ? "ok" : "FAIL",
]);
const widths = header.map((cell, index) =>
  Math.max(cell.length, ...body.map((row) => row[index].length)),
);
const line = (cells) => cells.map((cell, index) => cell.padEnd(widths[index])).join("  ");
process.stdout.write(`\n${line(header)}\n${body.map(line).join("\n")}\n`);
const clean = new Set(body.filter((row) => row[6] === "ok").map((row) => row[0]));
process.stdout.write(
  `\n${slugs.length - clean.size} slugs with errors · ${clean.size} clean\n${
    failures.length ? `${failures.join("\n")}\n` : ""
  }`,
);
process.exit(failures.length ? 1 : 0);
