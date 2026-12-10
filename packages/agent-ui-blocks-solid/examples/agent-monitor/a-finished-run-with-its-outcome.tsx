import { Show, createSignal } from "solid-js";
import { AgentMonitor, type AgentRunStep } from "@danzatsu/agent-ui-blocks-solid/agent-monitor";

const STEPS: AgentRunStep[] = [
  {
    id: "issues",
    label: "Collected 14 issues",
    tool: "Linear",
    state: "done",
    took: 1700,
    output: "cycle:v3.2 status:done",
  },
  {
    id: "diff",
    label: "Compared 38 commits",
    tool: "GitHub",
    state: "done",
    took: 2300,
    output: "git log v3.1..main --oneline",
  },
  {
    id: "notes",
    label: "Drafted the release notes",
    tool: "Notion",
    state: "done",
    took: 2800,
    output: "Releases / v3.2",
  },
  {
    id: "build",
    label: "Built the preview in 41s",
    tool: "Terminal",
    kind: "run",
    state: "done",
    took: 2600,
    output: "npm run build && npm run smoke",
  },
  {
    id: "tag",
    label: "Published v3.2.0",
    tool: "GitHub",
    kind: "run",
    state: "done",
    took: 1600,
    output: "gh release create v3.2.0 --latest",
  },
  {
    id: "post",
    label: "Announced in #releases",
    tool: "Slack",
    kind: "web",
    state: "done",
    took: 1300,
    output: "#releases",
  },
];

export default function Example() {
  const [logOpen, setLogOpen] = createSignal(false);

  return (
    <div style={{ display: "grid", gap: "10px", width: "100%", "max-width": "440px" }}>
      <AgentMonitor
        state="finished"
        agent={{ name: "Release agent", role: "web-app v3.2" }}
        steps={STEPS}
        outcome={{
          added: 1180,
          removed: 402,
          files: 23,
          note: "v3.2.0 is live · 14 changes",
        }}
        cost={0.079}
        onOpenLog={() => setLogOpen((open) => !open)}
      />
      <Show when={logOpen()}>
        <pre
          style={{
            margin: "0px",
            "font-size": "12px",
            "line-height": 1.5,
            "white-space": "pre-wrap",
            "font-family": "ui-monospace, monospace",
          }}
        >
          {STEPS.map((step) => `${step.tool}: ${step.output}`).join("\n")}
        </pre>
      </Show>
    </div>
  );
}
