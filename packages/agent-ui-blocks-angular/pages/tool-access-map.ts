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
import { ToolAccessMap } from "@danzatsu/agent-ui-blocks-angular/tool-access-map";
import type {
  AccessTool,
  MapAgent,
  MapAgentStatus,
  ToolCall,
} from "@danzatsu/agent-ui-blocks-angular/tool-access-map";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

interface SeedCall {
  input: unknown;
  output?: unknown;
  error?: string;
  at: number;
  duration?: number;
  fail?: boolean;
}

interface SeedAgent {
  id: string;
  name: string;
  model: string;
  avatar: TemplateRef<unknown>;
  status: MapAgentStatus;
  task: string;
  tools: string[];
  calls: Record<string, SeedCall[]>;
}

interface DemoCall extends ToolCall {
  left: number;
}

interface DemoState {
  calls: Record<string, Record<string, DemoCall[]>>;
  tick: number;
  beat: number;
  n: number;
  round: number;
}

interface Beat {
  agent: string;
  tool: string;
  input: unknown;
  output: unknown;
  ticks: number;
}

const TOOL_IDS = [
  "github",
  "terminal",
  "stripe",
  "figma",
  "db",
  "web",
  "notion",
  "slack",
  "hubspot",
] as const;

const BEATS: Beat[] = [
  {
    agent: "coder",
    tool: "terminal",
    input: { cmd: "npm test -- checkout" },
    output: { passed: 14, failed: 0 },
    ticks: 4,
  },
  {
    agent: "research",
    tool: "web",
    input: { query: "vercel pro plan price per seat" },
    output: { results: 7, top: "vercel.com/pricing" },
    ticks: 2,
  },
  {
    agent: "analyst",
    tool: "db",
    input: { sql: "select theme, count(*) from reviews group by theme" },
    output: [
      { theme: "price", count: 41 },
      { theme: "seats", count: 22 },
    ],
    ticks: 3,
  },
  {
    agent: "coder",
    tool: "github",
    input: { commit: "Apply coupon codes at checkout", files: 3 },
    output: { sha: "9f3c2e1" },
    ticks: 2,
  },
  {
    agent: "writer",
    tool: "notion",
    input: { page: "Plan names", text: "Starter, Team, Scale" },
    output: { ok: true },
    ticks: 2,
  },
  {
    agent: "research",
    tool: "slack",
    input: { channel: "#pricing", text: "Teardown of five competitors is in Notion" },
    output: { ok: true, ts: "1730.4388" },
    ticks: 2,
  },
  {
    agent: "coder",
    tool: "stripe",
    input: { coupon: "LAUNCH20", percent_off: 20, duration: "once" },
    output: { id: "LAUNCH20", valid: true },
    ticks: 2,
  },
  {
    agent: "analyst",
    tool: "notion",
    input: { page: "Review summary", blocks: 9 },
    output: { url: "notion.so/review-summary" },
    ticks: 2,
  },
  {
    agent: "writer",
    tool: "figma",
    input: { layer: "Plan / Name", text: "Scale" },
    output: { updated: 3 },
    ticks: 2,
  },
  {
    agent: "coder",
    tool: "github",
    input: { pull_request: "Pricing page", base: "main" },
    output: { number: 482, checks: "passing" },
    ticks: 3,
  },
];

const TICK_MS = 900;
const BEAT_EVERY = 2;
const CLOCK_START = 190_000;
const CLOCK_STEP = 2_600;
const MAX_ROUNDS = 5;

function barePage(): boolean {
  return new URLSearchParams(location.search).get("bare") === "1";
}

function seedState(): DemoState {
  let n = 0;
  const calls: DemoState["calls"] = {};
  for (const agent of SEED_DATA) {
    const byTool: Record<string, DemoCall[]> = {};
    for (const tool of agent.tools) {
      byTool[tool] = (agent.calls[tool] ?? []).map((call) => {
        n += 1;
        return {
          id: `s${n}`,
          status: call.fail ? "failed" : "done",
          input: call.input,
          output: call.output,
          error: call.error,
          at: call.at,
          duration: call.duration,
          left: 0,
        };
      });
    }
    calls[agent.id] = byTool;
  }
  return { calls, tick: 0, beat: 0, n, round: 0 };
}

