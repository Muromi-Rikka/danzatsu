import { act, createElement, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { EXAMPLES } from "../../../packages/site/src/examples/catalog";

const modules = import.meta.glob<{ default: ComponentType }>(
  "../../../packages/site/src/examples/*/*.tsx",
  {
    eager: true,
  },
);

const byKey = new Map<string, ComponentType>();
for (const [path, mod] of Object.entries(modules)) {
  const match = /^\.\.\/\.\.\/\.\.\/packages\/site\/src\/examples\/([^/]+)\/([^/]+)\.tsx$/.exec(
    path,
  );
  if (match?.[1] && match[2]) byKey.set(`${match[1]}/${match[2]}`, mod.default);
}

const THEMES = ["light", "dark"] as const;

describe.each(Object.entries(EXAMPLES))("%s", (slug, cases) => {
  for (const { id } of cases) {
    for (const theme of THEMES) {
      it(`${id}/${theme}`, async () => {
        const Component = byKey.get(`${slug}/${id}`);
        if (!Component) throw new Error(`example module missing: ${slug}/${id}`);

        document.documentElement.dataset.theme = theme;
        document.documentElement.classList.toggle("dark", theme === "dark");

        const host = document.createElement("div");
        host.className = "example__preview";
        host.style.width = "760px";
        host.setAttribute("data-testid", "vrt-stage");
        document.body.append(host);

        const reactRoot = createRoot(host);
        try {
          await act(async () => {
            reactRoot.render(createElement(Component));
          });
          await document.fonts.ready;
          expect(host.querySelector("*"), `${slug}/${id} rendered markup`).not.toBeNull();
          await expect(page.getByTestId("vrt-stage")).toMatchScreenshot(`${slug}/${id}/${theme}`);
        } finally {
          await act(async () => {
            reactRoot.unmount();
          });
          host.remove();
        }
      });
    }
  }
});
