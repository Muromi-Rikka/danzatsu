import { chromium } from "playwright";

/**
 * Animation parity gate: the same demo must keep moving in React, Solid and
 * Angular, and the observable animation signals (streak paths, eased readouts,
 * swap crossfades, page activity) must agree with React.
 *
 * Usage: bun scripts/animation-parity.mjs [--base http://127.0.0.1:47080] [slug...]
 */

const args = process.argv.slice(2);
const baseAt = args.indexOf("--base");
const BASE = baseAt >= 0 ? args[baseAt + 1] : "http://127.0.0.1:47080";
const requested = args.filter(
  (value, index) => value !== "--base" && index !== baseAt + 1 && !value.startsWith("http"),
);
const DEFAULT_SLUGS = [
  "tool-call-card",
  "agent-steering",
  "agent-checkpoints",
  "agent-timing",
  "agent-lanes",
  "trace-waterfall",
  "approval-gates",
  "autonomy-dial",
  "review-center",
  "inline-diff",
  "judge-bracket",
  "delegate-board",
  "agent-cursors",
  "conflict-radar",
  "collaboration-stream",
  "message-actions",
  "agent-graph",
  "agent-queue",
  "decision-tree",
  "model-picker",
  "switch",
  "textarea",
];
const slugs = requested.length > 0 ? requested : DEFAULT_SLUGS;
const FRAMEWORKS = ["React", "Solid", "Angular"];
const SAMPLE_BY_SLUG = {
  "message-actions": 7000,
  "model-picker": 13000,
  "review-center": 6000,
  "collaboration-stream": 6000,
};
const NEEDS_ROOT = { switch: "ui-switch", textarea: "ui-textarea" };
const WORKERS = 4;
const SAMPLE_MS = 1500;
const READY_MS = 15000;

const snapshot = (page) =>
  page.evaluate(() => {
    const frame = document.querySelector(".stage__shell .gallery__frame");
    if (!frame) return null;
    const root = frame.querySelector("[class*='ui-']");
    if (!root) return null;
    const style = getComputedStyle(root);
    return {
      cls: root.getAttribute("class") ?? "",
      text: (root.textContent ?? "").replace(/\s+/g, " ").slice(0, 600),
      nodes: frame.querySelectorAll("*").length,
      range: style.getPropertyValue("--ui-trwc-range").trim(),
      ymax: style.getPropertyValue("--ui-agqc-ymax").trim(),
      streak: [...frame.querySelectorAll(".ui-aggc__streak")].map((node) =>
        (node.getAttribute("d") ?? "").slice(0, 48),
      ),
      nums: [...frame.querySelectorAll(".ui-agqc__num")].map((node) => node.textContent ?? ""),
      out: frame.querySelectorAll(".ui-mac__swap-item[data-out], .ui-mdpc__swap-item[data-out]")
        .length,
      grow: [...frame.querySelectorAll(".ui-dctc__grow")].map((node) =>
        node instanceof HTMLElement ? node.style.height : "",
      ),
    };
  });

async function collect(page, ms) {
  const samples = [];
  for (let waited = 0; waited < ms; waited += 50) {
    const value = await snapshot(page);
    if (value) samples.push(value);
    await page.waitForTimeout(50);
  }
  return samples;
}

function measure(samples) {
  if (samples.length === 0) {
    return {
      changed: false,
      streakDistinct: 0,
      rangeChanged: false,
      rangeFractional: false,
      numDistinct: 0,
      outSeen: false,
      cls: "",
    };
  }
  const first = samples[0];
  const changed = samples.some(
    (value) =>
      value.text !== first.text ||
      value.nodes !== first.nodes ||
      value.range !== first.range ||
      value.ymax !== first.ymax ||
      value.streak.join("|") !== first.streak.join("|") ||
      value.nums.join("|") !== first.nums.join("|") ||
      value.out !== first.out,
  );
  const rangeValues = [...new Set(samples.map((value) => value.range).filter(Boolean))];
  const rangeFractional = rangeValues.some((value) => {
    const number = Number(value);
    return Number.isFinite(number) && Math.abs(number - Math.round(number)) > 0.01;
  });
  return {
    changed,
    streakDistinct: new Set(samples.map((value) => value.streak.join("|"))).size,
    rangeChanged: rangeValues.length > 1,
    rangeFractional,
    numDistinct: new Set(samples.map((value) => value.nums.join("|"))).size,
    outSeen: samples.some((value) => value.out > 0),
    cls: samples.at(-1)?.cls ?? "",
    grow: [...new Set(samples.flatMap((value) => value.grow).filter(Boolean))],
  };
}

