import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { EXAMPLES } from "../packages/site/src/examples/catalog.ts";

const BASE = process.env.GALLERY_URL ?? "http://localhost:4188";
const manifestText = await readFile("packages/agent-ui-core/src/manifest.ts", "utf8");
const entries = [
  ...manifestText.matchAll(
    /slug: "([^"]+)",\n    layer: "(primitive|block)",\n    title: "([^"]+)",\n    exportName: "([^"]+)",/g,
  ),
].map((match) => ({ slug: match[1], layer: match[2], exportName: match[4] }));
if (entries.length !== 128) throw new Error(`manifest: ${entries.length} entries, expected 128`);
const slugs = entries.map((entry) => entry.slug);

const totalExamples = Object.values(EXAMPLES).reduce((sum, cases) => sum + cases.length, 0);
if (totalExamples !== 306) throw new Error(`catalog: ${totalExamples} examples, expected 306`);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const problems = [];
const details = [];

// Slugs are independent, so parallel worker pages keep this smoke bound on the gallery
// instead of on sequential navigations. Coverage counts merge below in manifest order.
const WORKERS = Math.max(1, Math.min(Number(process.env.SMOKE_WORKERS ?? 4), slugs.length));
async function smokeSlug({ slug }, slugPage) {
  const found = { problems: [], details: [], demos: 0, rows: 0, panes: 0 };

  let onError;
  let onConsole;
  try {
    const errors = [];
    onError = (error) => errors.push(String(error));
    onConsole = (message) => {
      if (message.type() === "error") errors.push(message.text());
    };
    slugPage.on("pageerror", onError);
    slugPage.on("console", onConsole);

    await slugPage.goto(`${BASE}/components/${slug}`, { waitUntil: "domcontentloaded" });
    await slugPage.waitForSelector(".compare__row", { timeout: 30000 });

    const expectedRows = (EXAMPLES[slug]?.length ?? 0) + 1;
    const rows = await slugPage.locator(".compare__row").count();
    const panes = await slugPage.locator(".compare__pane").count();
    if (rows !== expectedRows)
      found.problems.push(`${slug}: expected ${expectedRows} rows, saw ${rows}`);
    if (panes !== expectedRows * 4) {
      found.problems.push(`${slug}: expected ${expectedRows * 4} panes, saw ${panes}`);
    }

    const frames = slugPage.locator(".compare__frame");
    const frameCount = await frames.count();
    if (frameCount !== expectedRows * 4) {
      found.problems.push(`${slug}: expected ${expectedRows * 4} frames, saw ${frameCount}`);
    }

    let mounted = 0;
    for (let index = 0; index < frameCount; index += 1) {
      const handle = await frames.nth(index).elementHandle();
      const ok = handle
        ? await slugPage
            .waitForFunction(
              (frame) => {
                if (frame.querySelector("[class*='ui-']")) return true;
                return [...frame.querySelectorAll("astro-island")].some((island) =>
                  [...island.children].some(
                    (child) => child.tagName !== "SCRIPT" && child.tagName !== "STYLE",
                  ),
                );
              },
              handle,
              { timeout: 60000, polling: 100 },
            )
            .then(() => true)
            .catch(() => false)
        : false;
      if (ok) mounted += 1;
    }
    found.details.push(`${slug} rows ${rows} panes ${panes} mounted ${mounted}/${frameCount}`);
    if (mounted !== frameCount) {
      found.problems.push(`${slug}: ${frameCount - mounted} of ${frameCount} panes never mounted`);
    }

    found.demos = 1;
    found.rows = expectedRows - 1;
    found.panes = (expectedRows - 1) * 4;

    await slugPage.goto(`${BASE}/?c=${slug}&bare=1&fw=angular&theme=light&motion=off`, {
      waitUntil: "domcontentloaded",
    });
    const angularBare = await slugPage
      .waitForSelector("[data-angular='ready']", { timeout: 30000 })
      .then(() => true)
      .catch(() => false);
    if (!angularBare) found.problems.push(`${slug}: Angular bare route did not mount`);
    else {
      const root = await slugPage
        .locator(".gallery__frame [class*='ui-']")
        .first()
        .waitFor({ state: "attached", timeout: 30000 })
        .then(() => true)
        .catch(() => false);
      if (!root) found.problems.push(`${slug}: Angular bare route rendered no ui- root`);
    }

    await slugPage.goto(`${BASE}/?c=${slug}&bare=1&fw=solid&theme=light&motion=off`, {
      waitUntil: "domcontentloaded",
    });
    const solidBare = await slugPage
      .waitForSelector("[data-solid='ready']", { timeout: 30000 })
      .then(() => true)
      .catch(() => false);
    if (!solidBare) found.problems.push(`${slug}: Solid bare route did not mount`);
    else {
      const root = await slugPage
        .locator(".gallery__frame [class*='ui-']")
        .first()
        .waitFor({ state: "attached", timeout: 30000 })
        .then(() => true)
        .catch(() => false);
      if (!root) found.problems.push(`${slug}: Solid bare route rendered no ui- root`);
    }

    await slugPage.goto(`${BASE}/?c=${slug}&bare=1&fw=vue&theme=light&motion=off`, {
      waitUntil: "domcontentloaded",
    });
    const vueBare = await slugPage
      .waitForSelector("[data-vue='ready']", { timeout: 30000 })
      .then(() => true)
      .catch(() => false);
    if (!vueBare) found.problems.push(`${slug}: Vue bare route did not mount`);
    else {
      const root = await slugPage
        .locator(".gallery__frame [class*='ui-']")
        .first()
        .waitFor({ state: "attached", timeout: 30000 })
        .then(() => true)
        .catch(() => false);
      if (!root) found.problems.push(`${slug}: Vue bare route rendered no ui- root`);
    }

    if (slug === "agent-tree") {
      const exampleId = EXAMPLES["agent-tree"]?.[0]?.id ?? "default";
      await slugPage.goto(
        `${BASE}/?c=agent-tree&bare=1&fw=solid&example=${exampleId}&theme=light&motion=off`,
        { waitUntil: "domcontentloaded" },
      );
      await slugPage.waitForSelector("[data-solid='ready']", { timeout: 30000 });
      await slugPage.locator(".gallery__frame [class*='ui-']").first().waitFor({ timeout: 30000 });

      await slugPage.goto(
        `${BASE}/?c=agent-tree&bare=1&fw=vue&example=${exampleId}&theme=light&motion=off`,
        { waitUntil: "domcontentloaded" },
      );
      await slugPage.waitForSelector("[data-vue='ready']", { timeout: 30000 });
      await slugPage.locator(".gallery__frame [class*='ui-']").first().waitFor({ timeout: 30000 });

      await slugPage.goto(
        `${BASE}/?c=agent-tree&bare=1&fw=react&example=${exampleId}&theme=light&motion=off`,
        { waitUntil: "domcontentloaded" },
      );
      await slugPage.locator(".gallery__frame [class*='ui-']").first().waitFor({ timeout: 30000 });
    }

    if (errors.length) found.problems.push(`${slug}: ${errors[0]}`);
  } catch (error) {
    found.problems.push(`${slug}: ${String(error)}`);
  }

  if (onError) slugPage.off("pageerror", onError);
  if (onConsole) page.off("console", onConsole);
  return found;
}

