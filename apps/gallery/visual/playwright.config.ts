import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";
import { BASE, SNAPSHOT_ROOT } from "./env";

const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));

/**
 * The pixel track. Baselines are Linux-only: font rasterisation and Chromium flags decide
 * the pixels, so a local macOS/Windows run would compare apples to oranges.
 *
 *   bun run visual:test            # compare (Linux container / CI)
 *   bun run visual:test:local      # mount/route check, no pixels, any OS
 *   bun run visual:container       # the Linux way to regenerate or compare locally
 */
const CI = process.env.CI === "true";
const LINUX = process.platform === "linux";
const WORKER = process.env.TEST_WORKER_INDEX !== undefined;
const IGNORE_SNAPSHOTS = process.argv.includes("--ignore-snapshots");
const ALLOW_LOCAL = process.env.VISUAL_ALLOW_LOCAL === "1";

if (!LINUX && !IGNORE_SNAPSHOTS && !ALLOW_LOCAL && !WORKER) {
  throw new Error(
    "visual baselines are Linux-only. Use `bun run visual:container`, or `bun run visual:test:local` for a mount-only run.",
  );
}

/** Fixed adjustments the old suite used; they keep text metrics stable across machines. */
const chromiumArgs = ["--font-render-hinting=none", "--disable-lcd-text"];
if (process.env.VISUAL_IN_CONTAINER === "1") chromiumArgs.push("--no-sandbox");

export default defineConfig({
  testDir: ".",
  outputDir: "./.results",
  snapshotPathTemplate: `${SNAPSHOT_ROOT}/{arg}{ext}`,
  fullyParallel: true,
  forbidOnly: CI,
  retries: 1,
  ...(CI ? { workers: 4 } : {}),
  timeout: 60_000,
  /** Never write baselines by default: a missing PNG is a failure, not a new truth. */
  updateSnapshots: "none",
  expect: {
    timeout: 10_000,
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.002,
      threshold: 0.2,
      animations: "disabled",
      caret: "hide",
      scale: "css",
    },
  },
  reporter: CI
    ? [["blob"], ["list"]]
    : [["html", { outputFolder: "./.report", open: "never" }], ["list"]],
  use: {
    baseURL: BASE,
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: "light",
    locale: "en-US",
    timezoneId: "UTC",
    reducedMotion: "reduce",
    trace: "on-first-retry",
    launchOptions: { args: chromiumArgs },
  },
  projects: [
    { name: "react", testMatch: "**/*.spec.ts" },
    { name: "solid", testMatch: "**/*.spec.ts" },
    { name: "angular", testMatch: "**/*.spec.ts" },
    { name: "vue", testMatch: "**/*.spec.ts" },
  ],
  ...(process.env.VISUAL_BASE_URL
    ? {}
    : {
        webServer: {
          command: "bun run visual:serve",
          cwd: REPO_ROOT,
          url: BASE,
          reuseExistingServer: !CI,
          timeout: 120_000,
          stdout: "pipe",
          stderr: "pipe",
        },
      }),
});
