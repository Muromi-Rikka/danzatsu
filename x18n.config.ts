import { defineConfig } from "@x18n/core";

export default defineConfig({
  sourceLocale: "en",
  locales: ["en", "zh"],
  presets: ["react-i18next"],
  resources: [
    { pattern: "packages/site/src/i18n/locales/{locale}/{namespace}.json" },
    { pattern: "packages/site/src/i18n/content/{locale}/{namespace}.json" },
  ],
  namespace: { default: "common", separator: ":" },
  usage: {
    include: ["packages/site/src/**/*", "scripts/**/*"],
    exclude: [
      "packages/site/src/content/**",
      "packages/site/src/i18n/locales/**",
      "packages/site/src/i18n/content/**",
    ],
  },
  checks: {
    "missing-translation": "error",
    "empty-translation": "error",
    "param-mismatch": "error",
  },
});
