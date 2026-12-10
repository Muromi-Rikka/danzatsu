import { defineComponent, h, shallowRef } from "vue";
import {
  InlineDiff,
  type DiffSegment,
  type InlineDiffHandle,
} from "@danzatsu/agent-ui-blocks-vue/inline-diff";

const CHANGES: DiffSegment[] = [
  { type: "equal", text: "Our plan is " },
  { type: "change", remove: "very ", insert: "" },
  { type: "equal", text: "flexible and " },
  { type: "change", remove: "cheap", insert: "affordable" },
  { type: "equal", text: "." },
];

export default defineComponent({
  name: "Example",
  setup() {
    const diff = shallowRef<InlineDiffHandle | null>(null);
    const text = shallowRef("Two edits are waiting for your call.");

    return () =>
      h("div", { style: { display: "grid", gap: "12px" } }, [
        h(InlineDiff, {
          ref: diff,
          changes: CHANGES,
          label: "Suggested by AI · Make it shorter",
          onChange: (next: string) => {
            text.value = next;
          },
          onDone: (next: string) => {
            text.value = next;
          },
        }),
        h("div", { style: { display: "grid", gap: "6px" } }, [
          h("span", null, [text.value]),
          h(
            "button",
            {
              type: "button",
              onClick: () => {
                text.value = "Two edits are waiting for your call.";
                diff.value?.reset();
              },
            },
            ["Start over"],
          ),
        ]),
      ]);
  },
});
