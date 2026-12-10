import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { AgentCrew } from "@danzatsu/agent-ui-blocks-angular/agent-crew";
import type {
  TeamAgent,
  TeamProject,
  TeamRelay,
  TeamStatus,
  TeamSteerAction,
  TeamTool,
} from "@danzatsu/agent-ui-blocks-angular/agent-crew";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

interface DemoAgentState {
  status: TeamStatus;
  activity: string;
  context: number;
}

type AgentPatch = Partial<DemoAgentState>;

interface Beat {
  at: number;
  set?: Record<string, AgentPatch>;
  hand?: [string, string, string];
}

interface TeamMember {
  id: string;
  name: string;
  model: string;
  task: string;
  tools: string[];
  limit: number;
  price: number;
  parent?: string;
}

interface DemoProject {
  id: string;
  name: string;
  team: TeamMember[];
  start: Record<string, DemoAgentState>;
  beats: Beat[];
  loop: number;
}

interface AgentTime {
  started?: number;
  ended?: number;
}

const idle = (activity = "Waiting for work", context = 0.04): DemoAgentState => ({
  status: "idle",
  activity,
  context,
});

const CHECKOUT: DemoProject = {
  id: "checkout",
  name: "Fix the checkout crash",
  team: [
    {
      id: "lead",
      name: "Lead",
      model: "Claude Opus",
      task: "Fix the checkout crash on empty carts, get it reviewed and merged",
      tools: ["Linear", "GitHub"],
      limit: 200_000,
      price: 15,
    },
    {
      id: "research",
      name: "Researcher",
      model: "Qwen 4 Pro",
      task: "Find where and why empty carts crash the checkout",
      tools: ["Linear", "Notion"],
      limit: 200_000,
      price: 3,
      parent: "lead",
    },
    {
      id: "web",
      name: "Web search",
      model: "GLM-5 Air",
      task: "Look for known issues with empty payment sessions",
      tools: [],
      limit: 64_000,
      price: 1,
      parent: "research",
    },
    {
      id: "coder",
      name: "Coder",
      model: "Qwen 4 Pro",
      task: "Guard empty carts in cart.ts, add tests and open a pull request",
      tools: ["GitHub", "Vercel"],
      limit: 200_000,
      price: 3,
      parent: "lead",
    },
    {
      id: "lint",
      name: "Linter",
      model: "GLM-5 Air",
      task: "Lint the changed files",
      tools: ["GitHub"],
      limit: 32_000,
      price: 1,
      parent: "coder",
    },
    {
      id: "tests",
      name: "Test runner",
      model: "GLM-5 Air",
      task: "Run the checkout test suite",
      tools: ["GitHub"],
      limit: 64_000,
      price: 1,
      parent: "coder",
    },
    {
      id: "review",
      name: "Reviewer",
      model: "Claude Opus",
      task: "Review PR #482 before it merges",
      tools: ["GitHub"],
      limit: 200_000,
      price: 15,
      parent: "lead",
    },
    {
      id: "docs",
      name: "Docs writer",
      model: "GLM-5 Air",
      task: "Write the release note for 2.4.1",
      tools: ["Notion"],
      limit: 128_000,
      price: 1,
      parent: "review",
    },
  ],
  start: {
    lead: { status: "active", activity: "Planning the fix", context: 0.18 },
    research: idle(),
    web: idle("Idle", 0.02),
    coder: idle("Waiting for work", 0.06),
    lint: idle("Idle", 0.03),
    tests: idle("Idle", 0.05),
    review: idle("Waiting for work", 0.03),
    docs: idle("Idle", 0.05),
  },
  beats: [
    {
      at: 1400,
      hand: ["lead", "research", "Find where empty carts crash"],
      set: {
        lead: { activity: "Delegating", context: 0.22 },
        research: { status: "active", activity: "Reading the bug report", context: 0.16 },
      },
    },
    {
      at: 3000,
      hand: ["research", "web", "Known empty-session issues?"],
      set: {
        research: { activity: "Tracing cart.ts", context: 0.31 },
        web: { status: "active", activity: "Searching docs", context: 0.22 },
      },
    },
    {
      at: 4800,
      hand: ["web", "research", "3 matching reports"],
      set: {
        web: { status: "done", activity: "Found 3 matches", context: 0.41 },
        research: { activity: "Comparing reports", context: 0.44 },
      },
    },
    {
      at: 6400,
      hand: ["research", "lead", "Root cause: cart.ts:142"],
      set: {
        research: { status: "done", activity: "Found the cause", context: 0.52 },
        lead: { activity: "Assigning the patch", context: 0.29 },
      },
    },
    {
      at: 7800,
      hand: ["lead", "coder", "Guard empty carts, add tests"],
      set: {
        lead: { activity: "Watching the patch" },
        coder: { status: "active", activity: "Editing cart.ts", context: 0.38 },
      },
    },
    {
      at: 9400,
      hand: ["coder", "lint", "Lint 3 files"],
      set: {
        coder: { activity: "Writing 2 tests", context: 0.56 },
        lint: { status: "active", activity: "Linting 3 files", context: 0.4 },
      },
    },
    {
      at: 10800,
      hand: ["lint", "coder", "All clean"],
      set: { lint: { status: "done", activity: "All clean", context: 0.46 } },
    },
    {
      at: 11400,
      hand: ["coder", "tests", "Run the checkout suite"],
      set: {
        coder: { activity: "Waiting on tests", context: 0.68 },
        tests: { status: "active", activity: "182/214 passing", context: 0.58 },
      },
    },
    { at: 13_000, set: { tests: { activity: "214/214 passing", context: 0.74 } } },
    {
      at: 13600,
      hand: ["tests", "coder", "214/214 pass"],
      set: {
        tests: { status: "done", activity: "All 214 pass" },
        coder: { activity: "Opening PR #482", context: 0.83 },
      },
    },
    {
      at: 15200,
      hand: ["coder", "review", "Review PR #482"],
      set: {
        coder: { status: "done", activity: "Opened PR #482", context: 0.86 },
        review: { status: "active", activity: "Reading the diff", context: 0.34 },
      },
    },
    {
      at: 17_000,
      hand: ["review", "docs", "Note the fix for 2.4.1"],
      set: {
        review: { activity: "Checking the tests", context: 0.47 },
        docs: { status: "active", activity: "Writing the release note", context: 0.28 },
      },
    },
    {
      at: 18800,
      hand: ["docs", "review", "Release note ready"],
      set: { docs: { status: "done", activity: "Note written", context: 0.35 } },
    },
    {
      at: 19800,
      hand: ["review", "lead", "Approved – ready to merge"],
      set: {
        review: { status: "done", activity: "Approved PR #482", context: 0.52 },
        lead: { status: "waiting", activity: "Merge PR #482?", context: 0.33 },
      },
    },
  ],
  loop: 25_000,
};

