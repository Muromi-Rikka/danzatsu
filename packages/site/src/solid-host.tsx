import type { JSX } from "@solidjs/web";
import { useEffect, useRef, useState } from "react";

export type SolidModule = { default: () => JSX.Element };
export type SolidLoader = () => Promise<SolidModule>;

/**
 * Mounts one Solid module into a React-owned host element.
 *
 * Solid is compiled by `@solidjs/vite-plugin` and mounted with `@solidjs/web`'s
 * `render()`; the host stays a plain React div, so the gallery can switch the
 * framework without remounting the rest of the page.
 */
export function useSolidMount(loader: SolidLoader | undefined) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">(
    loader ? "loading" : "missing",
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!loader || !host) return;
    let live = true;
    let dispose: (() => void) | undefined;
    void (async () => {
      try {
        const [web, solid, module] = await Promise.all([
          import("@solidjs/web"),
          import("solid-js"),
          loader(),
        ]);
        if (!live || !hostRef.current) return;
        dispose = web.render(() => module.default(), hostRef.current);
        solid.flush();
        setState("ready");
      } catch {
        if (live) setState("missing");
      }
    })();
    return () => {
      live = false;
      dispose?.();
    };
  }, [loader]);

  return { hostRef, state };
}
