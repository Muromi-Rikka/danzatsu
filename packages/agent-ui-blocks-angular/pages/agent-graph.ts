import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  ViewChild,
  afterNextRender,
  computed,
  inject,
  signal,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { AgentGraph } from "@danzatsu/agent-ui-blocks-angular/agent-graph";
import type {
  GraphCall,
  GraphNode,
  GraphStatus,
} from "@danzatsu/agent-ui-blocks-angular/agent-graph";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

const NOW = Date.now();
const LOOP = 14;
const STRIPE_WINDOW: [number, number] = [4.8, 13.4];

const EDGES: [string, string][] = [
  ["you", "lead"],
  ["lead", "research"],
  ["lead", "analyst"],
  ["lead", "coder"],
  ["lead", "writer"],
  ["lead", "slack"],
  ["research", "web"],
  ["research", "notion"],
  ["analyst", "db"],
  ["analyst", "hubspot"],
  ["coder", "github"],
  ["coder", "stripe"],
  ["writer", "notion"],
  ["writer", "slack"],
  ["writer", "you"],
];

type Beat = [at: number, status: GraphStatus, doing: string];

const TIMELINES: Record<string, Beat[]> = {
  lead: [
    [0, "working", "Splitting the launch into four jobs"],
    [2, "working", "Waiting on four agents"],
    [12.4, "done", "Sent you the summary"],
  ],
  research: [
    [0, "idle", "Waiting for a job"],
    [1, "working", "Reading the pricing pages of five competitors"],
    [4.7, "working", "Saving the comparison to Notion"],
    [6.2, "done", "The comparison is in Notion"],
  ],
  analyst: [
    [0, "idle", "Waiting for a job"],
    [1.5, "working", "Counting seats and upgrades per plan"],
    [4, "working", "Reading lost deals in HubSpot"],
    [7, "done", "Sent the usage summary to the Orchestrator"],
  ],
  coder: [
    [0, "idle", "Waiting for a job"],
    [1.3, "working", "Building the pricing page on a new branch"],
    [5, "working", "Setting up prices and a coupon in Stripe"],
    [7.9, "working", "Running the checkout tests"],
    [9, "error", "2 of 14 checkout tests fail – the coupon isn't applied"],
    [10.6, "working", "Fixing the coupon and running the tests again"],
    [12.2, "done", "Opened PR #482"],
  ],
  writer: [
    [0, "idle", "Waiting for a job"],
    [1.9, "working", "Drafting the copy for the three plans"],
    [7, "waiting", "Asks you: post the announcement to #launch?"],
    [9.2, "working", "Posting the announcement"],
    [11, "done", "The announcement is live in #launch"],
  ],
};

type CallSpec = [from: string, to: string, at: number, dur: number, label: string, error?: true];

