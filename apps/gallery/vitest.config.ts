import { defineConfig } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";
import react from "@vitejs/plugin-react";

/**
 * Visual regression run for every gallery example, in both themes.
 *
 * Separate from `bun run check`: it starts Playwright, renders each example in
 * a real browser and compares element screenshots against `test/__screenshots__`.
 */
export default defineConfig({
  // Suites run in parallel: a shared dep cache would be rewritten by all three at once.
  cacheDir: "node_modules/.vite/react",
  plugins: [react()],
  resolve: { conditions: ["@danzatsu/source", "development", "browser"] },
  test: {
    include: ["test/**/*.vrt.test.tsx"],
    exclude: ["test/solid.vrt.test.tsx", "test/angular.vrt.test.ts"],
    setupFiles: ["./test/setup.visual.ts"],
    browser: {
      enabled: true,
      provider: playwright(),
      headless: true,
      instances: [{ browser: "chromium", viewport: { width: 1280, height: 900 } }],
      screenshotDirectory: "__screenshots__",
      locators: { testIdAttribute: "data-testid" },
      expect: {
        toMatchScreenshot: {
          comparatorName: "pixelmatch",
          comparatorOptions: { allowedMismatchedPixelRatio: 0.01, threshold: 0.2 },
        },
      },
    },
  },
});
