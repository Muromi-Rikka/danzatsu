import { angular } from "@analogjs/vite-plugin-angular";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    angular({
      jit: true,
      tsconfig: fileURLToPath(new URL("tsconfig.spec.json", import.meta.url)),
      workspaceRoot: fileURLToPath(new URL(".", import.meta.url)),
      include: ["src/**/*.ts", "test/**/*.ts"],
    }),
  ],
  resolve: { conditions: ["@danzatsu/source", "development", "browser"] },
  test: {
    environment: "jsdom",
    fileParallelism: false,
    pool: "vmThreads",
    setupFiles: ["./src/test-setup.ts"],
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
  },
});