const pending = slugs.map((slug, index) => ({ slug, index }));
const buckets = Array.from({ length: WORKERS }, (_, worker) =>
  pending.filter((entry) => entry.index % WORKERS === worker),
);
const results = (
  await Promise.all(
    buckets.map(async (bucket) => {
      if (!bucket.length) return [];
      const workerPage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      const collected = [];
      for (const entry of bucket) {
        const result = await smokeSlug(entry, workerPage);
        result.index = entry.index;
        collected.push(result);
      }
      await workerPage.close();
      return collected;
    }),
  )
)
  .flat()
  .toSorted((left, right) => left.index - right.index);
details.push(...results.flatMap((entry) => entry.details));
problems.push(...results.flatMap((entry) => entry.problems));
const pageDemos = results.reduce((sum, entry) => sum + entry.demos, 0);
const exampleRows = results.reduce((sum, entry) => sum + entry.rows, 0);
const examplePanes = results.reduce((sum, entry) => sum + entry.panes, 0);

if (pageDemos !== 128) problems.push(`compare coverage: ${pageDemos}/128 component pages`);
if (exampleRows !== 306) problems.push(`compare coverage: ${exampleRows}/306 example rows`);
if (examplePanes !== 1224) problems.push(`compare coverage: ${examplePanes}/1224 example panes`);

