import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from "@angular/core";
import { AgentFleet } from "@danzatsu/agent-ui-blocks-angular/agent-fleet";
import type {
  PoolAgent,
  PoolResolveAction,
  PoolStatus,
  PoolStep,
  PoolStepStatus,
} from "@danzatsu/agent-ui-blocks-angular/agent-fleet";

/** The demo's own units: from/to are minutes before the clock, took is seconds. */
interface DemoStep {
  title: string;
  tool?: string;
  took?: number;
  status?: PoolStepStatus;
}

interface DemoAgent {
  id: string;
  name: string;
  model?: string;
  avatar: string;
  tools: readonly string[];
  task: string;
  status: PoolStatus;
  cost: number;
  rate?: number;
  from: number;
  to?: number;
  ask?: string;
  error?: string;
  steps?: readonly DemoStep[];
  children?: readonly DemoAgent[];
}

interface Resolution {
  action: PoolResolveAction;
  at: number;
}

const TICK_MS = 200;
const ROTATE_MS = 4200;
const RESOLVE_SECONDS = 4;

const POOL: readonly DemoAgent[] = [
  {
    id: "launch",
    name: "Launch lead",
    model: "Claude Opus 5.5",
    avatar: "claude",
    tools: ["slack", "notion", "github"],
    task: "Launch the new pricing page by Friday",
    status: "running",
    cost: 0.42,
    rate: 0.012,
    from: 14,
    children: [
      {
        id: "research",
        name: "Researcher",
        model: "DeepSeek V4",
        avatar: "deepseek",
        tools: ["notion", "zapier"],
        task: "Compare the pricing of five competitors",
        status: "done",
        cost: 0.31,
        from: 13,
        to: 6,
        steps: [
          { title: "Read the pricing pages of Linear and Notion", tool: "notion", took: 84 },
          { title: "Pull win/loss notes on price from HubSpot", tool: "zapier", took: 112 },
          { title: "Compare seats, limits and annual discounts", tool: "notion", took: 96 },
          { title: "Write the comparison table", tool: "notion", took: 128 },
        ],
      },
      {
        id: "copy",
        name: "Writer",
        model: "DeepSeek V4",
        avatar: "deepseek",
        tools: ["notion", "figma"],
        task: "Write the copy for the three plans",
        status: "waiting",
        cost: 0.18,
        from: 12,
        ask: "Formal or friendly plan names? The friendly drafts are in Notion – approve to go with those.",
        steps: [
          { title: "Draft names and taglines for the plans", tool: "notion", took: 142 },
          { title: "Fit the copy into the Figma layout", tool: "figma", took: 205 },
          { title: "Ask: formal or friendly plan names?", tool: "slack", status: "waiting" },
        ],
      },
      {
        id: "build",
        name: "Coder",
        model: "GPT-6 Sol",
        avatar: "openai",
        tools: ["github", "stripe", "figma"],
        task: "Build the page and wire up checkout",
        status: "running",
        cost: 0.64,
        rate: 0.024,
        from: 11,
        steps: [
          { title: "Build the page from the Figma frames", tool: "figma", took: 248 },
          { title: "Create the three prices in Stripe", tool: "stripe", took: 61 },
          { title: "Wire the checkout buttons", tool: "github", took: 174 },
          { title: "Open a pull request", tool: "github", status: "running" },
        ],
        children: [
          {
            id: "tests",
            name: "Tester",
            model: "Qwen 4 Flash",
            avatar: "qwen",
            tools: ["github", "stripe"],
            task: "Run the checkout tests",
            status: "running",
            cost: 0.07,
            rate: 0.006,
            from: 3,
            steps: [
              { title: "Write 14 checkout tests", tool: "github", took: 92 },
              { title: "Run them against Stripe test mode", tool: "stripe", status: "running" },
              { title: "Report the results on the pull request", tool: "github", status: "queued" },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "support",
    name: "Support lead",
    model: "DeepSeek V4",
    avatar: "deepseek",
    tools: ["zapier", "slack"],
    task: "Answer the 48 open tickets in the queue",
    status: "running",
    cost: 0.12,
    rate: 0.006,
    from: 26,
    children: [
      {
        id: "triage",
        name: "Triage",
        model: "Gemini 3.8 Flash",
        avatar: "gemini",
        tools: ["zapier"],
        task: "Sort the tickets by product and urgency",
        status: "done",
        cost: 0.04,
        from: 26,
        to: 21,
        steps: [
          { title: "Read the 48 new tickets", tool: "zapier", took: 64 },
          { title: "Tag them by product", tool: "zapier", took: 88 },
          { title: "Route 19 to billing, 11 to bugs", tool: "slack", took: 37 },
        ],
      },
      {
        id: "billing",
        name: "Billing",
        model: "DeepSeek V4",
        avatar: "deepseek",
        tools: ["stripe", "zapier"],
        task: "Reply to 19 questions about invoices",
        status: "running",
        cost: 0.38,
        rate: 0.018,
        from: 20,
        steps: [
          { title: "Look up 19 invoices in Stripe", tool: "stripe", took: 142 },
          { title: "Refund 3 double charges", tool: "stripe", took: 58 },
          { title: "Reply to 12 tickets", tool: "zapier", took: 316 },
          { title: "Reply to the last 7 tickets", tool: "zapier", status: "running" },
        ],
      },
      {
        id: "bugs",
        name: "Bug reports",
        model: "Qwen 4 Flash",
        avatar: "qwen",
        tools: ["github", "zapier"],
        task: "Reproduce and file 11 bug reports",
        status: "running",
        cost: 0.22,
        rate: 0.012,
        from: 18,
        steps: [
          { title: "Reproduce the export bug", tool: "github", took: 204 },
          { title: "File 6 issues on GitHub", tool: "github", took: 96 },
          { title: "Reproduce the last 5 reports", tool: "github", status: "running" },
        ],
      },
      {
        id: "escalate",
        name: "Escalation",
        model: "DeepSeek V4",
        avatar: "deepseek",
        tools: ["slack"],
        task: "Hand upset customers to a human",
        status: "queued",
        cost: 0,
        from: 0,
        steps: [
          { title: "Wait for triage to flag upset customers", tool: "slack", status: "queued" },
        ],
      },
    ],
  },
  {
    id: "release",
    name: "Release manager",
    model: "GPT-6 Sol",
    avatar: "openai",
    tools: ["github", "slack"],
    task: "Ship version 2.4 to the App Store",
    status: "running",
    cost: 0.27,
    rate: 0.006,
    from: 38,
    children: [
      {
        id: "notes",
        name: "Changelog",
        model: "DeepSeek V4",
        avatar: "deepseek",
        tools: ["github", "notion"],
        task: "Write the release notes from 42 commits",
        status: "done",
        cost: 0.09,
        from: 37,
        to: 33,
        steps: [
          { title: "Read 42 commits since 2.3", tool: "github", took: 71 },
          { title: "Group them into features and fixes", tool: "notion", took: 54 },
          { title: "Write the notes in 8 languages", tool: "notion", took: 118 },
        ],
      },
      {
        id: "ios",
        name: "iOS build",
        model: "Qwen 4 Flash",
        avatar: "qwen",
        tools: ["github"],
        task: "Sign and upload the iOS build",
        status: "failed",
        cost: 0.06,
        from: 32,
        to: 29,
        error:
          "The signing certificate expired yesterday. A new one is in the keychain – retry to sign with it.",
        steps: [
          { title: "Build the release archive", tool: "github", took: 132 },
          { title: "Sign it – the certificate expired", tool: "github", took: 4, status: "failed" },
          { title: "Upload to App Store Connect", tool: "github", status: "stopped" },
        ],
      },
      {
        id: "shots",
        name: "Screenshots",
        model: "Gemini 3.8 Flash",
        avatar: "gemini",
        tools: ["figma"],
        task: "Render the store screenshots in 8 languages",
        status: "done",
        cost: 0.15,
        from: 32,
        to: 24,
        steps: [
          { title: "Export the frames from Figma", tool: "figma", took: 46 },
          { title: "Render 48 screenshots", tool: "figma", took: 312 },
          { title: "Check text that runs over", tool: "figma", took: 101 },
        ],
      },
    ],
  },
  {
    id: "report",
    name: "Market analyst",
    model: "Gemini 3.8 Pro",
    avatar: "gemini",
    tools: ["notion", "slack"],
    task: "Write the weekly competitor report",
    status: "done",
    cost: 0.21,
    from: 124,
    to: 82,
    children: [
      {
        id: "scrape",
        name: "Scraper",
        model: "Gemini 3.8 Flash",
        avatar: "gemini",
        tools: ["notion"],
        task: "Read the changelogs of 12 competitors",
        status: "done",
        cost: 0.08,
        from: 122,
        to: 108,
        steps: [
          { title: "Read 12 changelogs", tool: "notion", took: 512 },
          { title: "Save 31 changes to Notion", tool: "notion", took: 288 },
        ],
      },
      {
        id: "reviews",
        name: "Analyst",
        model: "DeepSeek V4",
        avatar: "deepseek",
        tools: ["zapier", "notion"],
        task: "Summarize 300 new reviews on G2",
        status: "done",
        cost: 0.34,
        from: 118,
        to: 95,
        steps: [
          { title: "Read 300 reviews", tool: "notion", took: 702 },
          { title: "Match them to deals in HubSpot", tool: "zapier", took: 410 },
          { title: "Write the five themes", tool: "notion", took: 268 },
        ],
      },
      {
        id: "edit",
        name: "Editor",
        model: "Claude Opus 5.5",
        avatar: "claude",
        tools: ["notion", "slack"],
        task: "Turn the notes into a two-page brief",
        status: "done",
        cost: 0.19,
        from: 94,
        to: 83,
        steps: [
          { title: "Write the two-page brief", tool: "notion", took: 486 },
          { title: "Post it to #market", tool: "slack", took: 3 },
        ],
      },
    ],
  },
];

const ROOT_IDS = POOL.map((agent) => agent.id);

function stepOf(step: DemoStep): PoolStep {
  return {
    title: step.title,
    tool: step.tool,
    status: step.status,
    took: step.took === undefined ? undefined : step.took * 1000,
  };
}

function at(base: number, elapsed: number, resolved: Record<string, Resolution>): PoolAgent[] {
  const build = (agent: DemoAgent): PoolAgent => {
    const resolution = resolved[agent.id];
    let status = agent.status;
    let cost = agent.cost + (agent.status === "running" ? (agent.rate ?? 0) * elapsed : 0);
    let steps = agent.steps?.map(stepOf);
    let ended = agent.to === undefined ? undefined : base - agent.to * 60_000;

    if (resolution) {
      const positive = resolution.action === "approve" || resolution.action === "retry";
      const since = elapsed - resolution.at;
      const stepStatus: PoolStepStatus = positive
        ? since < RESOLVE_SECONDS
          ? "running"
          : "done"
        : "stopped";
      status = positive ? (since < RESOLVE_SECONDS ? "running" : "done") : "stopped";
      steps = steps?.map((step) => {
        if (step.status === "waiting" || step.status === "failed") {
          return { title: step.title, tool: step.tool, took: step.took, status: stepStatus };
        }
        if (step.status === "stopped") {
          const next: PoolStepStatus = positive
            ? status === "done"
              ? "done"
              : "queued"
            : "stopped";
          return { title: step.title, tool: step.tool, took: step.took, status: next };
        }
        return step;
      });
      if (positive) cost += Math.min(Math.max(0, since), RESOLVE_SECONDS) * 0.01;
      ended =
        status === "running"
          ? undefined
          : base + (resolution.at + (positive ? RESOLVE_SECONDS : 0)) * 1000;
    }

    return {
      id: agent.id,
      name: agent.name,
      model: agent.model,
      avatar: agent.avatar,
      tools: agent.tools,
      task: agent.task,
      ask: agent.ask,
      error: agent.error,
      status,
      steps,
      cost,
      started: agent.status === "queued" ? undefined : base - agent.from * 60_000,
      ended,
      children: agent.children?.map(build),
    };
  };
  return POOL.map(build);
}

@Component({
  selector: "dz-page",
  imports: [AgentFleet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div (pointerdown)="stop($event)" (keydown)="stop($event)">
    <dz-agent-fleet
      title="Fleet"
      [agents]="agents()"
      [open]="open()"
      [now]="clock()"
      (onOpenChange)="change($event)"
      (onResolve)="resolve($event.agent, $event.action)"
    />
  </div>`,
})
export default class Page {
  private readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  private readonly base = Date.now();
  private readonly reduceMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly destroyRef = inject(DestroyRef);

  protected readonly open = signal<string | null>(ROOT_IDS[0] ?? null);
  protected readonly elapsed = signal(0);
  protected readonly resolved = signal<Record<string, Resolution>>({});
  protected readonly interacted = signal(this.bare);
  protected readonly agents = computed(() => at(this.base, this.elapsed(), this.resolved()));
  protected readonly clock = computed(() => this.base + this.elapsed() * 1000);

  private origin = 0;

  constructor() {
    effect((onCleanup) => {
      if (this.bare) return;
      this.origin = performance.now();
      const timer = window.setInterval(() => {
        this.elapsed.set((performance.now() - this.origin) / 1000);
      }, TICK_MS);
      onCleanup(() => window.clearInterval(timer));
    });

    effect((onCleanup) => {
      if (this.bare || this.reduceMotion || this.interacted()) return;
      const timer = window.setInterval(() => {
        this.open.update((current) => {
          const index = ROOT_IDS.indexOf(current ?? ROOT_IDS[0] ?? "");
          return ROOT_IDS[(index + 1) % ROOT_IDS.length] ?? null;
        });
      }, ROTATE_MS);
      onCleanup(() => window.clearInterval(timer));
    });
  }

  protected stop(event: PointerEvent | KeyboardEvent): void {
    if (event.isTrusted) this.interacted.set(true);
  }

  protected change(id: string | null): void {
    this.interacted.set(true);
    this.open.set(id);
  }

  protected resolve(agent: PoolAgent, action: PoolResolveAction): void {
    this.resolved.update((current) => ({
      ...current,
      [agent.id]: { action, at: this.seconds() },
    }));
  }

  private seconds(): number {
    return this.origin ? (performance.now() - this.origin) / 1000 : this.elapsed();
  }
}
