import { resolve } from "node:path";
import { defineConfig } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";
import vue from "@vitejs/plugin-vue";

/** The React baselines are the only baselines: this file never writes its own. */
const BASELINES = "test/__screenshots__/examples.vrt.test.tsx";

export default defineConfig({
  // Suites run in parallel: a shared dep cache would be rewritten by all three at once.
  cacheDir: "node_modules/.vite/vue",
  plugins: [vue()],
  resolve: { conditions: ["@danzatsu/source", "development", "browser"] },
  optimizeDeps: {
    exclude: [
      "@shikijs/langs/javascript",
      "@shikijs/langs/json",
      "@shikijs/langs/jsx",
      "@shikijs/langs/python",
      "@shikijs/langs/shellscript",
      "@shikijs/langs/tsx",
      "@shikijs/langs/typescript",
      "@shikijs/themes/github-dark",
      "@shikijs/themes/github-light",
      "@shikijs/transformers",
      "@ui-sdk/core",
      "@ui-sdk/vue",
      "@danzatsu/agent-ui-vue",
      "@danzatsu/agent-ui-blocks-vue",
      "shiki/core",
      "shiki/engine/javascript",
    ],
  },
  server: { fs: { allow: ["../../"] } },
  test: {
    include: ["test/vue.vrt.test.ts"],
    setupFiles: ["./test/setup.vue.ts"],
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
          resolveScreenshotPath: ({ arg, ext, root, browserName, platform }) =>
            resolve(root, BASELINES, `${arg}-${browserName}-${platform}${ext}`),
        },
      },
    },
  },
});