async function mount(page, framework, scope) {
  const bar =
    scope === ".stage__shell"
      ? page.locator(".preview-bar").first()
      : page.locator(`${scope} .example__fw`).first();
  const radio = bar.getByRole("radio", { name: framework });
  if ((await radio.count()) === 0) return false;
  await radio.first().click();
  if (framework === "React") return true;
  await page
    .locator(`${scope} [data-${framework.toLowerCase()}='ready']`)
    .first()
    .waitFor({ timeout: READY_MS })
    .catch(() => undefined);
  await page
    .locator(`${scope} .gallery__frame [class*='ui-'], ${scope} .example__preview [class*='ui-']`)
    .first()
    .waitFor({ timeout: READY_MS })
    .catch(() => undefined);
  await page.waitForTimeout(150);
  return true;
}

async function checkSlug(page, slug) {
  const errors = [];
  const onConsole = (message) => {
    if (message.type() === "error") errors.push(message.text().slice(0, 240));
  };
  const onPageError = (error) => errors.push(String(error).slice(0, 240));
  page.on("console", onConsole);
  page.on("pageerror", onPageError);
  const details = [];
  const problems = [];
  const diff = (framework, message) => problems.push(`${slug} | ${framework} | ${message}`);
  try {
    await page.goto(`${BASE}/?c=${slug}`, { waitUntil: "domcontentloaded" });
    await page.locator(".preview-bar").first().waitFor({ timeout: READY_MS });
    let react = null;
    for (const framework of FRAMEWORKS) {
      errors.length = 0;
      if (!(await mount(page, framework, ".stage__shell"))) {
        diff(framework, "framework switch missing");
        continue;
      }
      await page.waitForTimeout(350);
      const samples = await collect(page, SAMPLE_BY_SLUG[slug] ?? SAMPLE_MS);
      const result = measure(samples);
      if (framework === "React") react = result;
      if (errors.length > 0 && framework !== "React") diff(framework, `console: ${errors[0]}`);
      if (samples.length === 0) {
        diff(framework, "stage rendered no ui root");
        continue;
      }
      if (framework !== "React") {
        if (react?.changed && !result.changed) diff(framework, "stage is static while React moves");
        if (slug === "agent-graph" && react?.changed && result.streakDistinct < 2) {
          diff(framework, "pulse streak path never moves");
        }
        if (slug === "agent-queue" && react?.changed && result.numDistinct < 2) {
          diff(framework, "readouts never ease");
        }
        if (react?.rangeFractional && !result.rangeFractional && result.rangeChanged) {
          diff(framework, "range jumps without a glide frame");
        }
        if (
          (slug === "message-actions" || slug === "model-picker") &&
          !result.outSeen &&
          errors.length === 0
        ) {
          diff(framework, "no outgoing swap item observed");
        }
      }
      const need = NEEDS_ROOT[slug];
      if (need && !result.cls.includes(need))
        diff(framework, `stage root is not ${need} (${result.cls})`);
      details.push(
        `${slug} | ${framework} | changed=${result.changed} streak=${result.streakDistinct} range=${result.rangeChanged}/${result.rangeFractional} nums=${result.numDistinct} out=${result.outSeen} grow=${result.grow.join(",")}`,
      );
    }
  } catch (error) {
    problems.push(`${slug} | setup | ${String(error).slice(0, 300)}`);
  } finally {
    page.off("console", onConsole);
    page.off("pageerror", onPageError);
  }
  for (const framework of ["Solid", "Angular"]) {
    errors.length = 0;
    try {
      const card = page.locator(".example").first();
      if ((await card.count()) === 0) continue;
      await mount(page, framework, ".example");
      await page.waitForTimeout(350);
      const filled = await page.evaluate(() => {
        const preview = document.querySelector(".example .example__preview");
        return preview ? preview.childElementCount : 0;
      });
      if (filled === 0) problems.push(`${slug} | ${framework} card | example preview is empty`);
      if (errors.length > 0) problems.push(`${slug} | ${framework} card | console: ${errors[0]}`);
    } catch (error) {
      problems.push(`${slug} | ${framework} card | ${String(error).slice(0, 200)}`);
    }
  }
  return { details, problems };
}

const browser = await chromium.launch();
const queue = [...slugs];
const results = await Promise.all(
  Array.from({ length: Math.min(WORKERS, slugs.length) }, async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const mine = [];
    while (queue.length > 0) {
      const slug = queue.shift();
      if (!slug) break;
      mine.push(await checkSlug(page, slug));
    }
    await page.close();
    return mine;
  }),
);
await browser.close();

const checks = results.flat();
const details = checks.flatMap((entry) => entry.details);
const problems = checks.flatMap((entry) => entry.problems);
console.log(details.join("\n"));
if (problems.length > 0) {
  console.error(`\nanimation parity: ${problems.length} difference(s)`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
console.log(`\nanimation parity: 0 differences across ${slugs.length} slugs`);
