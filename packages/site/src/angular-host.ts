import "@angular/compiler";
import { useEffect, useRef, useState } from "react";
import { createComponent, provideZonelessChangeDetection } from "@angular/core";
import type { ApplicationRef, ComponentRef, Type } from "@angular/core";
import { createApplication, platformBrowser } from "@angular/platform-browser";

export type AngularModule = { default: Type<unknown> };
export type AngularLoader = () => Promise<AngularModule>;

/**
 * Settles the mount on real frames instead of a timer. The visual harness freezes the
 * clock, so a `setTimeout` here would only fire when the harness walks time forward —
 * and by then its boot budget is spent, which is the "ready never attaches" flake.
 */
const frames = (count: number) =>
  new Promise<void>((resolve) => {
    const tick = (left: number) =>
      left <= 0 ? resolve() : requestAnimationFrame(() => tick(left - 1));
    tick(count);
  });

let application: Promise<ApplicationRef> | undefined;
const app = () =>
  (application ??= createApplication(
    { providers: [provideZonelessChangeDetection()] },
    { platformRef: platformBrowser() },
  ));

/**
 * Mounts one Angular standalone component into a React-owned host element.
 *
 * The application is shared by every preview, so switching frameworks never
 * tears down Angular's global injector; only the preview's component ref is
 * destroyed when its loader changes or the view unmounts.
 */
export function useAngularMount(loader: AngularLoader | undefined) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">(
    loader ? "loading" : "missing",
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!loader || !host) return;
    let live = true;
    let ref: ComponentRef<unknown> | undefined;
    void (async () => {
      try {
        if (document.fonts) {
          await document.fonts.load("16px Inter").catch(() => undefined);
          await document.fonts.ready;
        }
        const [angular, module] = await Promise.all([app(), loader()]);
        if (!live || !hostRef.current) return;
        if (typeof module.default !== "function") {
          setState("missing");
          return;
        }
        hostRef.current.replaceChildren();
        ref = createComponent(module.default, {
          environmentInjector: angular.injector,
          hostElement: hostRef.current,
        });
        angular.attachView(ref.hostView);
        ref.changeDetectorRef.detectChanges();
        await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
        if (!live) return;
        ref.changeDetectorRef.detectChanges();
        await frames(2);
        if (!live) return;
        angular.tick();
        ref.changeDetectorRef.detectChanges();
        setState("ready");
      } catch (error) {
        console.error("angular mount failed", error);
        if (live) setState("missing");
      }
    })();
    return () => {
      live = false;
      ref?.destroy();
    };
  }, [loader]);

  return { hostRef, state };
}
