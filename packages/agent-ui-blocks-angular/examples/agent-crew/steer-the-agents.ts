import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  signal,
  viewChild,
} from "@angular/core";
import { AgentCrew } from "@danzatsu/agent-ui-blocks-angular/agent-crew";
import type {
  TeamAgent,
  TeamSteerAction,
  TeamTool,
} from "@danzatsu/agent-ui-blocks-angular/agent-crew";

const NOW = Date.now();

const patchAgent = (node: TeamAgent, id: string, patch: Partial<TeamAgent>): TeamAgent =>
  node.id === id
    ? { ...node, ...patch }
    : { ...node, children: node.children?.map((child) => patchAgent(child, id, patch)) };

@Component({
  selector: "dz-example",
  imports: [AgentCrew],
  template: `
    <dz-agent-crew
      title="Fix the checkout crash"
      [root]="displayTeam()"
      (onSteer)="steer($event)"
    />
    <ng-template #model>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z" fill="currentColor" />
      </svg>
    </ng-template>
    <ng-template #github>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M6 5.5v6a5 5 0 0 0 5 5h7"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
        <circle cx="6" cy="4" r="2" fill="currentColor" />
        <circle cx="18" cy="18" r="2" fill="currentColor" />
        <circle cx="6" cy="13" r="2" fill="currentColor" />
      </svg>
    </ng-template>
    <ng-template #linear>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 15 15 4M8 19 19 8M4 9l11 11" stroke="currentColor" stroke-width="2" />
      </svg>
    </ng-template>
    <ng-template #review>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M6 4v6a4 4 0 0 0 8 0V4M10 14v2a4 4 0 0 0 8 0v-2"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
        <circle cx="18" cy="13" r="1.6" fill="currentColor" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  readonly model = viewChild<TemplateRef<void>>("model");
  readonly github = viewChild<TemplateRef<void>>("github");
  readonly linear = viewChild<TemplateRef<void>>("linear");
  readonly reviewLogo = viewChild<TemplateRef<void>>("review");

  readonly team = signal<TeamAgent | null>(null);

  readonly start = computed<TeamAgent>(() => {
    const TOOLS: Record<string, TeamTool> = {
      github: { logo: this.github() ?? null, name: "GitHub" },
      linear: { logo: this.linear() ?? null, name: "Linear" },
      review: { logo: this.reviewLogo() ?? null, name: "Review" },
    };
    return {
      id: "lead",
      name: "Lead",
      status: "active",
      activity: "Watching the patch",
      context: 0.33,
      contextLimit: 200_000,
      model: "Claude Opus",
      modelLogo: this.model() ?? null,
      tools: [TOOLS.linear!, TOOLS.github!],
      task: "Fix the checkout crash on empty carts, get it reviewed and merged",
      started: NOW - 420_000,
      cost: 0.54,
      children: [
        {
          id: "coder",
          name: "Coder",
          status: "active",
          activity: "Editing cart.ts",
          context: 0.68,
          contextLimit: 200_000,
          model: "Qwen 4 Pro",
          modelLogo: this.model() ?? null,
          tools: [TOOLS.github!],
          task: "Guard empty carts in cart.ts, add tests and open a pull request",
          started: NOW - 300_000,
          cost: 0.61,
        },
        {
          id: "review",
          name: "Reviewer",
          status: "waiting",
          activity: "Merge PR #482?",
          context: 0.52,
          contextLimit: 200_000,
          model: "Claude Opus",
          modelLogo: this.model() ?? null,
          tools: [TOOLS.github!, TOOLS.review!],
          task: "Review PR #482 before it merges",
          started: NOW - 80_000,
          cost: 0.28,
        },
      ],
    };
  });

  readonly displayTeam = computed(() => this.team() ?? this.start());

  steer(event: { agent: TeamAgent; action: TeamSteerAction; message?: string }): void {
    let patch: Partial<TeamAgent> | null = null;
    if (event.action === "pause") patch = { status: "paused", activity: "Paused by you" };
    if (event.action === "resume") patch = { status: "active", activity: "Back to work" };
    if (event.action === "stop") patch = { status: "idle", activity: "Stopped by you" };
    if (event.action === "retry") patch = { status: "active", activity: "Retrying" };
    if (event.action === "approve") patch = { status: "active", activity: "Merging PR #482" };
    if (event.action === "decline") patch = { status: "idle", activity: "Declined by you" };
    if (event.action === "message") {
      patch = {
        activity: `You: ${event.message ?? ""}`,
        last: { from: "You", text: event.message ?? "" },
      };
    }
    if (!patch) return;
    this.team.set(patchAgent(this.displayTeam(), event.agent.id, patch));
  }
}
