import { chromium } from "playwright";
import { SITE_ROUTES } from "../packages/site/src/routes.ts";

/**
 * Proves the Astro site: every file route serves the expected head, and the
 * island renders the shared documentation pages from the real URL.
 */
const BASE = process.env.WEBSITE_URL ?? "http://127.0.0.1:47081";

const problems = [];
const decoded = (text) =>
  text
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&nbsp;", "\u00a0");

for (const route of SITE_ROUTES) {
  try {
    const response = await fetch(`${BASE}${route.path}`, { redirect: "follow" });
    if (response.status !== 200) {
      problems.push(`${route.path}: status ${response.status}`);
      continue;
    }
    if (!response.headers.get("content-type")?.includes("text/html")) {
      problems.push(`${route.path}: content-type ${response.headers.get("content-type")}`);
      continue;
    }
    const html = await response.text();
    const lang = /<html[^>]*\blang="([^"]+)"/.exec(html)?.[1];
    if (lang !== route.lang) problems.push(`${route.path}: lang "${lang}" != "${route.lang}"`);
    const title = /<title>([\s\S]*?)<\/title>/.exec(html)?.[1]?.trim();
    if (decoded(title ?? "") !== route.title) {
      problems.push(`${route.path}: title "${title}" != "${route.title}"`);
    }
    if (!html.includes("<astro-island")) problems.push(`${route.path}: no astro-island`);
    if (!html.includes("component-url")) problems.push(`${route.path}: no component-url`);
  } catch (error) {
    problems.push(`${route.path}: ${String(error)}`);
  }
}

// The registry is gone: the components ship as npm packages only.
for (const kind of ["react", "solid"]) {
  try {
    const response = await fetch(`${BASE}/registry/${kind}/registry.json`);
    if (response.status !== 404) {
      problems.push(`registry ${kind}: status ${response.status}, expected 404`);
    }
  } catch (error) {
    problems.push(`registry ${kind}: ${String(error)}`);
  }
}

try {
  const response = await fetch(`${BASE}/registry/react/button.json`);
  if (response.status !== 404) {
    problems.push(`registry button: status ${response.status}, expected 404`);
  }
} catch (error) {
  problems.push(`registry button: ${String(error)}`);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

const check = async (label, path, run) => {
  try {
    await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    await run();
  } catch (error) {
    problems.push(`${label}: ${String(error)}`);
  }
};

await check("home", "/", async () => {
  await page.waitForSelector(".lp-hero2__title", { timeout: 15000 });
});

await check("library", "/components", async () => {
  await page.waitForSelector(".library-page", { timeout: 15000 });
});

await check("component", "/components/agent-tree", async () => {
  await page.waitForSelector(".doc__title", { timeout: 15000 });
  await page.waitForFunction(() => document.title.includes("Agent Tree"), null, { timeout: 15000 });
  const seen = await page.evaluate(() => ({
    title: document.querySelector(".doc__title")?.textContent?.trim() ?? "",
    install: document.querySelector(".doc__install code")?.textContent?.trim() ?? "",
    bar: document.querySelector(".preview-bar")?.textContent?.trim() ?? "",
    compare: document.querySelectorAll(".compare__row").length,
  }));
  if (seen.title !== "Agent Tree") problems.push(`component: title "${seen.title}"`);
  if (!seen.install.includes("@danzatsu/agent-ui-blocks/agent-tree")) {
    problems.push(`component: install "${seen.install}"`);
  }
  for (const label of ["React", "Solid", "Angular", "Vue", "Preview", "Code"]) {
    if (!seen.bar.includes(label)) problems.push(`component: bar missing "${label}"`);
  }
  if (seen.compare !== 0) problems.push(`component: ${seen.compare} compare rows`);

  const bar = page.locator(".preview-bar");
  await bar.getByRole("radio", { name: "Solid", exact: true }).click();
  await page.waitForSelector("[data-solid='ready']", { timeout: 30000 });
  await bar.getByRole("radio", { name: "Angular", exact: true }).click();
  await page.waitForSelector("[data-angular='ready']", { timeout: 30000 });
  await bar.getByRole("radio", { name: "Vue", exact: true }).click();
  await page.waitForSelector("[data-vue='ready']", { timeout: 30000 });
  await bar.getByRole("radio", { name: "React", exact: true }).click();
  await bar.getByRole("tab", { name: "Code", exact: true }).click();
  await page.waitForSelector(".doc-code", { timeout: 15000 });
});

await check("zh component", "/zh/components/agent-monitor", async () => {
  await page.waitForSelector(".doc__title", { timeout: 15000 });
  await page.waitForFunction(() => document.title.includes("Agent Monitor"), null, {
    timeout: 15000,
  });
  const seen = await page.evaluate(() => ({
    title: document.querySelector(".doc__title")?.textContent?.trim() ?? "",
    bar: document.querySelector(".preview-bar")?.textContent?.trim() ?? "",
    headings: [...document.querySelectorAll(".doc__h2")].map(
      (node) => node.textContent?.trim() ?? "",
    ),
  }));
  if (seen.title !== "Agent Monitor") problems.push(`zh component: title "${seen.title}"`);
  if (!seen.bar.includes("预览") || !seen.bar.includes("代码")) {
    problems.push(`zh component: bar "${seen.bar}"`);
  }
  if (!seen.headings.some((heading) => heading.includes("何时使用"))) {
    problems.push(`zh component: headings "${seen.headings.join(" | ")}"`);
  }
});

await check("design system", "/design-system/colors", async () => {
  await page.waitForSelector(".dsx__title", { timeout: 15000 });
});

await check("docs", "/docs/theming", async () => {
  await page.waitForSelector(".doc__title", { timeout: 15000 });
});

await check("bare legacy", "/?c=agent-tree&bare=1&w=760&theme=dark", async () => {
  await page.waitForSelector(".gallery__frame [class*='ui-']", { timeout: 15000 });
});

await check("bare angular", "/?c=agent-tree&bare=1&fw=angular&w=760&theme=dark", async () => {
  await page.waitForSelector("[data-angular='ready']", { timeout: 15000 });
  await page.waitForSelector(".gallery__frame [class*='ui-']", { timeout: 15000 });
});

await check("bare vue", "/?c=agent-tree&bare=1&fw=vue&w=760&theme=dark", async () => {
  await page.waitForSelector("[data-vue='ready']", { timeout: 15000 });
  await page.waitForSelector(".gallery__frame [class*='ui-']", { timeout: 15000 });
});

await browser.close();

if (problems.length) {
  console.log(`PROBLEMS:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log(`${SITE_ROUTES.length} routes ok`);