function appended(state: DemoState, agent: string, tool: string, call: DemoCall): DemoState {
  const tools = state.calls[agent] ?? {};
  return {
    ...state,
    n: state.n + 1,
    calls: {
      ...state.calls,
      [agent]: { ...tools, [tool]: [...(tools[tool] ?? []), call] },
    },
  };
}

const SEED_DATA: Array<Omit<SeedAgent, "avatar">> = [
  {
    id: "research",
    name: "Researcher",
    model: "DeepSeek V4",
    status: "running",
    task: "Compare the pricing of five competitors",
    tools: ["web", "notion", "hubspot", "slack", "db"],
    calls: {
      web: [
        {
          input: { query: "linear pricing per seat" },
          output: { results: 8, top: "linear.app/pricing" },
          at: 41_000,
          duration: 880,
        },
        {
          input: { query: "notion plans 2026" },
          output: { results: 6, top: "notion.com/pricing" },
          at: 63_000,
          duration: 920,
        },
      ],
      notion: [
        {
          input: { query: "Competitor pricing" },
          output: { pages: ["Pricing teardown", "Q3 win/loss"] },
          at: 88_000,
          duration: 610,
        },
      ],
      hubspot: [
        {
          input: { stage: "closed lost", reason: "price" },
          output: { deals: 38, avg_seats: 12 },
          at: 120_000,
          duration: 1_400,
        },
      ],
      db: [
        {
          input: { sql: "select plan, count(*) from accounts group by plan" },
          error: "permission denied for table accounts",
          at: 151_000,
          duration: 340,
          fail: true,
        },
      ],
    },
  },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-6 Sol",
    status: "running",
    task: "Build the pricing page and wire up checkout",
    tools: ["github", "terminal", "stripe", "figma", "db", "web"],
    calls: {
      github: [
        {
          input: { branch: "pricing-page", from: "main" },
          output: { ref: "refs/heads/pricing-page" },
          at: 52_000,
          duration: 450,
        },
        {
          input: { path: "app/pricing/page.tsx", lines: 184 },
          output: { sha: "4b1e09a" },
          at: 140_000,
          duration: 520,
        },
      ],
      terminal: [
        {
          input: { cmd: "npm test -- checkout" },
          error: "2 of 14 tests failed – coupon codes aren't applied",
          at: 182_000,
          duration: 21_400,
          fail: true,
        },
      ],
      stripe: [
        {
          input: { product: "prod_pro", active: true },
          output: [
            { id: "price_monthly", unit_amount: 1900 },
            { id: "price_yearly", unit_amount: 18_000 },
          ],
          at: 97_000,
          duration: 730,
        },
      ],
      figma: [
        {
          input: { frame: "Pricing / Desktop" },
          output: { node: "412:96", layers: 38 },
          at: 70_000,
          duration: 1_200,
        },
      ],
      db: [
        {
          input: { sql: "select count(*) from coupons where active" },
          output: [{ count: 3 }],
          at: 164_000,
          duration: 280,
        },
      ],
    },
  },
  {
    id: "writer",
    name: "Writer",
    model: "DeepSeek V4",
    status: "waiting",
    task: "Write the copy for the three plans",
    tools: ["notion", "slack", "figma", "web"],
    calls: {
      notion: [
        {
          input: { page: "Plan names" },
          output: { blocks: 14, comments: 3 },
          at: 76_000,
          duration: 540,
        },
      ],
      slack: [
        {
          input: {
            channel: "#launch",
            text: "Formal or friendly plan names? Both drafts are in Notion.",
          },
          output: { ok: true, ts: "1730.4211" },
          at: 133_000,
          duration: 390,
        },
      ],
    },
  },
  {
    id: "analyst",
    name: "Analyst",
    model: "Gemini 3.8 Pro",
    status: "running",
    task: "Sum up 120 G2 reviews that mention price",
    tools: ["hubspot", "db", "notion"],
    calls: {
      hubspot: [
        {
          input: { tickets: "tag:pricing", limit: 120 },
          output: { tickets: 120, negative: 41 },
          at: 58_000,
          duration: 2_100,
        },
      ],
    },
  },
];

