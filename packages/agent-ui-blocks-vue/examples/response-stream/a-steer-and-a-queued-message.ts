import { defineComponent, h, shallowRef, watch } from "vue";
import {
  ResponseStream,
  type ResponseStatus,
  type ResponseSteer,
} from "@danzatsu/agent-ui-blocks-vue/response-stream";

const FULL =
  "Roll the new billing page out in three steps. First, ship it behind a flag to the internal team for a week and watch the error rate and the time to first payment. Then open it to 10 % of new sign-ups, keeping the old page as the fallback, and compare conversion day by day. In short: flag it for the team, then 10 % of new sign-ups, then everyone once conversion holds for a full week.";

const WORDS = FULL.match(/\S+\s*/g) ?? [];

const STEER: ResponseSteer[] = [
  { id: "a", text: "Keep it shorter", kind: "steer" },
  { id: "b", text: "Then draft the email", kind: "queued" },
];

const BENDS = [{ at: 214, text: "Keep it shorter" }];

export default defineComponent({
  name: "Example",
  setup() {
    const words = shallowRef(0);
    const status = shallowRef<ResponseStatus>("streaming");
    const steer = shallowRef<ResponseSteer[]>(STEER);

    watch(
      [status, words],
      ([live, count], _previous, onCleanup) => {
        if (live !== "streaming") return;
        const timer = window.setTimeout(() => {
          const next = Math.min(WORDS.length, count + 3);
          words.value = next;
          if (next >= WORDS.length) status.value = "done";
        }, 80);
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true, flush: "post" },
    );

    return () =>
      h("div", { style: { width: "100%", maxWidth: "560px" } }, [
        h(ResponseStream, {
          text: WORDS.slice(0, words.value).join(""),
          status: status.value,
          steer: steer.value,
          bends: BENDS,
          agent: { id: "atlas", name: "Atlas" },
          onRemoveSteer: (id: string) => {
            steer.value = steer.value.filter((chip) => chip.id !== id);
          },
          onStop: () => {
            status.value = "stopped";
          },
          onContinue: () => {
            status.value = "streaming";
          },
        }),
      ]);
  },
});