const CALLS: CallSpec[] = [
  ["you", "lead", 0, 12.2, "Ship the new pricing page"],
  ["lead", "research", 0.5, 5.6, "Compare competitor pricing"],
  ["lead", "coder", 0.8, 10.4, "Build the page and checkout"],
  ["lead", "analyst", 1.1, 6, "Pull plan usage numbers"],
  ["lead", "writer", 1.4, 9.5, "Write and announce the copy"],
  ["research", "web", 1.2, 0.9, "pricing linear.app"],
  ["research", "web", 1.9, 0.8, "pricing notion.so"],
  ["research", "web", 2.6, 0.9, "pricing vercel.com"],
  ["research", "web", 3.3, 0.7, "G2 reviews about price"],
  ["research", "web", 4, 0.8, "pricing figma.com"],
  ["research", "notion", 4.8, 0.7, "Save the comparison"],
  ["research", "notion", 5.5, 0.6, "Add the sources"],
  ["analyst", "db", 1.7, 0.9, "Seats per plan"],
  ["analyst", "hubspot", 2.1, 0.9, "Deals lost on price"],
  ["analyst", "db", 2.6, 0.8, "Revenue per seat"],
  ["analyst", "db", 3.4, 1, "Churn by plan"],
  ["analyst", "hubspot", 4.1, 0.8, "Top objections"],
  ["analyst", "db", 4.7, 0.8, "Upgrades in 90 days"],
  ["analyst", "hubspot", 6.2, 0.7, "Tag the lost deals"],
  ["coder", "github", 1.5, 0.8, "Create branch pricing-v2"],
  ["coder", "github", 2.8, 1, "Read PricingTable.tsx"],
  ["coder", "github", 4, 0.9, "Commit the new layout"],
  ["coder", "stripe", 5.3, 0.8, "Create three prices"],
  ["coder", "stripe", 6.1, 0.7, "Create coupon LAUNCH20"],
  ["coder", "stripe", 7, 0.8, "Test a checkout session"],
  ["coder", "github", 8, 1, "Run the checkout tests", true],
  ["coder", "github", 10.6, 0.8, "Fix the coupon, run again"],
  ["coder", "github", 11.5, 0.7, "Open PR #482"],
  ["writer", "notion", 2.4, 0.7, "Read the brief"],
  ["writer", "notion", 3.6, 0.8, "Draft the plan copy"],
  ["writer", "notion", 5, 0.8, "Draft the announcement"],
  ["writer", "notion", 6.1, 0.7, "Add the Analyst's numbers"],
  ["writer", "you", 7, 2.2, "Post the announcement to #launch?"],
  ["writer", "slack", 9.6, 0.7, "Post to #launch"],
  ["writer", "slack", 10.4, 0.6, "Ping @design for the hero"],
  ["lead", "slack", 12.3, 0.6, "Summary to #team"],
  ["analyst", "db", 12.8, 0.8, "Refresh the dashboard"],
  ["research", "web", 13.2, 0.6, "Check annual discounts"],
];

const costOf = (call: CallSpec, index: number): number => {
  if (call[0] === "you") return 0;
  if (call[0] === "lead") return 0.021;
  return 0.004 + ((index * 37) % 7) * 0.001;
};

const COST_BASE = new Map<string, number>();
CALLS.forEach((call, index) => {
  COST_BASE.set(call[0], (COST_BASE.get(call[0]) ?? 0) + costOf(call, index));
});

interface Snapshot {
  nodes: GraphNode[];
  calls: GraphCall[];
  edges: [string, string][];
}

function barePage(): boolean {
  return new URLSearchParams(location.search).get("bare") === "1";
}

function snapshot(base: GraphNode[], elapsed: number, seed: number): Snapshot {
  const loop = Math.floor(elapsed / LOOP);
  const at = elapsed - loop * LOOP;
  const visible = base.filter(
    (node) => node.id !== "stripe" || (at >= STRIPE_WINDOW[0] && at < STRIPE_WINDOW[1]),
  );
  const visibleIds = new Set(visible.map((node) => node.id));
  const nodes: GraphNode[] = [];
  for (const node of visible) {
    const timeline = TIMELINES[node.id];
    if (!timeline) {
      nodes.push(node);
      continue;
    }
    const beat = timeline.toReversed().find((entry) => at >= entry[0]) ?? timeline[0];
    if (!beat) {
      nodes.push(node);
      continue;
    }
    const base = COST_BASE.get(node.id);
    if (base === undefined) {
      nodes.push({ ...node, status: beat[1], doing: beat[2] });
      continue;
    }
    let cost = loop * base;
    CALLS.forEach((call, index) => {
      if (call[0] === node.id && call[2] <= at) cost += costOf(call, index);
    });
    nodes.push({ ...node, status: beat[1], doing: beat[2], cost });
  }
  const calls: GraphCall[] = [];
  for (let cycle = Math.max(0, loop - 4); cycle <= loop; cycle += 1) {
    CALLS.forEach((call, index) => {
      const time = cycle * LOOP + call[2];
      if (time > elapsed || !visibleIds.has(call[0]) || !visibleIds.has(call[1])) return;
      calls.push({
        id: `${cycle}:${index}`,
        from: call[0],
        to: call[1],
        label: call[4],
        at: seed + time * 1000,
        ms: call[3] * 1000,
        status: elapsed >= time + call[3] ? (call[5] ? "error" : "ok") : "pending",
      });
    });
  }
  calls.sort((a, b) => a.at - b.at);
  return {
    nodes,
    calls,
    edges: EDGES.filter(([from, to]) => visibleIds.has(from) && visibleIds.has(to)),
  };
}

