import { defineComponent, h, shallowRef } from "vue";
import {
  asksFirst,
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

const SEND = ACTIONS.find((action) => action.id === "send") ?? ACTIONS[0]!;

export default defineComponent({
  name: "Example",
  setup() {
    const level = shallowRef<AutonomyLevel>(1);
    const pinned = shallowRef<string[]>(["spend"]);
    const outcome = shallowRef<string | null>(null);

    return () => {
      const asks = asksFirst(SEND, level.value, pinned.value);

      return h("div", { style: { display: "grid", gap: "12px" } }, [
        h(AutonomyDial, {
          title: "Sales agent",
          actions: ACTIONS,
          level: level.value,
          onLevelChange: (next: AutonomyLevel) => {
            level.value = next;
          },
          pinned: pinned.value,
          onPinnedChange: (next: string[]) => {
            pinned.value = next;
          },
        }),
        h("div", { style: { display: "grid", gap: "6px" } }, [
          h("span", null, [
            "Run-time check · “Send emails”: ",
            asks ? "asks you first" : "runs straight away",
          ]),
          h(
            "button",
            {
              type: "button",
              onClick: () => {
                outcome.value = asks
                  ? "Paused – waiting for your approval."
                  : "Ran – no approval needed.";
              },
            },
            ["Run “Send emails”"],
          ),
          outcome.value ? h("span", null, [outcome.value]) : null,
        ]),
      ]);
    };
  },
});
