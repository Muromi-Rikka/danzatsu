import { shallowRef } from "vue";

export function useChange<T>(
  value: () => T | undefined,
  defaultValue: T,
  onChange?: (next: T) => void,
): [() => T, (next: T) => void] {
  const internal = shallowRef(defaultValue) as { value: T };
  const current = (): T => {
    const controlled = value();
    return controlled === undefined ? internal.value : controlled;
  };
  const set = (next: T): void => {
    if (value() === undefined) internal.value = next;
    onChange?.(next);
  };
  return [current, set];
}
