import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
import { AgentMonitor } from "@danzatsu/agent-ui-blocks-angular/agent-monitor";
import type { AgentRunStep } from "@danzatsu/agent-ui-blocks-angular/agent-monitor";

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

const AGENT = { name: "Release agent", role: "web-app v3.2" };
const OUTCOME = {
  added: 1180,
  removed: 402,
  files: 23,
  note: "v3.2.0 is live · 14 changes",
};

@Component({
  selector: "dz-example",
  imports: [AgentMonitor],
  template: `
    <div style="display: grid; gap: 10px; width: 100%; max-width: 440px">
      <dz-agent-monitor
        state="finished"
        [agent]="agent"
        [steps]="steps"
        [outcome]="outcome"
        [cost]="0.079"
        (onOpenLog)="logOpen.set(!logOpen())"
      />
      @if (logOpen()) {
        <pre
          style="margin: 0px; font-size: 12px; line-height: 1.5; white-space: pre-wrap; font-family: ui-monospace, monospace"
          >{{ log() }}</pre>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  readonly logOpen = signal(false);
  readonly steps = STEPS;
  readonly agent = AGENT;
  readonly outcome = OUTCOME;
  readonly log = computed(() => STEPS.map((step) => `${step.tool}: ${step.output}`).join("\n"));
}
