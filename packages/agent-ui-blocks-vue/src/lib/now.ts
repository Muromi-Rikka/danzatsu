import { onScopeDispose, ref, watch } from "vue";

/**
 * A clock that ticks while active. A fixed `now` prop wins and stops the timer, which is
 * what tests and the gallery fixtures use. `intervalMs` exists for readouts that show
 * tenths of a second.
 */
export function useNow(
  active: () => boolean,
  fixed: () => number | undefined,
  intervalMs = 1000,
): () => number {
  const tick = ref(Date.now());
  let id: ReturnType<typeof setInterval> | undefined;
  watch(
    [active, fixed, () => intervalMs],
    ([live, at]) => {
      if (id !== undefined) clearInterval(id);
      id = undefined;
      if (!live || at !== undefined) return;
      id = setInterval(() => {
        tick.value = Date.now();
      }, intervalMs);
    },
    { immediate: true, flush: "post" },
  );
  onScopeDispose(() => {
    if (id !== undefined) clearInterval(id);
  });
  return () => fixed() ?? tick.value;
}
