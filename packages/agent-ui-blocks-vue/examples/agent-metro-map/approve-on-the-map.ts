import { defineComponent, h, shallowRef } from "vue";
import {
  AgentMetroMap,
  type MetroLine,
  type MetroStation,
} from "@danzatsu/agent-ui-blocks-vue/agent-metro-map";

const STATIONS: MetroStation[] = [
  { id: "review", label: "Review", col: 0, row: 0 },
  { id: "staging", label: "Staging", col: 1, row: 0 },
  {
    id: "signoff",
    label: "Sign-off",
    col: 2,
    row: 0,
    detail: "QA's results and your OK before it goes to production.",
  },
  { id: "prod", label: "Production", col: 3, row: 0, labelSide: "above" },
];

const BASE_LINE: MetroLine = {
  id: "planner",
  name: "Planner",
  model: "Claude Opus 5.5",
  stations: ["review", "staging", "signoff", "prod"],
};

type Decision = "waiting" | "approved" | "rejected";

export default defineComponent({
  name: "Example",
  setup() {
    const decision = shallowRef<Decision>("waiting");

    return () => {
      const line: MetroLine =
        decision.value === "approved"
          ? { ...BASE_LINE, at: "prod", status: "done" }
          : decision.value === "rejected"
            ? { ...BASE_LINE, at: "staging", status: "idle" }
            : { ...BASE_LINE, at: "signoff", status: "running" };
      const stations: MetroStation[] = STATIONS.map((station) =>
        station.id === "signoff"
          ? Object.assign({}, station, {
              status: decision.value === "waiting" ? "waiting" : undefined,
            })
          : station,
      );

      return h("div", { style: { display: "grid", gap: "10px" } }, [
        h(AgentMetroMap, {
          title: "Ship v2.4",
          lines: [line],
          stations,
          onApprove: () => {
            decision.value = "approved";
          },
          onReject: () => {
            decision.value = "rejected";
          },
        }),
        decision.value !== "waiting"
          ? h(
              "button",
              {
                type: "button",
                onClick: () => {
                  decision.value = "waiting";
                },
              },
              "Run it again",
            )
          : null,
      ]);
    };
  },
});
