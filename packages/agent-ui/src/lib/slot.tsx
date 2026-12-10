import { Children, isValidElement, type ReactElement, type ReactNode } from "react";

/**
 * `asChild` support: takes the single child element and hands it to a ui-sdk
 * part as its `render`, so the part's props merge into that element.
 */
export function asChildRender(children: ReactNode): ReactElement {
  const child = Children.only(children);
  if (!isValidElement(child)) throw new Error("asChild expects exactly one element");
  return child;
}
