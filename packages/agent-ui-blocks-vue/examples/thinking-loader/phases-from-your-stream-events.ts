import { defineComponent, h, shallowRef, watch } from "vue";
import { ThinkingLoader } from "@danzatsu/agent-ui-blocks-vue/thinking-loader";

const PHASES = ["Thinking", "Searching the web", "Reading 12 sources", "Writing response"];

export default defineComponent({
  name: "Example",
  setup() {
    const phase = shallowRef(0);
    const done = shallowRef(false);

    watch(
      [phase, done],
      ([current, finished], _previous, onCleanup) => {
        if (finished) {
          const reset = window.setTimeout(() => {
            phase.value = 0;
            done.value = false;
          }, 3200);
          onCleanup(() => window.clearTimeout(reset));
          return;
        }
        const next = window.setTimeout(() => {
          if (current < PHASES.length - 1) phase.value = current + 1;
          else done.value = true;
        }, 1400);
        onCleanup(() => window.clearTimeout(next));
      },
      { immediate: true },
    );

    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "100%", maxWidth: "420px" } }, [
        h(ThinkingLoader, {
          phases: PHASES,
          phase: phase.value,
          done: done.value,
          doneLabel: "Thought for 6s",
        }),
        h(
          "p",
          null,
          done.value
            ? "Stream finished — the pill settles on the total."
            : `Stream event: phase ${phase.value}.`,
        ),
      ]);
  },
});
