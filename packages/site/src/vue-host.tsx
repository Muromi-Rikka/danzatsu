import type { App, Component } from "vue";
import { useEffect, useRef, useState } from "react";

export type VueModule = { default: Component };
export type VueLoader = () => Promise<VueModule>;

/**
 * Settles the mount on real frames instead of a timer: the visual harness freezes the
 * clock, so a `setTimeout` here would wait for the harness to walk time forward, and
 * once its boot budget is spent the ready flag never lands.
 */
const frames = (count: number) =>
  new Promise<void>((resolve) => {
    const tick = (left: number) =>
      left <= 0 ? resolve() : requestAnimationFrame(() => tick(left - 1));
    tick(count);
  });

/**
 * Mounts one Vue module into a React-owned host element.
 *
 * Vue is mounted with `createApp()`; the host stays a plain React div, so the
 * gallery can switch the framework without remounting the rest of the page.
 */
export function useVueMount(loader: VueLoader | undefined) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">(
    loader ? "loading" : "missing",
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!loader || !host) return;
    let live = true;
    let app: App | undefined;
    void (async () => {
      try {
        if (document.fonts) {
          await document.fonts.load("16px Inter").catch(() => undefined);
          await document.fonts.ready;
        }
        const [vue, module] = await Promise.all([import("vue"), loader()]);
        if (!live || !hostRef.current) return;
        if (typeof module.default !== "object" && typeof module.default !== "function") {
          setState("missing");
          return;
        }
        hostRef.current.replaceChildren();
        app = vue.createApp(module.default);
        app.mount(hostRef.current);
        await vue.nextTick();
        await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
        if (!live) return;
        await frames(2);
        if (!live) return;
        await vue.nextTick();
        setState("ready");
      } catch (error) {
        console.error("vue mount failed", error);
        if (live) setState("missing");
      }
    })();
    return () => {
      live = false;
      app?.unmount();
    };
  }, [loader]);

  return { hostRef, state };
}
