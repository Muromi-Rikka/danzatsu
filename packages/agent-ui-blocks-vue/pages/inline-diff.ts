import { defineComponent, h, shallowRef, watch } from "vue";
import { InlineDiff, type InlineDiffHandle } from "@danzatsu/agent-ui-blocks-vue/inline-diff";

const ORIGINAL =
  "Hi everyone, we are very excited to announce that the new dashboard is now available for all users. It loads a lot faster than before, and you can now export any report to CSV with just a single click. Let us know what you think!";
const SUGGESTED =
  "Hi everyone, the new dashboard is now live for all users. It loads twice as fast, and you can now export any report to CSV in one click. Let us know what you think!";

const DECISIONS: Array<"accept" | "reject"> = ["accept", "reject", "accept", "accept"];
const LEAD_IN = 900;
const STEP = 1200;
const SETTLE = 450;
const HOLD = 2800;
const LOOP = 900;

export default defineComponent({
  name: "DzPage",
  setup() {
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    const diff = shallowRef<InlineDiffHandle | null>(null);
    const round = shallowRef(0);
    const stopped = shallowRef(false);

    watch(
      [stopped, round],
      ([halted]) => {
        if (bare || halted) return;
        const timers: number[] = [];
        let at = LEAD_IN;
        DECISIONS.forEach((decision, index) => {
          timers.push(window.setTimeout(() => diff.value?.highlight(index), at));
          at += STEP;
          timers.push(
            window.setTimeout(() => {
              if (decision === "accept") diff.value?.accept(index);
              else diff.value?.reject(index);
            }, at),
          );
          at += SETTLE;
        });
        at += HOLD;
        timers.push(window.setTimeout(() => diff.value?.reset(), at));
        at += LOOP;
        timers.push(
          window.setTimeout(() => {
            round.value += 1;
          }, at),
        );
        return () => {
          for (const timer of timers) window.clearTimeout(timer);
        };
      },
      { immediate: true },
    );

    const stop = (event: Event) => {
      if (!event.isTrusted) return;
      stopped.value = true;
      diff.value?.highlight(null);
    };

    return () =>
      h("div", { onPointerdownCapture: stop, onKeydownCapture: stop }, [
        h(InlineDiff, {
          key: round.value,
          ref: diff,
          label: "Suggested by AI · Make it shorter",
          original: ORIGINAL,
          suggested: SUGGESTED,
        }),
      ]);
  },
});
