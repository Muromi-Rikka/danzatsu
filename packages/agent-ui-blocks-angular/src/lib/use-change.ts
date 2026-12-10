import { computed, signal } from "@angular/core";
import type { Signal } from "@angular/core";

const UNSET = Symbol("unset");

/**
 * Controlled or uncontrolled state for a component whose React version keeps
 * an internal value unless the parent passes one. The default is read lazily
 * so inputs bound after construction still seed the initial value.
 */
export function useChange<T>(
  value: () => T | undefined,
  defaultValue: T | (() => T),
  onChange?: (next: T) => void,
): { value: Signal<T>; set(next: T): void } {
  const local = signal<T | typeof UNSET>(UNSET);
  let seeded = false;
  let initial: T;

  const current = computed<T>(() => {
    const given = value();
    const stored = local();
    if (given !== undefined) return given;
    if (!seeded) {
      seeded = true;
      initial = typeof defaultValue === "function" ? (defaultValue as () => T)() : defaultValue;
    }
    return (stored === UNSET ? initial : stored) as T;
  });

  return {
    value: current,
    set(next: T) {
      if (value() === undefined) local.set(next);
      onChange?.(next);
    },
  };
}
