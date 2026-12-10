import type { Component } from "solid-js";
import { flush } from "solid-js";
import { render } from "@solidjs/web";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { EXAMPLES } from "../../../packages/site/src/examples/catalog";

const modules = import.meta.glob<{ default: Component }>(
  [
    "../../../packages/agent-ui-solid/examples/*/*.tsx",
    "../../../packages/agent-ui-blocks-solid/examples/*/*.tsx",
  ],
  { eager: true },
);

const MATCHERS = [
  /^\.\.\/\.\.\/\.\.\/packages\/agent-ui-solid\/examples\/([^/]+)\/([^/]+)\.tsx$/,
  /^\.\.\/\.\.\/\.\.\/packages\/agent-ui-blocks-solid\/examples\/([^/]+)\/([^/]+)\.tsx$/,
];

const byKey = new Map<string, Component>();
for (const [path, mod] of Object.entries(modules)) {
  const match = MATCHERS.map((matcher) => matcher.exec(path)).find(Boolean);
  if (match?.[1] && match[2]) byKey.set(`${match[1]}/${match[2]}`, mod.default);
}

const THEMES = ["light", "dark"] as const;

describe.each(Object.entries(EXAMPLES))("%s", (slug, cases) => {
  for (const { id } of cases) {
    for (const theme of THEMES) {
      it(`${id}/${theme}`, async () => {
        const Example = byKey.get(`${slug}/${id}`);
        if (!Example) throw new Error(`solid example module missing: ${slug}/${id}`);

        document.documentElement.dataset.theme = theme;
        document.documentElement.classList.toggle("dark", theme === "dark");

        const host = document.createElement("div");
        host.className = "example__preview";
        host.style.width = "760px";
        host.setAttribute("data-testid", "vrt-stage");
        document.body.append(host);

        const dispose = render(() => <Example />, host);
        try {
          flush();
          await document.fonts.ready;
          flush();
          expect(host.querySelector("*"), `${slug}/${id} rendered markup`).not.toBeNull();
          await expect(page.getByTestId("vrt-stage")).toMatchScreenshot(`${slug}/${id}/${theme}`);
        } finally {
          dispose();
          host.remove();
        }
      });
    }
  }
});
