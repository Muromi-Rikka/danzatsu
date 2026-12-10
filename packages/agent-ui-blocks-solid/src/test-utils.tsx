import type { Accessor } from "solid-js";
import type { JSX } from "@solidjs/web";
import { createSignal, flush } from "solid-js";
import { render } from "@solidjs/testing-library";

/**
 * Props a component can be re-rendered with: the signal holds the whole props
 * object, and a spread re-applies every changed prop, which is the Solid way to
 * express the `rerender` the React tests used.
 *
 * The props live in a box so an object-shaped `P` is never mistaken for the
 * setter's updater form.
 */
export function renderWithProps<P extends object>(
  ui: (props: Accessor<P>) => JSX.Element,
  initial: P,
) {
  const [props, setProps] = createSignal<{ value: P }>({ value: initial });
  const result = render(() => ui(() => props().value));
  return Object.assign(result, {
    rerender: (next: P) => {
      setProps(() => ({ value: next }));
      flush();
    },
  });
}
