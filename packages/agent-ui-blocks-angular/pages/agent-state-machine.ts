import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  effect,
  signal,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { AgentStateMachine } from "@danzatsu/agent-ui-blocks-angular/agent-state-machine";
import type {
  MachineState,
  MachineTransition,
  MachineTool,
} from "@danzatsu/agent-ui-blocks-angular/agent-state-machine";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

type BaseTool = Omit<MachineTool, "logo">;

const STATES: Array<Omit<MachineState, "tools"> & { tools?: BaseTool[] }> = [
  {
    id: "plan",
    label: "Planning",
    color: "#8b5cf6",
    col: 0,
    row: 0,
    description: "Works out the next step from the task and what it has found so far.",
    tools: [{ name: "Linear – the task" }, { name: "Notion – the runbook" }],
  },
  {
    id: "mem",
    label: "Recalling memory",
    color: "#6366f1",
    col: 0,
    row: 1,
    description: "Looks up what it learned the last time it touched billing.",
    tools: [{ name: "Notion – notes from past runs" }],
  },
  {
    id: "tool",
    label: "Calling tool",
    color: "#0ea5e9",
    col: 1,
    row: 0,
    description: "Runs search_code, read_file or the test suite – retries once on a timeout.",
    tools: [
      { name: "GitHub – search_code, read_file" },
      { name: "Linear – related issues" },
      { name: "Slack – #billing" },
    ],
  },
  {
    id: "ask",
    label: "Waiting for you",
    kind: "waiting",
    color: "#e8a200",
    col: 1,
    row: 1,
    description: "Needs your OK before it changes billing code.",
    tools: [{ name: "Slack – asks you in a DM" }],
  },
  {
    id: "delegate",
    label: "Delegating",
    color: "#f97316",
    col: 1,
    row: 2,
    description: "Hands the search through old invoices to Scout and waits for its findings.",
    tools: [
      { name: "Scout – a sub-agent on Claude Sonnet" },
      { name: "GitHub – the repo it may read" },
    ],
  },
  {
    id: "read",
    label: "Reading results",
    color: "#14b8a6",
    col: 2,
    row: 0,
    description: "Decides whether what came back is enough to go on.",
    tools: [{ name: "GitHub – the matches" }, { name: "Notion – billing rules" }],
  },
  {
    id: "tests",
    label: "Running tests",
    color: "#84cc16",
    col: 2,
    row: 1,
    description: "Runs the billing tests against the change.",
    tools: [{ name: "GitHub Actions – the test suite" }],
  },
  {
    id: "fix",
    label: "Fixing error",
    kind: "error",
    color: "#e5484d",
    col: 2,
    row: 2,
    description: "A test failed – reads the error and patches the change.",
    tools: [{ name: "GitHub – the failing test" }, { name: "Linear – files a note" }],
  },
  {
    id: "write",
    label: "Writing answer",
    color: "#ec4899",
    col: 3,
    row: 0,
    description: "Drafts the fix and the summary for the pull request.",
    tools: [{ name: "GitHub – opens the pull request" }, { name: "Slack – posts the summary" }],
  },
  {
    id: "done",
    label: "Done",
    kind: "final",
    color: "#1fa855",
    col: 3,
    row: 1,
  },
];

const TRANSITIONS: MachineTransition[] = [
  { from: "plan", to: "mem", label: "recall" },
  { from: "mem", to: "plan", label: "found notes" },
  { from: "plan", to: "tool", label: "needs data" },
  {
    from: "tool",
    to: "tool",
    label: "timeout, retry",
    detail: "The test runner timed out after 30s – tried once more.",
  },
  { from: "tool", to: "read", label: "tool result" },
  {
    from: "read",
    to: "plan",
    label: "not enough",
    detail: "The first search found the caller, not the rounding itself.",
  },
  { from: "plan", to: "ask", label: "needs approval" },
  { from: "ask", to: "tool", label: "approved" },
  { from: "plan", to: "delegate", label: "too big alone" },
  { from: "delegate", to: "read", label: "Scout reported" },
  { from: "read", to: "tests", label: "code changed" },
  {
    from: "tests",
    to: "fix",
    label: "failing",
    detail: "test_invoice_totals: expected 104.99, got 105.00",
  },
  { from: "fix", to: "tests", label: "patched" },
  { from: "tests", to: "write", label: "all green" },
  { from: "read", to: "write", label: "has the answer" },
  { from: "write", to: "done", label: "sent" },
];

const FLOW: Array<[string, number]> = [
  ["plan", 2000],
  ["mem", 1600],
  ["plan", 1400],
  ["tool", 1600],
  ["read", 1600],
  ["plan", 1400],
  ["delegate", 2000],
  ["read", 1600],
  ["plan", 1400],
  ["ask", 3400],
  ["tool", 1400],
  ["tool", 1600],
  ["read", 1600],
  ["tests", 1800],
  ["fix", 1800],
  ["tests", 1600],
  ["write", 2200],
  ["done", 3800],
];

const STATE_TIME: Record<string, number> = {
  plan: 6000,
  mem: 3000,
  tool: 12000,
  read: 7000,
  ask: 41000,
  delegate: 38000,
  tests: 26000,
  fix: 9000,
  write: 12000,
  done: 0,
};

function barePage(): boolean {
  return new URLSearchParams(location.search).get("bare") === "1";
}