const LAUNCH: DemoProject = {
  id: "launch",
  name: "Write the launch post",
  team: [
    {
      id: "lead",
      name: "Editor",
      model: "Claude Opus",
      task: "Get the 2.4 launch post written, checked and ready to publish",
      tools: ["Notion", "Linear"],
      limit: 200_000,
      price: 15,
    },
    {
      id: "sources",
      name: "Researcher",
      model: "Qwen 4 Pro",
      task: "Collect what changed in 2.4 from the changelog and tickets",
      tools: ["Linear", "GitHub"],
      limit: 200_000,
      price: 3,
      parent: "lead",
    },
    {
      id: "writer",
      name: "Writer",
      model: "Qwen 4 Pro",
      task: "Draft the post – 800 words, friendly, with three examples",
      tools: ["Notion"],
      limit: 200_000,
      price: 3,
      parent: "lead",
    },
    {
      id: "facts",
      name: "Fact checker",
      model: "GLM-5 Air",
      task: "Check every claim and number against the changelog",
      tools: ["GitHub"],
      limit: 64_000,
      price: 1,
      parent: "writer",
    },
    {
      id: "seo",
      name: "SEO",
      model: "GLM-5 Air",
      task: "Title, description and links for search",
      tools: ["Notion"],
      limit: 32_000,
      price: 1,
      parent: "writer",
    },
  ],
  start: {
    lead: { status: "active", activity: "Outlining the post", context: 0.12 },
    sources: idle(),
    writer: idle(),
    facts: idle("Idle", 0.02),
    seo: idle("Idle", 0.02),
  },
  beats: [
    {
      at: 1200,
      hand: ["lead", "sources", "What shipped in 2.4?"],
      set: {
        lead: { activity: "Delegating" },
        sources: { status: "active", activity: "Reading 42 tickets", context: 0.24 },
      },
    },
    {
      at: 3600,
      hand: ["sources", "lead", "6 features, 14 fixes"],
      set: {
        sources: { status: "done", activity: "Listed 6 features", context: 0.48 },
        lead: { activity: "Briefing the writer", context: 0.2 },
      },
    },
    {
      at: 5_000,
      hand: ["lead", "writer", "Draft from the outline"],
      set: { writer: { status: "active", activity: "Writing the intro", context: 0.22 } },
    },
    { at: 7400, set: { writer: { activity: "Writing example 2 of 3", context: 0.46 } } },
    {
      at: 9200,
      hand: ["writer", "facts", "Check the numbers"],
      set: {
        writer: { activity: "Polishing", context: 0.58 },
        facts: { status: "active", activity: "Checking 11 claims", context: 0.3 },
      },
    },
    {
      at: 10200,
      hand: ["writer", "seo", "Title and description"],
      set: { seo: { status: "active", activity: "Writing the title", context: 0.2 } },
    },
    {
      at: 11800,
      hand: ["seo", "writer", "Title: What's new in 2.4"],
      set: { seo: { status: "done", activity: "Title ready", context: 0.31 } },
    },
    {
      at: 12600,
      hand: ["facts", "writer", "1 number fixed"],
      set: { facts: { status: "done", activity: "Fixed 1 number", context: 0.52 } },
    },
    {
      at: 14_000,
      hand: ["writer", "lead", "Draft ready – 812 words"],
      set: {
        writer: { status: "done", activity: "Draft ready", context: 0.64 },
        lead: { status: "waiting", activity: "Publish the post?", context: 0.31 },
      },
    },
  ],
  loop: 19_000,
};