const designSystem = JSON.parse(
  await readFile("packages/site/src/content/design-system.json", "utf8"),
);
let dsOk = 0;
for (const entry of designSystem.pages ?? []) {
  const errors = [];
  const onError = (error) => errors.push(String(error));
  const onConsole = (message) => {
    if (message.type() === "error") errors.push(message.text());
  };
  page.on("pageerror", onError);
  page.on("console", onConsole);
  await page.goto(`${BASE}${entry.path}`, { waitUntil: "domcontentloaded" });
  const rendered = await page
    .waitForSelector(".dsx", { timeout: 30000 })
    .then(() => true)
    .catch(() => false);
  let ok = rendered;
  if (!rendered) problems.push(`design-system ${entry.key}: no .dsx rendered`);
  else {
    const seen = await page.evaluate(() => ({
      title: document.querySelector(".dsx__title")?.textContent?.trim() ?? "",
      ink: getComputedStyle(document.querySelector(".dsx")).getPropertyValue("--dz-ink").trim(),
      counts: {
        sections: document.querySelectorAll(".dsx-spec").length,
        rows: document.querySelectorAll(".dsx-row").length,
        cards: document.querySelectorAll(".dsx-cards .dsx-card").length,
        links: document.querySelectorAll(".dsx-link").length,
        icons: document.querySelectorAll(".dsx-icon").length,
      },
    }));
    if (seen.title !== entry.title) {
      problems.push(`design-system ${entry.key}: title "${seen.title}" != "${entry.title}"`);
      ok = false;
    }
    for (const [field, expected] of Object.entries(entry.counts ?? {})) {
      if (seen.counts[field] !== expected) {
        problems.push(
          `design-system ${entry.key}: expected ${field} ${expected}, saw ${seen.counts[field]}`,
        );
        ok = false;
      }
    }
    if (!seen.ink) {
      problems.push(`design-system ${entry.key}: renders no --dz-ink token`);
      ok = false;
    }
  }
  if (errors.length) {
    problems.push(`design-system ${entry.key}: ${errors[0]}`);
    ok = false;
  }
  details.push(`design-system ${entry.key} ${ok ? "ok" : "FAILED"} ${entry.title}`);
  if (ok) dsOk += 1;
  page.off("pageerror", onError);
  page.off("console", onConsole);
}

const guides = JSON.parse(await readFile("packages/site/src/i18n/content/en/guides.json", "utf8"));
let docsOk = 0;
for (const entry of guides.pages ?? []) {
  const errors = [];
  const onError = (error) => errors.push(String(error));
  const onConsole = (message) => {
    if (message.type() === "error") errors.push(message.text());
  };
  page.on("pageerror", onError);
  page.on("console", onConsole);
  await page.goto(`${BASE}${entry.path}`, { waitUntil: "domcontentloaded" });
  const rendered = await page
    .waitForSelector(".doc__title", { timeout: 30000 })
    .then(() => true)
    .catch(() => false);
  let ok = rendered;
  if (!rendered) problems.push(`docs ${entry.key}: no .doc__title rendered`);
  else {
    const seen = await page.evaluate(() => ({
      title: document.querySelector(".doc__title")?.textContent?.trim() ?? "",
      sections: document.querySelectorAll(".doc__section").length,
    }));
    if (seen.title !== entry.title) {
      problems.push(`docs ${entry.key}: title "${seen.title}" != "${entry.title}"`);
      ok = false;
    }
    if (seen.sections < 2) {
      problems.push(`docs ${entry.key}: only ${seen.sections} sections`);
      ok = false;
    }
  }
  if (errors.length) {
    problems.push(`docs ${entry.key}: ${errors[0]}`);
    ok = false;
  }
  details.push(`docs ${entry.key} ${ok ? "ok" : "FAILED"} ${entry.title}`);
  if (ok) docsOk += 1;
  page.off("pageerror", onError);
  page.off("console", onConsole);
}

