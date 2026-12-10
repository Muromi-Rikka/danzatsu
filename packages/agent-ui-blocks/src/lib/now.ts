import { useEffect, useState } from "react";

/**
 * A clock that ticks while active. A fixed `now` prop wins and stops the timer, which is
 * what tests and the gallery fixtures use. `intervalMs` exists for readouts that show
 * tenths of a second.
 */
export function useNow(active: boolean, fixed?: number, intervalMs = 1000): number {
  const [tick, setTick] = useState(() => Date.now());

  useEffect(() => {
    if (!active || fixed !== undefined) return undefined;
    const id = setInterval(() => setTick(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [active, fixed, intervalMs]);

  return fixed ?? tick;
}