@Component({
  selector: "dz-page",
  imports: [AgentStateMachine, ModelMark, NgTemplateOutlet],
  template: `
    <div
      class="asm-demo"
      [attr.data-fading]="fading() ? '' : null"
      [attr.style]="
        fading()
          ? 'opacity: 0; transition: opacity 420ms;'
          : 'opacity: 1; transition: opacity 420ms;'
      "
      (pointerdown)="freeze()"
      (pointercancel)="freeze()"
      (keydown)="freeze()"
    >
      <dz-agent-state-machine
        [agent]="agent()"
        [states]="states()"
        [transitions]="transitions()"
        [current]="current()"
        (onApprove)="approve()"
        (onReject)="reject()"
      />
    </div>

    <ng-template #linearLogo>
      <svg viewBox="0 0 24 24" fill="#5E6AD2" aria-hidden="true">
        <path
          d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z"
        ></path>
      </svg>
    </ng-template>
    <ng-template #notionLogo>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-asmc-strong, #000)"
      >
        <path
          d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"
        ></path>
      </svg>
    </ng-template>
    <ng-template #githubLogo>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-asmc-strong, #181717)"
      >
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        ></path>
      </svg>
    </ng-template>
    <ng-template #actionsLogo>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-asmc-strong, #181717)"
      >
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        ></path>
      </svg>
    </ng-template>
    <ng-template #slackLogo>
      <svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true">
        <g transform="translate(0 0)">
          <path
            d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z"
            fill="#36C5F0"
          />
          <path
            d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z"
            fill="#36C5F0"
          />
        </g>
        <g transform="translate(26.28 0)">
          <path
            d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z"
            fill="#2EB67D"
          />
          <path
            d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z"
            fill="#2EB67D"
          />
        </g>
        <g transform="translate(0 26.28)">
          <path
            d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z"
            fill="#E01E5A"
          />
          <path
            d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z"
            fill="#E01E5A"
          />
        </g>
        <g transform="translate(26.28 26.28)">
          <path
            d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z"
            fill="#ECB22E"
          />
          <path
            d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z"
            fill="#ECB22E"
          />
        </g>
      </svg>
    </ng-template>
    <ng-template #claudeMark><dz-model-mark vendor="claude" /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly linearLogo = viewChild.required<TemplateRef<unknown>>("linearLogo");
  private readonly notionLogo = viewChild.required<TemplateRef<unknown>>("notionLogo");
  private readonly githubLogo = viewChild.required<TemplateRef<unknown>>("githubLogo");
  private readonly actionsLogo = viewChild.required<TemplateRef<unknown>>("actionsLogo");
  private readonly slackLogo = viewChild.required<TemplateRef<unknown>>("slackLogo");
  private readonly claudeMark = viewChild.required<TemplateRef<unknown>>("claudeMark");

  private readonly bare = barePage();
  private readonly step = signal(0);
  protected readonly fading = signal(false);
  private stopped = false;

  protected readonly agent = computed(() => ({
    id: "atlas",
    name: "Atlas",
    model: "Claude Opus 5.5",
    logo: this.claudeMark(),
  }));

  private readonly prefix = computed(() => FLOW.slice(0, this.step() + 1).map(([id]) => id));

  protected readonly current = computed(() => this.prefix().at(-1));

  protected readonly states = computed<MachineState[]>(() =>
    STATES.map((base) => {
      const occurrences = FLOW.filter(([id]) => id === base.id).length;
      const visits = this.prefix().filter((id) => id === base.id).length;
      return {
        ...base,
        visits,
        time: visits ? (visits * (STATE_TIME[base.id] ?? 0)) / Math.max(1, occurrences) : undefined,
        tools: base.tools?.map((tool) => ({ ...tool, logo: this.logoFor(tool.name) })),
      };
    }),
  );

  protected readonly transitions = computed<MachineTransition[]>(() =>
    TRANSITIONS.map((transition) => ({
      ...transition,
      count: this.prefix()
        .slice(1)
        .filter((id, index) => this.prefix()[index] === transition.from && id === transition.to)
        .length,
    })),
  );

  constructor() {
    effect((onCleanup) => {
      const current = this.step();
      if (this.stopped || this.bare) return;
      const hold = FLOW[current]?.[1];
      if (hold === undefined) return;
      const timer = window.setTimeout(() => {
        if (this.stopped) return;
        if (current < FLOW.length - 1) this.step.set(current + 1);
        else this.fading.set(true);
      }, hold);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      if (!this.fading() || this.stopped) return;
      const timer = window.setTimeout(() => {
        if (this.stopped) return;
        this.step.set(0);
        this.fading.set(false);
      }, 420);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected freeze(): void {
    this.stopped = true;
  }

  protected approve(): void {
    if (FLOW[this.step()]?.[0] === "ask") this.step.update((value) => value + 1);
  }

  protected reject(): void {
    this.step.set(0);
  }

  private logoFor(name: string): TemplateRef<unknown> | null {
    if (name.startsWith("Linear")) return this.linearLogo();
    if (name.startsWith("Notion")) return this.notionLogo();
    if (name.startsWith("GitHub Actions")) return this.actionsLogo();
    if (name.startsWith("GitHub")) return this.githubLogo();
    if (name.startsWith("Slack")) return this.slackLogo();
    if (name.startsWith("Scout")) return this.claudeMark();
    return null;
  }
}
