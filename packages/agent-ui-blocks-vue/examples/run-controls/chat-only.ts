import { defineComponent, computed, h, shallowRef, watch } from "vue";
import {
  RunControls,
  type RunMode,
  type RunStatus,
} from "@danzatsu/agent-ui-blocks-vue/run-controls";

const PROMPT = "Summarize the open bug reports in one paragraph.";
const ANSWER =
  "There are four open bug reports. Two are checkout crashes on empty carts, one is a slow invoice export, and one is a broken avatar upload. All four have owners, and the checkout pair shares the same root cause.";

export default defineComponent({
  name: "Example",
  setup() {
    const mode = shallowRef<RunMode>("chat");
    const prompt = shallowRef<string>(PROMPT);
    const target = shallowRef(ANSWER);
    const words = shallowRef(0);
    const status = shallowRef<RunStatus>("running");

    const tokens = computed(() => target.value.match(/\S+\s*/g) ?? []);

    watch(
      [status, words, () => tokens.value.length],
      ([live, count], _previous, onCleanup) => {
        if (live !== "running") return;
        if (count >= tokens.value.length) {
          const timer = window.setTimeout(() => {
            status.value = "done";
          }, 0);
          onCleanup(() => window.clearTimeout(timer));
          return;
        }
        const timer = window.setTimeout(() => {
          words.value += 2;
        }, 60);
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true, flush: "post" },
    );

    return () =>
      h("div", { style: { width: "100%", maxWidth: "560px" } }, [
        h(RunControls, {
          mode: mode.value,
          onModeChange: (next: RunMode) => {
            mode.value = next;
          },
          prompt: prompt.value,
          answer: tokens.value.slice(0, words.value).join(""),
          status: status.value,
          onSend: (text: string) => {
            prompt.value = text;
            target.value = `Here is the short answer to “${text}”: three tasks are running, one needs your approval, and nothing failed since you last checked.`;
            words.value = 0;
            status.value = "running";
          },
          onStop: () => {
            status.value = "stopped";
          },
          onResume: () => {
            status.value = "running";
          },
        }),
      ]);
  },
});
