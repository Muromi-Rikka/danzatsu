import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from "@angular/core";
import { AgentGraph } from "@danzatsu/agent-ui-blocks-angular/agent-graph";
import type {
  GraphCall,
  GraphCallStatus,
  GraphNode,
} from "@danzatsu/agent-ui-blocks-angular/agent-graph";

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
  },
  { id: "research", name: "Researcher", short: "Research", kind: "agent", detail: "DeepSeek V4" },
  { id: "writer", name: "Writer", kind: "agent", detail: "DeepSeek V4" },
  { id: "web", name: "Web search", short: "Search", kind: "tool", detail: "Search API" },
  { id: "notion", name: "Notion", kind: "tool", detail: "Launch workspace" },
  { id: "slack", name: "Slack", kind: "tool", detail: "#launch" },
];

const EDGES: [string, string][] = [
  ["you", "lead"],
  ["lead", "research"],
  ["lead", "writer"],
  ["research", "web"],
  ["research", "notion"],
  ["writer", "notion"],
  ["writer", "slack"],
];

const SCRIPT: Array<Omit<GraphCall, "at" | "status" | "ms">> = [
  { id: "c1", from: "you", to: "lead", label: "Ship the new pricing page" },
  { id: "c2", from: "lead", to: "research", label: "Compare competitor pricing" },
  { id: "c3", from: "lead", to: "writer", label: "Write and announce the copy" },
  { id: "c4", from: "research", to: "web", label: "pricing linear.app" },
  { id: "c5", from: "research", to: "notion", label: "Save the comparison" },
  { id: "c6", from: "writer", to: "notion", label: "Draft the plan copy" },
  { id: "c7", from: "writer", to: "slack", label: "Post to #launch" },
];

@Component({
  selector: "dz-example",
  imports: [AgentGraph],
  template: `<dz-agent-graph [nodes]="nodes()" [calls]="calls()" [edges]="edges" [now]="now()" />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly edges = EDGES;
  private readonly shown = signal(1);

  protected readonly now = computed(() => NOW + this.shown() * 900);

  protected readonly nodes = computed<GraphNode[]>(() => {
    const active = new Set<string>();
    for (const call of SCRIPT.slice(0, this.shown())) {
      active.add(call.from);
      active.add(call.to);
    }
    return NODES.map((node) => {
      if (node.kind === "user" || node.kind === "tool") return node;
      if (!active.has(node.id)) return { ...node, status: "idle", doing: "Waiting for a job" };
      return {
        ...node,
        status: "working",
        doing: SCRIPT[this.shown() - 1]?.label ?? "",
      };
    });
  });

  protected readonly calls = computed<GraphCall[]>(() =>
    SCRIPT.slice(0, this.shown()).map((call, index) => {
      const status: GraphCallStatus = index === this.shown() - 1 ? "pending" : "ok";
      return { ...call, at: NOW + index * 900, status, ms: 800 };
    }),
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const timer = window.setInterval(
        () => this.shown.update((value) => (value >= SCRIPT.length ? 1 : value + 1)),
        900,
      );
      destroyRef.onDestroy(() => window.clearInterval(timer));
    });
  }
}
