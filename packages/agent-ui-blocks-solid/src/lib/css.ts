import type { JSX } from "@solidjs/web";

type Custom = Record<`--${string}`, string | number | undefined>;

/**
 * Inline style with custom properties. The JSX types only name standard CSS
 * keys, so the `--*` pairs come through here instead of an assertion per call
 * site.
 */
export function withVars(style: JSX.CSSProperties & Custom): JSX.CSSProperties {
  return style;
}
