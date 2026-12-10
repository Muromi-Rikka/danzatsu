import { defineConfig } from "tsdown";

export default defineConfig({
  entry: [
    "src/**/*.ts",
    "!src/**/*.test.ts",
    "!src/**/*.d.ts",
    "!src/test-setup.ts",
    "!src/test-utils.ts",
  ],
  outDir: "dist",
  tsconfig: "tsconfig.build.json",
  format: ["esm"],
  platform: "browser",
  target: "esnext",
  dts: true,
  publint: { level: "error" },
  attw: { profile: "esm-only", level: "error", ignoreRules: ["no-resolution"] },
});
