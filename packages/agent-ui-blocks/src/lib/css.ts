import type { CSSProperties } from "react";

type Custom = Record<`--${string}`, string | number | undefined>;

/**
 * Inline style with custom properties. React types only standard CSS keys, so
 * the `--*` pairs come through here instead of an unsafe assertion per call site.
 */
export function withVars(style: CSSProperties & Custom): CSSProperties {
  return style;
}