await page.goto(`${BASE}/components/agent-tree`, { waitUntil: "domcontentloaded" });
await page.waitForSelector(".compare__frame [class*='ui-']", { timeout: 30000 });
const themes = await page.evaluate(async () => {
  const root = document.querySelector(".compare__frame [class*='ui-']");
  if (!root) return null;
  const read = () => {
    const style = getComputedStyle(root);
    return {
      color: style.color,
      background: style.backgroundColor,
      border: style.borderTopColor,
      muted: style.getPropertyValue("--dz-muted").trim(),
    };
  };
  const before = read();
  document.documentElement.dataset.theme = "dark";
  await new Promise((resolve) => setTimeout(resolve, 60));
  const dark = read();
  document.documentElement.dataset.theme = "light";
  document.documentElement.dataset.motion = "off";
  await new Promise((resolve) => setTimeout(resolve, 60));
  const light = read();
  return { before, dark, light };
});
const lights = await page.evaluate(() => {
  const root = document.querySelector(".compare__frame [class*='ui-']");
  const nodes = root ? [...root.querySelectorAll("*")] : [];
  const animated = nodes
    .map((node) => getComputedStyle(node).animationDuration)
    .filter((value) => value !== "0s" && value !== "");
  return { animated: animated.slice(0, 3), count: animated.length };
});

await page.setViewportSize({ width: 420, height: 900 });
await page.waitForTimeout(400);
const narrow = await page.evaluate(() => {
  const grid = document.querySelector(".compare__grid");
  const root = document.querySelector(".compare__frame [class*='ui-']");
  return {
    columns: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 0,
    root: root?.getBoundingClientRect().width ?? 0,
  };
});

// The Chinese site: a fresh context that asks for zh-CN exercises the /zh
// routing, the translated chrome and the locale switch.
const cjk = /[\u4e00-\u9fff]/;
const zhContext = await browser.newContext({ locale: "zh-CN" });
const zhPage = await zhContext.newPage();
const zhProblems = [];
zhPage.on("pageerror", (error) => zhProblems.push(String(error)));
zhPage.on("console", (message) => {
  if (message.type() === "error") zhProblems.push(message.text());
});
const checkZh = async (label, run) => {
  try {
    await run();
  } catch (error) {
    zhProblems.push(`zh ${label}: ${String(error)}`);
  }
};

await checkZh("home", async () => {
  await zhPage.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await zhPage.waitForSelector(".lp-hero2__title", { timeout: 30000 });
  const seen = await zhPage.evaluate(() => ({
    path: location.pathname,
    lang: document.documentElement.lang,
    title: document.querySelector(".lp-hero2__title")?.textContent?.trim() ?? "",
    document: document.title,
  }));
  if (seen.path !== "/zh") zhProblems.push(`zh home: path ${seen.path} != /zh`);
  if (seen.lang !== "zh-CN") zhProblems.push(`zh home: lang ${seen.lang} != zh-CN`);
  if (seen.title !== "可逐层检视的 Agent UI 组件。") {
    zhProblems.push(`zh home: title "${seen.title}"`);
  }
  if (!seen.document.includes("Danzatsu") || !cjk.test(seen.document)) {
    zhProblems.push(`zh home: document.title "${seen.document}"`);
  }
});

await checkZh("component", async () => {
  await zhPage.goto(`${BASE}/zh/components/agent-monitor`, { waitUntil: "domcontentloaded" });
  await zhPage.waitForSelector(".compare__row", { timeout: 30000 });
  const seen = await zhPage.evaluate(() => ({
    title: document.querySelector(".doc__title")?.textContent?.trim() ?? "",
    bar: document.querySelector(".compare-bar")?.textContent?.trim() ?? "",
    preview: document.querySelector(".compare__row h3")?.textContent?.trim() ?? "",
    rows: document.querySelectorAll(".compare__row").length,
  }));
  if (seen.title !== "Agent Monitor") zhProblems.push(`zh component: title "${seen.title}"`);
  if (!seen.bar.includes("适配并排") || !seen.bar.includes("原始尺寸")) {
    zhProblems.push(`zh component: bar "${seen.bar}"`);
  }
  if (seen.preview !== "预览") zhProblems.push(`zh component: preview "${seen.preview}"`);

  await zhPage.click("[data-locale='en']");
  await zhPage.waitForSelector(".compare-bar", { timeout: 30000 });
  await zhPage.waitForFunction(
    () => document.querySelector(".compare-bar")?.textContent?.includes("Fit panes"),
    null,
    { timeout: 30000, polling: 100 },
  );
  const after = await zhPage.evaluate(() => location.pathname.replace(/\/+$/, ""));
  if (after !== "/components/agent-monitor") zhProblems.push(`zh switch: path ${after}`);
});

