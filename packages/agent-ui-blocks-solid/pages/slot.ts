import type { JSX } from "@solidjs/web";

/**
 * A value Solid can insert: `insert()` calls a function child, so a factory is
 * rendered fresh at every insertion site. Module-level demo data holds these
 * instead of JSX nodes — a node cannot live in two parents at once.
 */
export function slot(render: () => JSX.Element): JSX.Element {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Solid's runtime calls function slots; its Element type omits them.
  return render as unknown as JSX.Element;
}
