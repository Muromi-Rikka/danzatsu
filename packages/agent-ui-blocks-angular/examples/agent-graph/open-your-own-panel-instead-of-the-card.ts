import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { AgentGraph } from "@danzatsu/agent-ui-blocks-angular/agent-graph";
import type { GraphCall, GraphNode } from "@danzatsu/agent-ui-blocks-angular/agent-graph";

const NOW = Date.now();

const NODES: GraphNode[] = [
  { id: "you", name: "You", kind: "user", doing: "Asked for the pricing launch" },
  {
    id: "lead",
    name: "Orchestrator",
    short: "Lead",
    kind: "agent",
    detail: "Claude Opus 5.5",
    lead: true,
    status: "working",
  },
  {
    id: "research",
    name: "Researcher",
    short: "Research",
    kind: "agent",
    detail: "DeepSeek V4",
    status: "done",
    cost: 0.027,
  },
  {
    id: "writer",
    name: "Writer",
    kind: "agent",
    detail: "DeepSeek V4",
    status: "waiting",
    cost: 0.018,
  },
  { id: "web", name: "Web search", short: "Search", kind: "tool", detail: "Search API" },
  { id: "slack", name: "Slack", kind: "tool", detail: "#launch" },
];

const EDGES: [string, string][] = [
  ["you", "lead"],
  ["lead", "research"],
  ["lead", "writer"],
  ["research", "web"],
  ["writer", "slack"],
  ["writer", "you"],
];

const CALLS: GraphCall[] = [
  {
    id: "c1",
    from: "you",
    to: "lead",
    label: "Ship the new pricing page",
    at: NOW - 7000,
    status: "ok",
    ms: 12200,
  },
  {
    id: "c2",
    from: "lead",
    to: "research",
    label: "Compare competitor pricing",
    at: NOW - 6000,
    status: "ok",
    ms: 5600,
  },
  {
    id: "c3",
    from: "research",
    to: "web",
    label: "pricing linear.app",
    at: NOW - 4500,
    status: "ok",
    ms: 900,
  },
  {
    id: "c4",
    from: "writer",
    to: "you",
    label: "Post to #launch?",
    at: NOW - 1500,
    status: "pending",
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentGraph],
  template: `
    <div style="display: grid; gap: 10px">
      <dz-agent-graph
        [nodes]="nodes"
        [calls]="calls"
        [edges]="edges"
        [now]="now"
        (onSelect)="node.set($event)"
      />
      @if (node(); as current) {
        <p style="margin: 0">
          Log for {{ current.name }}: {{ current.status ?? "idle" }} ·
          {{ current.doing ?? "no activity" }}
          @if (current.cost !== undefined) {
            · {{ "$" + current.cost.toFixed(3) }}
          }
        </p>
      } @else {
        <p style="margin: 0">Click any node to open your own log panel.</p>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly now = NOW;
  protected readonly nodes = NODES;
  protected readonly calls = CALLS;
  protected readonly edges = EDGES;
  protected readonly node = signal<GraphNode | null>(null);
}
