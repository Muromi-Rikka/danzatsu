import solid from "unplugin-solid/rolldown";
import { defineConfig, type UserConfig } from "tsdown";

const common: UserConfig = {
  entry: [
    "src/**/*.{ts,tsx}",
    "!src/**/*.test.ts",
    "!src/**/*.test.tsx",
    "!src/**/*.d.ts",
    "!src/test-setup.ts",
    "!src/test-utils.tsx",
  ],
  outDir: "dist",
  tsconfig: "tsconfig.build.json",
  format: ["esm"],
  platform: "browser",
  target: "esnext",
};

export default defineConfig([
  {
    ...common,
    clean: true,
    dts: true,
    publint: { level: "error" },
    attw: { profile: "esm-only", level: "error", ignoreRules: ["no-resolution"] },
    plugins: [solid({ solid: { generate: "dom", moduleName: "@solidjs/web", hydratable: false } })],
  },
  {
    ...common,
    clean: false,
    dts: false,
    outExtensions: () => ({ js: ".jsx" }),
    inputOptions: { transform: { jsx: "preserve" } },
  },
]);
