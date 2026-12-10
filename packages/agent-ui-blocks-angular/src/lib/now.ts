import { computed, effect, signal } from "@angular/core";
import type { Signal } from "@angular/core";

/**
 * A clock that ticks while active. A fixed `now` value wins and stops the
 * timer, which is what tests and gallery fixtures use. `intervalMs` exists for
 * readouts that show tenths of a second.
 */
export function useNow(
  active: () => boolean,
  fixed: () => number | undefined,
  intervalMs = 1000,
): Signal<number> {
  const tick = signal(Date.now());
  effect((onCleanup) => {
    if (!active() || fixed() !== undefined) return;
    const id = setInterval(() => tick.set(Date.now()), intervalMs);
    onCleanup(() => clearInterval(id));
  });
  return computed(() => fixed() ?? tick());
}
