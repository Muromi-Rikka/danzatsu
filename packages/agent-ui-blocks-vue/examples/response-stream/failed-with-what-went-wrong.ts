import { defineComponent, h, shallowRef, watch } from "vue";
import { ResponseStream, type ResponseStatus } from "@danzatsu/agent-ui-blocks-vue/response-stream";

const FIRST =
  "Roll the new billing page out in three steps. First, ship it behind a flag to the internal team for a week and watch the error rate and the time to first payment.";
const REST =
  " Then open it to 10 % of new sign-ups, keeping the old page as the fallback, and compare conversion day by day. I'll draft the rollout checklist next.";
const FULL = FIRST + REST;
const WORDS = FULL.match(/\S+\s*/g) ?? [];
const START = (FIRST.match(/\S+\s*/g) ?? []).length;
const ERROR = "Rate limit – the model is busy. Retrying picks up from here.";

export default defineComponent({
  name: "Example",
  setup() {
    const words = shallowRef(START);
    const status = shallowRef<ResponseStatus>("failed");

    watch(
      [status, words],
      ([live, count], _previous, onCleanup) => {
        if (live !== "streaming") return;
        const timer = window.setTimeout(() => {
          const next = Math.min(WORDS.length, count + 2);
          words.value = next;
          if (next >= WORDS.length) status.value = "done";
        }, 70);
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true, flush: "post" },
    );

    return () =>
      h("div", { style: { width: "100%", maxWidth: "560px" } }, [
        h(ResponseStream, {
          text: WORDS.slice(0, words.value).join(""),
          status: status.value,
          error: status.value === "failed" ? ERROR : undefined,
          agent: { id: "atlas", name: "Atlas" },
          meta: { tokens: 182, ms: 6400 },
          onRetry: () => {
            status.value = "streaming";
          },
        }),
      ]);
  },
});