@Component({
  selector: "dz-page",
  imports: [AgentGraph, ModelMark, NgTemplateOutlet],
  template: `
    <div (pointerdown)="freeze()" (pointercancel)="freeze()" (keydown)="freeze()">
      <dz-agent-graph
        [nodes]="view().nodes"
        [calls]="view().calls"
        [edges]="view().edges"
        [now]="NOW + elapsed() * 1000"
      />
    </div>

    <ng-template #leadIcon><dz-model-mark vendor="claude" /></ng-template>
    <ng-template #researchIcon><dz-model-mark vendor="deepseek" /></ng-template>
    <ng-template #analystIcon><dz-model-mark vendor="gemini" /></ng-template>
    <ng-template #coderIcon><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #writerIcon><dz-model-mark vendor="deepseek" /></ng-template>
    <ng-template #webIcon>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" style="color: rgb(79, 176, 254)">
        <path
          d="M17.5 17.5L22 22"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          d="M20 11C20 6.02944 15.9706 2 11 2C6.02944 2 2 6.02944 2 11C2 15.9706 6.02944 20 11 20C15.9706 20 20 15.9706 20 11Z"
          stroke="currentColor"
          stroke-width="2"
          stroke-linejoin="round"
        />
      </svg>
    </ng-template>
    <ng-template #notionIcon>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <rect x="3" y="2" width="18" height="20" rx="3" fill="currentColor" opacity="0.15" />
        <path d="M6 6h12v2H6zM6 11h12v2H6zM6 16h8v2H6z" fill="currentColor" />
      </svg>
    </ng-template>
    <ng-template #hubspotIcon>
      <svg viewBox="0 0 24 24" fill="#FF7A59" aria-hidden="true">
        <circle cx="12" cy="12" r="5" fill="none" stroke="#FF7A59" stroke-width="2" />
        <path d="M12 3v4M12 17v4M3 12h4M17 12h4" stroke="#FF7A59" stroke-width="2" />
      </svg>
    </ng-template>
    <ng-template #dbIcon>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" style="color: rgb(19, 179, 160)">
        <ellipse cx="12" cy="5" rx="8" ry="3" stroke="currentColor" stroke-width="2" />
        <path
          d="M20 12C20 13.6569 16.4183 15 12 15C7.58172 15 4 13.6569 4 12"
          stroke="currentColor"
          stroke-width="2"
        />
        <path
          d="M20 5V19C20 20.6569 16.4183 22 12 22C7.58172 22 4 20.6569 4 19V5"
          stroke="currentColor"
          stroke-width="2"
        />
      </svg>
    </ng-template>
    <ng-template #githubIcon>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        />
      </svg>
    </ng-template>
    <ng-template #stripeIcon>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="6" fill="#635BFF" />
        <path
          fill="#fff"
          transform="translate(5 5) scale(0.5833)"
          d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
        />
      </svg>
    </ng-template>
    <ng-template #slackIcon>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="9" width="8" height="3" rx="1.5" fill="#36C5F0" />
        <rect x="9" y="2" width="3" height="8" rx="1.5" fill="#2EB67D" />
        <rect x="14" y="12" width="8" height="3" rx="1.5" fill="#E01E5A" />
        <rect x="12" y="14" width="3" height="8" rx="1.5" fill="#ECB22E" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  @ViewChild("leadIcon", { read: TemplateRef, static: true })
  private readonly leadIcon!: TemplateRef<unknown>;
  @ViewChild("researchIcon", { read: TemplateRef, static: true })
  private readonly researchIcon!: TemplateRef<unknown>;
  @ViewChild("analystIcon", { read: TemplateRef, static: true })
  private readonly analystIcon!: TemplateRef<unknown>;
  @ViewChild("coderIcon", { read: TemplateRef, static: true })
  private readonly coderIcon!: TemplateRef<unknown>;
  @ViewChild("writerIcon", { read: TemplateRef, static: true })
  private readonly writerIcon!: TemplateRef<unknown>;
  @ViewChild("webIcon", { read: TemplateRef, static: true })
  private readonly webIcon!: TemplateRef<unknown>;
  @ViewChild("notionIcon", { read: TemplateRef, static: true })
  private readonly notionIcon!: TemplateRef<unknown>;
  @ViewChild("hubspotIcon", { read: TemplateRef, static: true })
  private readonly hubspotIcon!: TemplateRef<unknown>;
  @ViewChild("dbIcon", { read: TemplateRef, static: true })
  private readonly dbIcon!: TemplateRef<unknown>;
  @ViewChild("githubIcon", { read: TemplateRef, static: true })
  private readonly githubIcon!: TemplateRef<unknown>;
  @ViewChild("stripeIcon", { read: TemplateRef, static: true })
  private readonly stripeIcon!: TemplateRef<unknown>;
  @ViewChild("slackIcon", { read: TemplateRef, static: true })
  private readonly slackIcon!: TemplateRef<unknown>;

  protected readonly NOW = NOW;
  protected readonly elapsed = signal(0);
  protected readonly view = computed(() => snapshot(this.baseNodes(), this.elapsed(), NOW));

  private stopped = false;
  private started = 0;

  protected get baseNodes(): () => GraphNode[] {
    return () => [
      {
        id: "lead",
        name: "Orchestrator",
        short: "Lead",
        kind: "agent",
        detail: "Claude Opus 5.5",
        lead: true,
        icon: this.leadIcon,
      },
      {
        id: "research",
        name: "Researcher",
        short: "Research",
        kind: "agent",
        detail: "DeepSeek V4",
        icon: this.researchIcon,
      },
      {
        id: "analyst",
        name: "Analyst",
        kind: "agent",
        detail: "Gemini 3.8 Pro",
        icon: this.analystIcon,
      },
      {
        id: "coder",
        name: "Coder",
        kind: "agent",
        detail: "GPT-6 Sol",
        icon: this.coderIcon,
      },
      {
        id: "writer",
        name: "Writer",
        kind: "agent",
        detail: "DeepSeek V4",
        icon: this.writerIcon,
      },
      {
        id: "web",
        name: "Web search",
        short: "Search",
        kind: "tool",
        detail: "Search API",
        icon: this.webIcon,
      },
      {
        id: "notion",
        name: "Notion",
        kind: "tool",
        detail: "Launch workspace",
        icon: this.notionIcon,
      },
      {
        id: "hubspot",
        name: "HubSpot",
        kind: "tool",
        detail: "CRM",
        icon: this.hubspotIcon,
      },
      {
        id: "db",
        name: "Database",
        short: "DB",
        kind: "tool",
        detail: "Postgres, read-only",
        icon: this.dbIcon,
      },
      {
        id: "github",
        name: "GitHub",
        kind: "tool",
        detail: "acme/web",
        icon: this.githubIcon,
      },
      {
        id: "stripe",
        name: "Stripe",
        kind: "tool",
        detail: "Payments, test mode",
        icon: this.stripeIcon,
      },
      {
        id: "slack",
        name: "Slack",
        kind: "tool",
        detail: "#launch",
        icon: this.slackIcon,
      },
      {
        id: "you",
        name: "You",
        kind: "user",
        doing: "Asked for the pricing launch",
      },
    ];
  }

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (this.stopped || barePage()) return;
      this.started = performance.now();
      const timer = window.setInterval(() => {
        if (this.stopped) return;
        this.elapsed.set(Math.max(0, (performance.now() - this.started) / 1000 - 1.5));
      }, 100);
      destroyRef.onDestroy(() => window.clearInterval(timer));
    });
    destroyRef.onDestroy(() => {
      this.stopped = true;
    });
  }

  protected freeze(): void {
    this.stopped = true;
  }
}