await checkZh("legacy", async () => {
  await zhPage.goto(`${BASE}/?c=agent-monitor`, { waitUntil: "domcontentloaded" });
  await zhPage.waitForFunction(
    () =>
      location.pathname === "/components/agent-monitor" ||
      location.pathname === "/components/agent-monitor/",
    null,
    { timeout: 30000, polling: 100 },
  );
  await zhPage.waitForSelector(".compare__row", { timeout: 30000 });
  const first = await zhPage.locator(".breadcrumb a").first().textContent();
  if (first?.trim() !== "Components") zhProblems.push(`zh legacy: breadcrumb "${first}"`);
});

await checkZh("design-system", async () => {
  await zhPage.goto(`${BASE}/zh/design-system/colors`, { waitUntil: "domcontentloaded" });
  await zhPage.waitForSelector(".dsx__title", { timeout: 30000 });
  const seen = await zhPage.evaluate(() => ({
    title: document.querySelector(".dsx__title")?.textContent?.trim() ?? "",
    first: document.querySelector(".dsx-spec__title")?.textContent?.trim() ?? "",
    names: [...document.querySelectorAll(".dsx-row__name")].map((node) => node.textContent ?? ""),
  }));
  if (seen.title !== "颜色") zhProblems.push(`zh design-system: title "${seen.title}"`);
  if (seen.first !== "文本") zhProblems.push(`zh design-system: first heading "${seen.first}"`);
  if (!seen.names.some((text) => text.includes("墨色"))) {
    zhProblems.push("zh design-system: no 墨色 row");
  }
});

await checkZh("docs", async () => {
  await zhPage.goto(`${BASE}/zh/docs/theming`, { waitUntil: "domcontentloaded" });
  await zhPage.waitForSelector(".doc__title", { timeout: 30000 });
  const seen = await zhPage.evaluate(() => ({
    title: document.querySelector(".doc__title")?.textContent?.trim() ?? "",
    headings: [...document.querySelectorAll(".doc__h2")].map((node) => node.textContent ?? ""),
    body: document.querySelector(".doc")?.textContent ?? "",
  }));
  if (seen.title !== "主题") zhProblems.push(`zh docs: title "${seen.title}"`);
  if (!cjk.test(seen.body)) zhProblems.push("zh docs: no Chinese body");
  if (seen.headings[0] !== "令牌") {
    zhProblems.push(`zh docs: first heading "${seen.headings[0] ?? ""}"`);
  }
});

await zhContext.close();
problems.push(...zhProblems);

await browser.close();
console.log(details.join("\n"));
console.log("");
console.log("themes", JSON.stringify(themes));
// Chromium serializes computed custom properties as hex; compare as rgba().
const asRgba = (value) => {
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(value ?? "");
  if (!hex?.[1]) return value;
  const digits = hex[1];
  const alpha = hex[2] ? Math.round((Number.parseInt(hex[2], 16) / 255) * 100) / 100 : 1;
  return `rgba(${Number.parseInt(digits.slice(0, 2), 16)}, ${Number.parseInt(digits.slice(2, 4), 16)}, ${Number.parseInt(digits.slice(4, 6), 16)}, ${alpha})`;
};
if (asRgba(themes?.dark?.muted) !== "rgba(255, 255, 255, 0.46)") {
  problems.push(`themes: dark --dz-muted is ${JSON.stringify(themes?.dark?.muted)}`);
}
if (asRgba(themes?.light?.muted) !== "rgba(0, 0, 0, 0.45)") {
  problems.push(`themes: light --dz-muted is ${JSON.stringify(themes?.light?.muted)}`);
}
if (narrow.columns !== 1) problems.push(`narrow: compare grid has ${narrow.columns} columns`);
console.log("motion-off animations", JSON.stringify(lights));
console.log("narrow", JSON.stringify(narrow));
console.log(
  `compare coverage ${pageDemos}/128 pages, ${exampleRows}/306 rows, ${examplePanes}/1224 panes`,
);
console.log(`design system pages ${dsOk}/${(designSystem.pages ?? []).length} ok`);
console.log(`docs pages ${docsOk}/${(guides.pages ?? []).length} ok`);
console.log(
  problems.length
    ? `PROBLEMS:\n${problems.join("\n")}`
    : `no console errors, all ${slugs.length} compare pages rendered`,
);
