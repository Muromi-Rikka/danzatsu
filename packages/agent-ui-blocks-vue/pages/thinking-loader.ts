import { defineComponent, h, shallowRef, watch } from "vue";
import { ThinkingLoader } from "@danzatsu/agent-ui-blocks-vue/thinking-loader";
import "../../../packages/site/src/pages/thinking-loader.css";

const PHASES = [
  "Thinking",
  "Searching the web",
  "Reading 12 sources",
  "Comparing pricing",
  "Writing response",
];
const INTERVAL = 2000;
const SETTLE = 2600;

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const round = shallowRef(0);
    const done = shallowRef(false);

    watch(
      round,
      (value, _previous, onCleanup) => {
        done.value = false;
        if (bare) return;
        const settle = window.setTimeout(() => {
          done.value = true;
        }, PHASES.length * INTERVAL);
        const reset = window.setTimeout(
          () => {
            done.value = false;
            round.value = value + 1;
          },
          PHASES.length * INTERVAL + SETTLE,
        );
        onCleanup(() => {
          window.clearTimeout(settle);
          window.clearTimeout(reset);
        });
      },
      { immediate: true },
    );

    return () =>
      h("div", { class: bare ? undefined : "tl-demo tl-demo--clean" }, [
        h("div", { class: bare ? undefined : "tl-demo__chat" }, [
          h(
            "p",
            { class: bare ? undefined : "tl-demo__you" },
            "Which CRM fits a 10-person sales team best?",
          ),
          bare
            ? h(ThinkingLoader, { phases: PHASES, interval: INTERVAL, phase: 0 })
            : h(ThinkingLoader, {
                phases: PHASES,
                interval: INTERVAL,
                done: done.value,
              }),
        ]),
      ]);
  },
});
