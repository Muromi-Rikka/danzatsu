import { defineConfig } from "tsdown";

export default defineConfig({
  entry: [
    "src/**/*.{ts,tsx}",
    "!src/**/*.test.ts",
    "!src/**/*.test.tsx",
    "!src/**/*.d.ts",
    "!src/test-setup.ts",
  ],
  outDir: "dist",
  tsconfig: "tsconfig.build.json",
  format: ["esm"],
  platform: "browser",
  target: "esnext",
  dts: true,
  banner: { js: '"use client";' },
  publint: { level: "error" },
  attw: { profile: "esm-only", level: "error", ignoreRules: ["no-resolution"] },
});
