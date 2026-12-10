import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { conditions: ["@danzatsu/source", "development", "browser"] },
  test: {
    environment: "jsdom",
    pool: "vmThreads",
    setupFiles: ["./src/test-setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