const MIGRATE: DemoProject = {
  id: "migrate",
  name: "Migrate to Postgres 17",
  team: [
    {
      id: "lead",
      name: "Lead",
      model: "Claude Opus",
      task: "Move the production database to Postgres 17 without downtime",
      tools: ["GitHub", "Vercel"],
      limit: 200_000,
      price: 15,
    },
    {
      id: "plan",
      name: "Planner",
      model: "Qwen 4 Pro",
      task: "Plan the migration steps and the rollback",
      tools: ["Linear"],
      limit: 200_000,
      price: 3,
      parent: "lead",
    },
    {
      id: "migrator",
      name: "Migrator",
      model: "Qwen 4 Pro",
      task: "Run the migration on a copy, then on production",
      tools: ["GitHub", "Vercel"],
      limit: 200_000,
      price: 3,
      parent: "lead",
    },
    {
      id: "backup",
      name: "Backup",
      model: "GLM-5 Air",
      task: "Take and verify a snapshot before every step",
      tools: ["Vercel"],
      limit: 32_000,
      price: 1,
      parent: "migrator",
    },
    {
      id: "verify",
      name: "Verifier",
      model: "GLM-5 Air",
      task: "Compare row counts and checksums after each step",
      tools: ["GitHub"],
      limit: 64_000,
      price: 1,
      parent: "migrator",
    },
    {
      id: "monitor",
      name: "Monitor",
      model: "GLM-5 Air",
      task: "Watch errors and latency during the switch",
      tools: ["Vercel"],
      limit: 64_000,
      price: 1,
      parent: "lead",
    },
  ],
  start: {
    lead: { status: "active", activity: "Reading the runbook", context: 0.16 },
    plan: { status: "done", activity: "Plan with 7 steps", context: 0.38 },
    migrator: idle(),
    backup: idle("Idle", 0.02),
    verify: idle("Idle", 0.02),
    monitor: { status: "active", activity: "p95 at 84ms", context: 0.12 },
  },
  beats: [
    {
      at: 1200,
      hand: ["lead", "migrator", "Start with the copy"],
      set: {
        lead: { activity: "Watching the copy" },
        migrator: { status: "active", activity: "Preparing the copy", context: 0.2 },
      },
    },
    {
      at: 2600,
      hand: ["migrator", "backup", "Snapshot first"],
      set: { backup: { status: "active", activity: "Snapshot 38%", context: 0.22 } },
    },
    {
      at: 4400,
      hand: ["backup", "migrator", "Snapshot verified"],
      set: {
        backup: { status: "done", activity: "Snapshot verified", context: 0.3 },
        migrator: { activity: "Step 3 of 7", context: 0.44 },
      },
    },
    {
      at: 6400,
      set: {
        migrator: { activity: "Step 6 of 7", context: 0.62 },
        monitor: { activity: "p95 at 91ms", context: 0.2 },
      },
    },
    {
      at: 7600,
      hand: ["migrator", "verify", "Compare the tables"],
      set: { verify: { status: "active", activity: "Checking 64 tables", context: 0.34 } },
    },
    {
      at: 9800,
      hand: ["verify", "migrator", "All 64 tables match"],
      set: {
        verify: { status: "done", activity: "All tables match", context: 0.5 },
        migrator: { status: "done", activity: "Copy migrated", context: 0.7 },
      },
    },
    {
      at: 10800,
      hand: ["migrator", "lead", "Copy done – ready for production"],
      set: { lead: { status: "waiting", activity: "Switch production now?", context: 0.27 } },
    },
  ],
  loop: 16_000,
};

