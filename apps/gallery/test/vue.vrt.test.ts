import { createApp, nextTick, type Component } from "vue";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { EXAMPLES } from "../../../packages/site/src/examples/catalog";

const modules = import.meta.glob<{ default: Component }>(
  [
    "../../../packages/agent-ui-vue/examples/*/*.ts",
    "../../../packages/agent-ui-blocks-vue/examples/*/*.ts",
  ],
  { eager: true },
);

const byKey = new Map<string, Component>();
for (const [path, mod] of Object.entries(modules)) {
  const match = /examples\/([^/]+)\/([^/]+)\.ts$/.exec(path);
  if (match?.[1] && match[2]) byKey.set(`${match[1]}/${match[2]}`, mod.default);
}

const THEMES = ["light", "dark"] as const;

describe.each(Object.entries(EXAMPLES))("%s", (slug, cases) => {
  for (const { id } of cases) {
    for (const theme of THEMES) {
      it(`${id}/${theme}`, async () => {
        const Example = byKey.get(`${slug}/${id}`);
        if (!Example) throw new Error(`vue example module missing: ${slug}/${id}`);

        document.documentElement.dataset.theme = theme;
        document.documentElement.classList.toggle("dark", theme === "dark");

        const host = document.createElement("div");
        host.className = "example__preview";
        host.style.width = "760px";
        host.setAttribute("data-testid", "vrt-stage");
        document.body.append(host);

        const app = createApp(Example);
        app.mount(host);
        try {
          await nextTick();
          await document.fonts.ready;
          await nextTick();
          expect(host.querySelector("*"), `${slug}/${id} rendered markup`).not.toBeNull();
          await expect(page.getByTestId("vrt-stage")).toMatchScreenshot(`${slug}/${id}/${theme}`);
        } finally {
          app.unmount();
          host.remove();
        }
      });
    }
  }
});
