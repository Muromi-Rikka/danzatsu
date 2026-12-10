import { defineConfig } from "vitest/config";
import solid from "@solidjs/vite-plugin";

export default defineConfig({
  plugins: [solid()],
  resolve: { conditions: ["@danzatsu/source", "development", "browser"] },
  test: {
    retry: 2,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    environment: "jsdom",
    pool: "vmThreads",
    setupFiles: ["./src/test-setup.ts"],
    include: ["src/**/*.test.{ts,tsx}", "test/**/*.test.{ts,tsx}"],
  },
});