const DEMOS = [CHECKOUT, LAUNCH, MIGRATE];

function seedTimes(start: Record<string, DemoAgentState>, now: number): Record<string, AgentTime> {
  const times: Record<string, AgentTime> = {};
  for (const [id, state] of Object.entries(start)) {
    if (state.status === "idle") continue;
    times[id] =
      state.status === "done"
        ? { started: now - 42_000, ended: now - 3000 }
        : { started: now - 4000 };
  }
  return times;
}

function countsOf(states: Record<string, DemoAgentState>): { working: number; attention: number } {
  let working = 0;
  let attention = 0;
  for (const state of Object.values(states)) {
    if (state.status === "active") working += 1;
    if (state.status === "waiting") attention += 1;
  }
  return { working, attention };
}

function approveActivity(projectId: string): { active: string; done: string } {
  if (projectId === "launch") {
    return { active: "Publishing the post", done: "Post published" };
  }
  if (projectId === "migrate") {
    return { active: "Switching production", done: "Production on Postgres 17" };
  }
  return { active: "Merging PR #482", done: "Merged PR #482" };
}

@Component({
  selector: "dz-page",
  imports: [AgentCrew, ModelMark, NgTemplateOutlet],
  template: `
    <dz-agent-crew
      [title]="projectName()"
      [root]="root()"
      [relays]="relays()"
      [projects]="projects()"
      [project]="projectId()"
      (onProjectChange)="changeProject($event)"
      (onSteer)="steer($event)"
    />
    <ng-template #linear>
      <svg viewBox="0 0 24 24" fill="#5E6AD2" aria-hidden="true">
        <path
          d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z"
        />
      </svg>
    </ng-template>
    <ng-template #github>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-acrc-strong, #000)"
      >
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        />
      </svg>
    </ng-template>
    <ng-template #notion>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-acrc-strong, #000)"
      >
        <path
          d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"
        />
      </svg>
    </ng-template>
    <ng-template #vercel>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-acrc-strong, #000)"
      >
        <path d="M24 22.525H0l12-21.05 12 21.05z" />
      </svg>
    </ng-template>
    <ng-template #claude>
      <dz-model-mark vendor="claude" />
    </ng-template>
    <ng-template #qwen>
      <dz-model-mark vendor="qwen" />
    </ng-template>
    <ng-template #glm>
      <dz-model-mark vendor="glm" />
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  readonly linearLogo = viewChild<TemplateRef<void>>("linear");
  readonly githubLogo = viewChild<TemplateRef<void>>("github");
  readonly notionLogo = viewChild<TemplateRef<void>>("notion");
  readonly vercelLogo = viewChild<TemplateRef<void>>("vercel");
  readonly claudeLogo = viewChild<TemplateRef<void>>("claude");
  readonly qwenLogo = viewChild<TemplateRef<void>>("qwen");
  readonly glmLogo = viewChild<TemplateRef<void>>("glm");

  readonly projectId = signal(CHECKOUT.id);
  readonly states = signal<Record<string, DemoAgentState>>(CHECKOUT.start);
  readonly relays = signal<TeamRelay[]>([]);
  readonly lasts = signal<Record<string, TeamAgent["last"]>>({});
  readonly times = signal<Record<string, AgentTime>>(seedTimes(CHECKOUT.start, Date.now()));
  readonly overrides = signal<Record<string, AgentPatch>>({});

  private readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  private readonly destroyRef = inject(DestroyRef);
  private steerTimers: number[] = [];

  readonly projectDef = computed(
    () => DEMOS.find((entry) => entry.id === this.projectId()) ?? CHECKOUT,
  );
  readonly projectName = computed(() => this.projectDef().name);

  private readonly toolLogos = computed<Record<string, TemplateRef<void> | null>>(() => ({
    Linear: this.linearLogo() ?? null,
    GitHub: this.githubLogo() ?? null,
    Notion: this.notionLogo() ?? null,
    Vercel: this.vercelLogo() ?? null,
  }));

  private readonly modelLogos = computed<Record<string, TemplateRef<void> | null>>(() => ({
    glm: this.glmLogo() ?? null,
    qwen: this.qwenLogo() ?? null,
    claude: this.claudeLogo() ?? null,
  }));

  readonly root = computed<TeamAgent>(() => {
    const project = this.projectDef();
    const states = this.states();
    const lasts = this.lasts();
    const times = this.times();
    const overrides = this.overrides();
    const logos = this.toolLogos();
    const models = this.modelLogos();
    const build = (id: string): TeamAgent => {
      const member = project.team.find((entry) => entry.id === id);
      if (!member) throw new Error(`Unknown crew member ${id}`);
      const base = states[id] ?? idle();
      const patch = overrides[id];
      const state = patch ? { ...base, ...patch } : base;
      const time = times[id];
      const children = project.team
        .filter((entry) => entry.parent === id)
        .map((entry) => build(entry.id));
      return {
        id: member.id,
        name: member.name,
        model: member.model,
        task: member.task,
        tools: member.tools.map((name) => ({ name, logo: logos[name] ?? null })),
        contextLimit: member.limit,
        context: state.context,
        status: state.status,
        activity: state.activity,
        cost: ((state.context ?? 0) * member.limit * member.price) / 1_000_000,
        modelLogo:
          models[
            member.model.startsWith("GLM")
              ? "glm"
              : member.model.startsWith("Qwen")
                ? "qwen"
                : "claude"
          ] ?? null,
        started: time?.started,
        ended: time?.ended,
        last: lasts[id],
        children: children.length > 0 ? children : undefined,
      };
    };
    return build("lead");
  });

  readonly projects = computed<TeamProject[]>(() => {
    const projectId = this.projectId();
    const states = this.states();
    const overrides = this.overrides();
    return DEMOS.map((entry) => {
      const source =
        entry.id === projectId
          ? Object.entries(states).reduce<Record<string, DemoAgentState>>((all, [id, state]) => {
              const patch = overrides[id];
              all[id] = patch ? { ...state, ...patch } : state;
              return all;
            }, {})
          : entry.start;
      const counts = countsOf(source);
      return {
        id: entry.id,
        name: entry.name,
        working: counts.working,
        attention: counts.attention,
      };
    });
  });

  constructor() {
    effect((onCleanup) => {
      const project = this.projectDef();
      if (this.bare) return;
      let runId = 0;
      let timers: number[] = [];
      const clearSteerTimers = () => {
        for (const timer of this.steerTimers) window.clearTimeout(timer);
        this.steerTimers = [];
      };
      const nameOf = (id: string) => project.team.find((entry) => entry.id === id)?.name ?? id;
      const startRun = () => {
        const current = runId;
        runId += 1;
        clearSteerTimers();
        this.states.set(project.start);
        this.lasts.set({});
        this.overrides.set({});
        this.relays.set([]);
        this.times.set(seedTimes(project.start, Date.now()));
        timers = project.beats.map((beat, index) =>
          window.setTimeout(() => {
            if (beat.set) {
              const patch = beat.set;
              this.states.update((previous) => {
                const next: Record<string, DemoAgentState> = {};
                for (const [id, state] of Object.entries(previous)) {
                  const change = patch[id];
                  next[id] = change ? { ...state, ...change } : state;
                }
                return next;
              });
              const stamp = Date.now();
              this.times.update((previous) => {
                const next = { ...previous };
                for (const [id, change] of Object.entries(patch)) {
                  const time = next[id];
                  if (change.status === "active" && !time?.started) {
                    next[id] = { started: stamp };
                  } else if (change.status === "done" && time?.started) {
                    next[id] = { ...time, ended: stamp };
                  }
                }
                return next;
              });
            }
            if (beat.hand) {
              const [from, to, label] = beat.hand;
              this.relays.update((previous) => [
                ...previous.slice(-12),
                { id: `${project.id}-${current}-${index}`, from, to, label },
              ]);
              this.lasts.update((previous) => ({
                ...previous,
                [to]: { from: nameOf(from), text: label },
              }));
            }
          }, beat.at),
        );
        timers.push(window.setTimeout(startRun, project.loop));
      };
      startRun();
      onCleanup(() => {
        for (const timer of timers) window.clearTimeout(timer);
        clearSteerTimers();
      });
    });
    this.destroyRef.onDestroy(() => {
      for (const timer of this.steerTimers) window.clearTimeout(timer);
      this.steerTimers = [];
    });
  }

  changeProject(id: string): void {
    const next = DEMOS.find((entry) => entry.id === id);
    if (!next) return;
    this.states.set(next.start);
    this.lasts.set({});
    this.overrides.set({});
    this.relays.set([]);
    this.projectId.set(id);
  }

  steer(event: { agent: TeamAgent; action: TeamSteerAction; message?: string }): void {
    const agent = event.agent;
    const update = (patch: AgentPatch | null) => {
      this.overrides.update((previous) => {
        if (!patch) {
          const next = { ...previous };
          delete next[agent.id];
          return next;
        }
        const current = previous[agent.id];
        return {
          ...previous,
          [agent.id]: current ? { ...current, ...patch } : patch,
        };
      });
    };
    if (event.action === "pause") {
      update({ status: "paused", activity: "Paused by you", context: agent.context });
      return;
    }
    if (event.action === "resume" || event.action === "retry") {
      update(null);
      return;
    }
    if (event.action === "stop") {
      update({ status: "idle", activity: "Stopped by you", context: agent.context });
      return;
    }
    if (event.action === "decline") {
      update({ status: "idle", activity: "Declined by you" });
      return;
    }
    if (event.action === "message") {
      this.lasts.update((previous) => ({
        ...previous,
        [agent.id]: { from: "You", text: event.message ?? "" },
      }));
      return;
    }
    if (event.action === "approve") {
      const copy = approveActivity(this.projectDef().id);
      update({ status: "active", activity: copy.active });
      const timer = window.setTimeout(() => {
        update({ status: "done", activity: copy.done });
      }, 2200);
      this.steerTimers.push(timer);
    }
  }
}
