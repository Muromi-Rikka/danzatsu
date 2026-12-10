import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";
import { angular } from "@analogjs/vite-plugin-angular";

/** The React baselines are the only baselines: this file never writes its own. */
const BASELINES = "test/__screenshots__/examples.vrt.test.tsx";
const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const ANGULAR_FILES = [
  "packages/agent-ui-angular/src/**/*.ts",
  "packages/agent-ui-angular/examples/**/*.ts",
  "packages/agent-ui-angular/pages/**/*.ts",
  "packages/agent-ui-blocks-angular/src/**/*.ts",
  "packages/agent-ui-blocks-angular/examples/**/*.ts",
  "packages/agent-ui-blocks-angular/pages/**/*.ts",
];

export default defineConfig({
  // Suites run in parallel: a shared dep cache would be rewritten by all three at once.
  cacheDir: "node_modules/.vite/angular",
  plugins: [
    angular({
      tsconfig: fileURLToPath(new URL("tsconfig.angular.vrt.json", import.meta.url)),
      workspaceRoot: REPO_ROOT,
      jit: true,
      include: ANGULAR_FILES,
    }),
  ],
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
      "@ui-sdk/angular",
      "@angular/core",
      "@angular/common",
      "@angular/compiler",
      "@angular/platform-browser",
      "@angular/platform-browser-dynamic",
      "@danzatsu/agent-ui-angular",
      "@danzatsu/agent-ui-blocks-angular",
      "shiki/core",
      "shiki/engine/javascript",
    ],
  },
  server: { fs: { allow: [REPO_ROOT] } },
  test: {
    include: ["test/angular.vrt.test.ts"],
    setupFiles: ["./test/setup.angular.ts"],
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
