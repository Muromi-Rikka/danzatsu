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
    label: "Building the preview",
    tool: "Terminal",
    kind: "run",
    state: "running",
    output: "npm run build && npm run smoke",
  },
  {
    id: "tag",
    label: "Publishing v3.2.0",
    tool: "GitHub",
    kind: "run",
    state: "queued",
    output: "gh release create v3.2.0 --latest",
  },
];

const AGENT = { name: "Release agent", role: "web-app v3.2" };

@Component({
  selector: "dz-example",
  imports: [AgentMonitor],
  template: `
    <dz-agent-monitor
      [state]="state()"
      [agent]="agent"
      [steps]="steps"
      [cost]="0.024"
      [ask]="ask()"
      (onAllow)="decision.set('allowed')"
      (onDecline)="decision.set('declined')"
      (onOpenLog)="decision.set('waiting')"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  readonly decision = signal<"waiting" | "allowed" | "declined">("waiting");
  readonly steps = STEPS;
  readonly agent = AGENT;
  readonly state = computed<"waiting" | "running" | "cancelled">(() =>
    this.decision() === "allowed"
      ? "running"
      : this.decision() === "declined"
        ? "cancelled"
        : "waiting",
  );
  readonly ask = computed(() =>
    this.decision() === "waiting"
      ? { title: "Ready to ship", command: "gh release create v3.2.0 --latest" }
      : undefined,
  );
}
