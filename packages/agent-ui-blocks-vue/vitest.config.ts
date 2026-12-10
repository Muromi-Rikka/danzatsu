import { defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  resolve: { conditions: ["@danzatsu/source", "development", "browser"] },
  test: {
    retry: 2,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    environment: "jsdom",
    pool: "vmThreads",
    setupFiles: ["./src/test-setup.ts"],
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
  },
});
