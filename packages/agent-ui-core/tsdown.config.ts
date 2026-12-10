import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/manifest.ts", "src/lib/*.ts"],
  outDir: "dist",
  tsconfig: "tsconfig.build.json",
  format: ["esm"],
  platform: "browser",
  target: "esnext",
  dts: true,
  publint: { level: "error" },
  attw: { profile: "esm-only", level: "error", ignoreRules: ["no-resolution"] },
});
