import { createEffect, createSignal, type Accessor } from "solid-js";

/**
 * A clock that ticks while active. A fixed `now` prop wins and stops the timer, which is
 * what tests and the gallery fixtures use. `intervalMs` exists for readouts that show
 * tenths of a second.
 */
export function useNow(
  active: Accessor<boolean>,
  fixed: Accessor<number | undefined>,
  intervalMs = 1000,
): Accessor<number> {
  const [tick, setTick] = createSignal(Date.now());
  createEffect(
    () => [active(), fixed(), intervalMs] as const,
    ([live, at, every]) => {
      if (!live || at !== undefined) return;
      const id = setInterval(() => setTick(Date.now()), every);
      return () => clearInterval(id);
    },
  );
  return () => fixed() ?? tick();
}
