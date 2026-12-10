import { defineComponent, h, shallowRef } from "vue";
import {
  AgentMetroMap,
  type MetroSelection,
  type MetroStation,
} from "@danzatsu/agent-ui-blocks-vue/agent-metro-map";

const STATIONS: MetroStation[] = [
  { id: "brief", label: "Brief", col: 0, row: 1 },
  {
    id: "split",
    label: "Split work",
    col: 1,
    row: 1,
    detail: "Planner hands the fix to Coder and the notes to Writer.",
  },
  { id: "track", label: "Track", col: 2, row: 1 },
  {
    id: "review",
    label: "Review",
    col: 3,
    row: 1,
    detail: "Code and notes come together – one pull request, one changelog entry.",
  },
  { id: "branch", label: "Branch", col: 1, row: 2 },
  { id: "code", label: "Write fix", col: 2, row: 2 },
  { id: "notes", label: "Draft notes", col: 2, row: 3 },
  { id: "shots", label: "Screenshots", col: 3, row: 3 },
];

const LINES = [
  {
    id: "planner",
    name: "Planner",
    model: "Claude Opus 5.5",
    stations: ["brief", "split", "track", "review"],
    at: "track",
    status: "running",
  },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-5.5 Codex",
    stations: ["split", "branch", "code", "review"],
    at: "code",
    status: "running",
  },
  {
    id: "writer",
    name: "Writer",
    model: "Gemini 3 Pro",
    stations: ["split", "notes", "shots", "review"],
    at: "notes",
    status: "running",
  },
] as const;

export default defineComponent({
  name: "Example",
  setup() {
    const selection = shallowRef<MetroSelection>(null);

    return () => {
      const label = selection.value
        ? "line" in selection.value
          ? `Line ${selection.value.line.name} – ${selection.value.line.model ?? ""}`
          : `${selection.value.station.label}: ${selection.value.station.detail ?? "no detail"}`
        : "Split work and Review sit on all three lines – click them to see the interchange.";

      return h("div", { style: { display: "grid", gap: "10px" } }, [
        h(AgentMetroMap, {
          title: "One interchange, three lines",
          lines: LINES as never,
          stations: STATIONS,
          onSelect: (next: MetroSelection) => {
            selection.value = next;
          },
        }),
        h("p", { style: { margin: "0" } }, [label]),
      ]);
    };
  },
});
