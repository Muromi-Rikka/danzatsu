import { createSignal, Show } from "solid-js";
import {
  AgentMetroMap,
  type MetroLine,
  type MetroStation,
} from "@danzatsu/agent-ui-blocks-solid/agent-metro-map";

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

export default function Example() {
  const [decision, setDecision] = createSignal<Decision>("waiting");

  const line = (): MetroLine =>
    decision() === "approved"
      ? { ...BASE_LINE, at: "prod", status: "done" }
      : decision() === "rejected"
        ? { ...BASE_LINE, at: "staging", status: "idle" }
        : { ...BASE_LINE, at: "signoff", status: "running" };
  const stations = (): MetroStation[] =>
    STATIONS.map((station) =>
      station.id === "signoff"
        ? Object.assign({}, station, { status: decision() === "waiting" ? "waiting" : undefined })
        : station,
    );

  return (
    <div style={{ display: "grid", gap: "10px" }}>
      <AgentMetroMap
        title="Ship v2.4"
        lines={[line()]}
        stations={stations()}
        onApprove={() => setDecision("approved")}
        onReject={() => setDecision("rejected")}
      />
      <Show when={decision() !== "waiting"}>
        <button type="button" onClick={() => setDecision("waiting")}>
          Run it again
        </button>
      </Show>
    </div>
  );
}
