/// <reference types="vite/client" />
import { createComponent, provideZonelessChangeDetection } from "@angular/core";
import type { ApplicationRef, ComponentRef, Type } from "@angular/core";
import { createApplication, platformBrowser } from "@angular/platform-browser";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { EXAMPLES } from "../../../packages/site/src/examples/catalog";

const modules = import.meta.glob<{ default: Type<unknown> }>(
  [
    "../../../packages/agent-ui-angular/examples/*/*.ts",
    "../../../packages/agent-ui-blocks-angular/examples/*/*.ts",
  ],
  { eager: true },
);

const MATCHERS = [
  /^\.\.\/\.\.\/\.\.\/packages\/agent-ui-angular\/examples\/([^/]+)\/([^/]+)\.ts$/,
  /^\.\.\/\.\.\/\.\.\/packages\/agent-ui-blocks-angular\/examples\/([^/]+)\/([^/]+)\.ts$/,
];

const byKey = new Map<string, Type<unknown>>();
for (const [path, mod] of Object.entries(modules)) {
  const match = MATCHERS.map((matcher) => matcher.exec(path)).find(Boolean);
  if (match?.[1] && match[2]) byKey.set(`${match[1]}/${match[2]}`, mod.default);
}

const THEMES = ["light", "dark"] as const;

/**
 * An example component that declares `:host` styles replaces the display of
 * whatever element it is mounted on, so it is mounted on a child of the
 * preview instead: its host style then applies to the child and the preview
 * keeps its own grid and padding.
 */
function hasHostStyles(Example: Type<unknown>): boolean {
  const candidate: unknown = Example;
  if (candidate === null || (typeof candidate !== "object" && typeof candidate !== "function")) {
    return false;
  }
  if (!("ɵcmp" in candidate)) return false;
  const def = candidate.ɵcmp;
  if (typeof def !== "object" || def === null || !("styles" in def)) return false;
  return Array.isArray(def.styles) && def.styles.length > 0;
}

let application: ApplicationRef;

const FROZEN_NOW = 1_790_000_000_000;

/** Same frozen clock as `setup.angular.ts`, restored after every real frame. */
function freezeTimers(): void {
  vi.useFakeTimers({
    now: FROZEN_NOW,
    toFake: [
      "Date",
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      "requestAnimationFrame",
      "cancelAnimationFrame",
    ],
  });
  document.documentElement.dataset.motion = "off";
}

async function frame(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  requestAnimationFrame(() => resolve());
  await promise;
}

/**
 * Components measure their container in `afterNextRender` and a
 * `ResizeObserver`, and only a real paint delivers the observer callback:
 * faked timers never do. Mount first, tick so the observers are attached,
 * paint two real frames, then re-render the measured state under the frozen
 * clock so the screenshot matches the React example's layout.
 */
async function flushLayout(ref: ComponentRef<unknown>): Promise<void> {
  // Real frames deliver ResizeObserver callbacks; the app's own timers stay
  // frozen so examples cannot stream forward while the layout settles.
  vi.useFakeTimers({
    now: FROZEN_NOW,
    toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"],
  });
  await frame();
  await frame();
  freezeTimers();
  application.tick();
  ref.changeDetectorRef.detectChanges();
  // One more frame starts the 0.01ms `motion="off"` animations so the
  // `both` fill no longer sits at their blurred first keyframe.
  vi.useFakeTimers({
    now: FROZEN_NOW,
    toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"],
  });
  await frame();
  freezeTimers();
  application.tick();
  ref.changeDetectorRef.detectChanges();
}

beforeAll(async () => {
  application = await createApplication(
    { providers: [provideZonelessChangeDetection()] },
    { platformRef: platformBrowser() },
  );
});

afterAll(() => {
  application.destroy();
});

describe.each(Object.entries(EXAMPLES))("%s", (slug, cases) => {
  for (const { id } of cases) {
    for (const theme of THEMES) {
      it(`${id}/${theme}`, async () => {
        const Example = byKey.get(`${slug}/${id}`);
        if (!Example) throw new Error(`angular example module missing: ${slug}/${id}`);

        document.documentElement.dataset.theme = theme;
        document.documentElement.classList.toggle("dark", theme === "dark");

        const host = document.createElement("div");
        host.className = "example__preview";
        host.style.width = "760px";
        host.setAttribute("data-testid", "vrt-stage");
        document.body.append(host);

        // The Angular example is mounted on its own child when it declares
        // `:host` styles, never on the preview itself: those styles would
        // otherwise replace the preview's grid and padding.
        const mount = hasHostStyles(Example) ? document.createElement("div") : host;
        if (mount !== host) host.append(mount);

        const ref: ComponentRef<unknown> = createComponent(Example, {
          environmentInjector: application.injector,
          hostElement: mount,
        });
        try {
          application.attachView(ref.hostView);
          ref.changeDetectorRef.detectChanges();
          application.tick();
          await document.fonts.ready;
          application.tick();
          ref.changeDetectorRef.detectChanges();
          await flushLayout(ref);
          expect(host.querySelector("*"), `${slug}/${id} rendered markup`).not.toBeNull();
          await expect(page.getByTestId("vrt-stage")).toMatchScreenshot(`${slug}/${id}/${theme}`);
        } finally {
          freezeTimers();
          ref.destroy();
          if (mount !== host) mount.remove();
          host.remove();
        }
      });
    }
  }
});
