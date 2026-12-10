import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
import { AgentGraph } from "@danzatsu/agent-ui-blocks-angular/agent-graph";
import type { GraphCall, GraphNode } from "@danzatsu/agent-ui-blocks-angular/agent-graph";

const NOW = Date.now();

const NODES: GraphNode[] = [
  { id: "you", name: "You", kind: "user", doing: "Asked for the launch copy" },
  {
    id: "lead",
    name: "Orchestrator",
    short: "Lead",
    kind: "agent",
    detail: "Claude Opus 5.5",
    lead: true,
  },
  { id: "writer", name: "Writer", kind: "agent", detail: "DeepSeek V4" },
  { id: "slack", name: "Slack", kind: "tool", detail: "#launch" },
];

const EDGES: [string, string][] = [
  ["you", "lead"],
  ["lead", "writer"],
  ["writer", "slack"],
  ["writer", "you"],
];

@Component({
  selector: "dz-example",
  imports: [AgentGraph],
  template: `
    <div style="display: grid; gap: 10px">
      <dz-agent-graph [nodes]="nodes()" [calls]="calls()" [edges]="edges" [now]="now" />
      <button type="button" (click)="approved.set(!approved())">
        {{ approved() ? "Undo the approval" : "Approve the post" }}
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly now = NOW;
  protected readonly edges = EDGES;
  protected readonly approved = signal(false);

  protected readonly nodes = computed<GraphNode[]>(() =>
    NODES.map((node) => {
      if (node.id !== "writer") return node;
      return this.approved()
        ? { ...node, status: "working", doing: "Posting the announcement" }
        : { ...node, status: "waiting", doing: "Asks you: post the announcement?" };
    }),
  );

  protected readonly calls = computed<GraphCall[]>(() => {
    const list: GraphCall[] = [
      {
        id: "ask-1",
        from: "writer",
        to: "you",
        at: NOW - 2000,
        label: "Post to #launch?",
        status: this.approved() ? "ok" : "pending",
        ms: this.approved() ? 2200 : undefined,
      },
      {
        id: "lead-1",
        from: "lead",
        to: "writer",
        at: NOW - 6000,
        label: "Write and announce the copy",
        status: "ok",
        ms: 9500,
      },
    ];
    if (this.approved()) {
      list.push({
        id: "slack-1",
        from: "writer",
        to: "slack",
        at: NOW,
        label: "Post to #launch",
        status: "pending",
      });
    }
    return list;
  });
}
