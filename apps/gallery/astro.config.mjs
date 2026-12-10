import react from "@astrojs/react";
import solid from "@astrojs/solid-js";
import angular from "@analogjs/astro-angular";
import vue from "@astrojs/vue";
import { defineConfig } from "astro/config";
import { fileURLToPath } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const ANGULAR_FILES = [
  "packages/agent-ui-angular/src/**/*.ts",
  "packages/agent-ui-angular/examples/**/*.ts",
  "packages/agent-ui-angular/pages/**/*.ts",
  "packages/agent-ui-blocks-angular/src/**/*.ts",
  "packages/agent-ui-blocks-angular/examples/**/*.ts",
  "packages/agent-ui-blocks-angular/pages/**/*.ts",
];

/**
 * Astro always sets `build.ssr`, so the Angular optimizer defines
 * `ngServerMode: "true"` for the whole build. In the browser bundle that turns
 * `afterNextRender` / `afterEveryRender` into no-ops (Angular's
 * `NOOP_AFTER_RENDER_REF`), which freezes component measurements. Force client
 * environments back to client mode; the server environment keeps `"true"`.
 */
function angularClientMode() {
  return {
    name: "danzatsu-angular-client-mode",
    enforce: "post",
    configEnvironment: {
      order: "post",
      handler(name, config) {
        const consumer = config.consumer ?? (name === "client" ? "client" : "server");
        if (consumer === "client") return { define: { ngServerMode: "false" } };
      },
    },
  };
}

const paths = (base) => fileURLToPath(new URL(base, import.meta.url));

export default defineConfig({
  output: "static",
  devToolbar: { enabled: false },
  integrations: [
    react({
      exclude: [
        "**/agent-ui-solid/**",
        "**/agent-ui-blocks-solid/**",
        "**/@ui-sdk/solid/**",
        "**/agent-ui-angular/**",
        "**/agent-ui-blocks-angular/**",
        "**/agent-ui-vue/**",
        "**/agent-ui-blocks-vue/**",
      ],
    }),
    solid({
      include: [
        "**/agent-ui-solid/src/**",
        "**/agent-ui-solid/examples/**",
        "**/agent-ui-solid/pages/**",
        "**/agent-ui-blocks-solid/src/**",
        "**/agent-ui-blocks-solid/examples/**",
        "**/agent-ui-blocks-solid/pages/**",
        "**/@ui-sdk/solid/dist/solid/**",
      ],
    }),
    angular({
      useAngularHydration: false,
      vite: {
        tsconfig: fileURLToPath(new URL("../../tsconfig.angular.json", import.meta.url)),
        jit: true,
        workspaceRoot: REPO_ROOT,
        include: ANGULAR_FILES,
      },
      transformFilter: (_code, id) => {
        const path = id.replaceAll("\\", "/");
        return (
          path.includes("/packages/agent-ui-angular/") ||
          path.includes("/packages/agent-ui-blocks-angular/")
        );
      },
    }),
    vue(),
  ],
  vite: {
    optimizeDeps: {
      exclude: [
        "@ui-sdk/core",
        "@ui-sdk/react",
        "@ui-sdk/solid",
        "@ui-sdk/angular",
        "@ui-sdk/vue",
        "@danzatsu/agent-ui-vue",
        "@danzatsu/agent-ui-blocks-vue",
        "@angular/core",
        "@angular/common",
        "@angular/platform-browser",
        "@danzatsu/agent-ui-angular",
        "@danzatsu/site",
        "@danzatsu/agent-ui-blocks-angular",
      ],
    },
    resolve: {
      conditions: ["@danzatsu/source", "development", "browser"],
      alias: [
        {
          find: /^@danzatsu\/agent-ui-blocks-angular\/marks$/,
          replacement: paths("../../packages/agent-ui-blocks-angular/src/lib/model-marks.ts"),
        },
        {
          find: /^@danzatsu\/agent-ui-angular\/([^/]+)$/,
          replacement: paths("../../packages/agent-ui-angular/src/") + "$1/index.ts",
        },
        {
          find: /^@danzatsu\/agent-ui-blocks-angular\/([^/]+)$/,
          replacement: paths("../../packages/agent-ui-blocks-angular/src/") + "$1/index.ts",
        },
        {
          find: /^@danzatsu\/agent-ui-blocks-vue\/marks$/,
          replacement: paths("../../packages/agent-ui-blocks-vue/src/lib/model-marks.ts"),
        },
        {
          find: /^@danzatsu\/agent-ui-vue\/([^/]+)$/,
          replacement: paths("../../packages/agent-ui-vue/src/") + "$1/index.ts",
        },
        {
          find: /^@danzatsu\/agent-ui-blocks-vue\/([^/]+)$/,
          replacement: paths("../../packages/agent-ui-blocks-vue/src/") + "$1/index.ts",
        },
      ],
    },
    plugins: [angularClientMode()],
    server: { fs: { allow: [REPO_ROOT] } },
  },
});