@Component({
  selector: "dz-page",
  imports: [ToolAccessMap, ModelMark],
  template: `
    <div (pointerdown)="stop()" (keydown)="stop()">
      <dz-tool-access-map
        [agents]="agents()"
        [tools]="tools"
        defaultAgent="coder"
        (onReplay)="replay($event)"
      />
    </div>

    <ng-template #githubIcon>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        />
      </svg>
    </ng-template>
    <ng-template #terminalIcon>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect
          x="2.5"
          y="3.5"
          width="19"
          height="17"
          rx="4"
          stroke="currentColor"
          stroke-width="2"
        />
        <path
          d="M7 9.5l3 2.5-3 2.5M12.5 15H17"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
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
    <ng-template #figmaIcon>
      <svg viewBox="0 0 38 57" aria-hidden="true">
        <path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z" fill="#1ABCFE" />
        <path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z" fill="#0ACF83" />
        <path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z" fill="#FF7262" />
        <path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z" fill="#F24E1E" />
        <path d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z" fill="#A259FF" />
      </svg>
    </ng-template>
    <ng-template #dbIcon>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
    <ng-template #webIcon>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
    <ng-template #slackIcon>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="9" width="8" height="3" rx="1.5" fill="#36C5F0" />
        <rect x="9" y="2" width="3" height="8" rx="1.5" fill="#2EB67D" />
        <rect x="14" y="12" width="8" height="3" rx="1.5" fill="#E01E5A" />
        <rect x="12" y="14" width="3" height="8" rx="1.5" fill="#ECB22E" />
      </svg>
    </ng-template>
    <ng-template #hubspotIcon>
      <svg viewBox="0 0 24 24" fill="#FF7A59" aria-hidden="true">
        <circle cx="12" cy="12" r="5" fill="none" stroke="#FF7A59" stroke-width="2" />
        <path d="M12 3v4M12 17v4M3 12h4M17 12h4" stroke="#FF7A59" stroke-width="2" />
      </svg>
    </ng-template>
    <ng-template #researchAvatar><dz-model-mark vendor="deepseek" /></ng-template>
    <ng-template #coderAvatar><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #writerAvatar><dz-model-mark vendor="deepseek" /></ng-template>
    <ng-template #analystAvatar><dz-model-mark vendor="gemini" /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  @ViewChild("githubIcon", { read: TemplateRef, static: true })
  private readonly githubIcon!: TemplateRef<unknown>;
  @ViewChild("terminalIcon", { read: TemplateRef, static: true })
  private readonly terminalIcon!: TemplateRef<unknown>;
  @ViewChild("stripeIcon", { read: TemplateRef, static: true })
  private readonly stripeIcon!: TemplateRef<unknown>;
  @ViewChild("figmaIcon", { read: TemplateRef, static: true })
  private readonly figmaIcon!: TemplateRef<unknown>;
  @ViewChild("dbIcon", { read: TemplateRef, static: true })
  private readonly dbIcon!: TemplateRef<unknown>;
  @ViewChild("webIcon", { read: TemplateRef, static: true })
  private readonly webIcon!: TemplateRef<unknown>;
  @ViewChild("notionIcon", { read: TemplateRef, static: true })
  private readonly notionIcon!: TemplateRef<unknown>;
  @ViewChild("slackIcon", { read: TemplateRef, static: true })
  private readonly slackIcon!: TemplateRef<unknown>;
  @ViewChild("hubspotIcon", { read: TemplateRef, static: true })
  private readonly hubspotIcon!: TemplateRef<unknown>;
  @ViewChild("researchAvatar", { read: TemplateRef, static: true })
  private readonly researchAvatar!: TemplateRef<unknown>;
  @ViewChild("coderAvatar", { read: TemplateRef, static: true })
  private readonly coderAvatar!: TemplateRef<unknown>;
  @ViewChild("writerAvatar", { read: TemplateRef, static: true })
  private readonly writerAvatar!: TemplateRef<unknown>;
  @ViewChild("analystAvatar", { read: TemplateRef, static: true })
  private readonly analystAvatar!: TemplateRef<unknown>;

  private stopped = false;
  private timer = 0;
  private readonly state = signal<DemoState>(seedState());

  protected get tools(): AccessTool[] {
    return this.buildTools();
  }
  protected readonly agents = computed<MapAgent[]>(() => {
    const value = this.state();
    return SEED_DATA.map((agent) => {
      const byTool = value.calls[agent.id] ?? {};
      const running = Object.values(byTool).some((list) =>
        list.some((call) => call.status === "running"),
      );
      const upcoming = BEATS.slice(value.beat).some((beat) => beat.agent === agent.id);
      const status: MapAgentStatus = running
        ? "running"
        : agent.status === "running" && !upcoming && value.beat >= BEATS.length
          ? "done"
          : agent.status;
      return {
        id: agent.id,
        name: agent.name,
        model: agent.model,
        avatar: this.avatarFor(agent.id),
        status,
        task: agent.task,
        tools: agent.tools.map((id) => ({ id, calls: byTool[id] ?? [] })),
      };
    });
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (this.stopped || barePage()) return;
      this.timer = window.setInterval(() => {
        if (this.stopped) return;
        this.state.update((current) => this.tick(current));
      }, TICK_MS);
    });
    destroyRef.onDestroy(() => {
      this.stopped = true;
      window.clearInterval(this.timer);
    });
  }

  private buildTools(): AccessTool[] {
    const icons: Record<string, TemplateRef<unknown>> = {
      github: this.githubIcon,
      terminal: this.terminalIcon,
      stripe: this.stripeIcon,
      figma: this.figmaIcon,
      db: this.dbIcon,
      web: this.webIcon,
      notion: this.notionIcon,
      slack: this.slackIcon,
      hubspot: this.hubspotIcon,
    };
    const meta: Record<string, { name: string; description: string }> = {
      github: { name: "GitHub", description: "acme/web" },
      terminal: { name: "Terminal", description: "Sandbox shell" },
      stripe: { name: "Stripe", description: "Test mode" },
      figma: { name: "Figma", description: "Pricing file" },
      db: { name: "Database", description: "Postgres replica" },
      web: { name: "Web search", description: "Search API" },
      notion: { name: "Notion", description: "Launch workspace" },
      slack: { name: "Slack", description: "#launch, #pricing" },
      hubspot: { name: "HubSpot", description: "CRM, read only" },
    };
    return TOOL_IDS.map((id) => ({
      id,
      name: meta[id]!.name,
      icon: icons[id],
      description: meta[id]!.description,
    }));
  }

  private avatarFor(id: string): TemplateRef<unknown> {
    if (id === "research") return this.researchAvatar;
    if (id === "writer") return this.writerAvatar;
    if (id === "analyst") return this.analystAvatar;
    return this.coderAvatar;
  }

  private tick(current: DemoState): DemoState {
    const tick = current.tick + 1;
    const clock = CLOCK_START + tick * CLOCK_STEP;
    let running = false;
    const calls: DemoState["calls"] = {};
    for (const agent of SEED_DATA) {
      const byTool = current.calls[agent.id] ?? {};
      const nextTools: Record<string, DemoCall[]> = {};
      for (const tool of agent.tools) {
        nextTools[tool] = (byTool[tool] ?? []).map((call): DemoCall => {
          if (call.status !== "running") return call;
          if (call.left > 1) {
            running = true;
            return { ...call, left: call.left - 1 };
          }
          return {
            ...call,
            status: call.error ? "failed" : "done",
            duration: (call.duration ?? 0) + Math.round(clock - (call.at ?? clock)),
            left: 0,
          };
        });
      }
      calls[agent.id] = nextTools;
    }
    let next: DemoState = { ...current, calls, tick };
    if (tick % BEAT_EVERY === 0 && current.beat < BEATS.length) {
      const beat = BEATS[current.beat]!;
      next = appended({ ...next, beat: current.beat + 1 }, beat.agent, beat.tool, {
        id: `b${current.n + 1}`,
        status: "running",
        input: beat.input,
        output: beat.output,
        at: clock,
        left: beat.ticks,
      });
      running = true;
    }
    if (next.beat >= BEATS.length && !running) {
      if (next.round + 1 < MAX_ROUNDS) return { ...next, round: next.round + 1 };
      return seedState();
    }
    return next;
  }

  protected stop(): void {
    this.stopped = true;
  }

  protected replay(event: {
    call: ToolCall;
    input: unknown;
    tool: AccessTool;
    agent: MapAgent;
  }): void {
    this.state.update((current) =>
      appended(current, event.agent.id, event.tool.id, {
        id: `r${current.n + 1}`,
        status: "running",
        input: event.input,
        output: event.call.output ?? { ok: true },
        at: CLOCK_START + current.tick * CLOCK_STEP,
        left: 2,
        replay: true,
      }),
    );
  }
}
