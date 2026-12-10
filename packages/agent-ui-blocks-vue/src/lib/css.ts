import type { CSSProperties } from "vue";

type Custom = Record<`--${string}`, string | number | undefined>;

/**
 * Inline style with custom properties. Vue's `CSSProperties` types only standard
 * CSS keys, so the `--*` pairs come through here instead of an assertion per call site.
 */
export function withVars(style: CSSProperties & Custom): CSSProperties {
  return style;
}
