import { createSignal, type Accessor } from "solid-js";

/**
 * A value that is controlled when `value` is defined and uncontrolled otherwise,
 * like the React hook of the same name. Call sites pass getters.
 *
 * The value lives in a box so a function-valued `T` is never mistaken for the
 * setter's updater form.
 */
export function useChange<T>(
  value: Accessor<T | undefined>,
  defaultValue: T,
  onChange?: (next: T) => void,
): [Accessor<T>, (next: T) => void] {
  const [internal, setInternal] = createSignal<{ value: T }>({ value: defaultValue });
  const current: Accessor<T> = () => {
    const controlled = value();
    return controlled === undefined ? internal().value : controlled;
  };
  const set = (next: T): void => {
    if (value() === undefined) setInternal(() => ({ value: next }));
    onChange?.(next);
  };
  return [current, set];
}
