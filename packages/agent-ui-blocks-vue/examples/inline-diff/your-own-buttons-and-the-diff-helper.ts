import { defineComponent, h, shallowRef } from "vue";
import {
  InlineDiff,
  diffWords,
  type InlineDiffHandle,
} from "@danzatsu/agent-ui-blocks-vue/inline-diff";

const ORIGINAL =
  "Hi everyone, we are very excited to announce that the new dashboard is now available for all users. It loads a lot faster than before.";
const SUGGESTED =
  "Hi everyone, the new dashboard is now live for all users. It loads twice as fast.";

const EDITS = diffWords(ORIGINAL, SUGGESTED).filter((segment) => segment.type === "change").length;

export default defineComponent({
  name: "Example",
  setup() {
    const diff = shallowRef<InlineDiffHandle | null>(null);
    const text = shallowRef(`${EDITS} edits suggested – accept them or undo.`);

    return () =>
      h("div", { style: { display: "grid", gap: "12px" } }, [
        h(InlineDiff, {
          ref: diff,
          original: ORIGINAL,
          suggested: SUGGESTED,
          label: "Suggested by AI · Make it shorter",
          onChange: (next: string) => {
            text.value = next;
          },
        }),
        h(
          "div",
          { style: { display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" } },
          [
            h("button", { type: "button", onClick: () => diff.value?.acceptAll() }, [
              `Apply all ${EDITS} edits`,
            ]),
            h("button", { type: "button", onClick: () => diff.value?.undo() }, ["Undo"]),
          ],
        ),
        h("span", null, [text.value]),
      ]);
  },
});
