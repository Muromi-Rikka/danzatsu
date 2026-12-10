import { defineComponent, h, shallowRef } from "vue";
import {
  AutonomyDial,
  type AgentAction,
  type AutonomyLevel,
} from "@danzatsu/agent-ui-blocks-vue/autonomy-dial";

const ACTIONS: AgentAction[] = [
  { id: "read", label: "Read files and docs", risk: "safe" },
  { id: "draft", label: "Draft emails", risk: "safe" },
  { id: "send", label: "Send emails", risk: "risky" },
  { id: "delete", label: "Delete files", risk: "destructive" },
  { id: "spend", label: "Spend money", risk: "destructive" },
];

const LEVEL_WORD: Record<AutonomyLevel, string> = {
  0: "Always ask",
  1: "If risky",
  2: "Full auto",
};

export default defineComponent({
  name: "Example",
  setup() {
    const save = shallowRef<{ level: AutonomyLevel; pinned: string[] }>({
      level: 0,
      pinned: ["spend"],
    });

    return () =>
      h("div", { style: { display: "grid", gap: "12px" } }, [
        h(AutonomyDial, {
          title: "Sales agent",
          actions: ACTIONS,
          defaultLevel: 0,
          defaultPinned: ["spend"],
          onLevelChange: (level: AutonomyLevel) => {
            save.value = { ...save.value, level };
          },
          onPinnedChange: (pinned: string[]) => {
            save.value = { ...save.value, pinned };
          },
        }),
        h("span", null, [
          "Saved: ",
          LEVEL_WORD[save.value.level],
          " · locked ",
          save.value.pinned.length > 0 ? save.value.pinned.join(", ") : "nothing yet",
        ]),
      ]);
  },
});
