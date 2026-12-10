import { useState } from "react";
import {
  AgentMetroMap,
  type MetroLine,
  type MetroSelection,
  type MetroStation,
} from "@danzatsu/agent-ui-blocks/agent-metro-map";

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

const LINES: MetroLine[] = [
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
];

export default function Example() {
  const [selection, setSelection] = useState<MetroSelection>(null);

  const label = selection
    ? "line" in selection
      ? `Line ${selection.line.name} – ${selection.line.model ?? ""}`
      : `${selection.station.label}: ${selection.station.detail ?? "no detail"}`
    : "Split work and Review sit on all three lines – click them to see the interchange.";

  return (
    <div style={{ display: "grid", gap: 10 }}>
      <AgentMetroMap
        title="One interchange, three lines"
        lines={LINES}
        stations={STATIONS}
        onSelect={setSelection}
      />
      <p style={{ margin: 0 }}>{label}</p>
    </div>
  );
}
