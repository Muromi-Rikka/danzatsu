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
import { AgentSequence } from "@danzatsu/agent-ui-blocks-angular/agent-sequence";
import type { SeqMessage, SeqParticipant } from "@danzatsu/agent-ui-blocks-angular/agent-sequence";

type BaseParticipant = Omit<SeqParticipant, "logo">;

const PARTICIPANTS: BaseParticipant[] = [
  { id: "you", name: "You", kind: "person", description: "Asked for the fix and merges it" },
  {
    id: "lead",
    name: "Lead",
    kind: "agent",
    model: "Claude Opus",
    description: "Splits the fix into steps and hands them out",
  },
  {
    id: "research",
    name: "Researcher",
    kind: "agent",
    model: "Qwen 4 Pro",
    description: "Finds where and why empty carts crash the checkout",
  },
  {
    id: "coder",
    name: "Coder",
    kind: "agent",
    model: "Qwen 4 Pro",
    description: "Writes the patch, deploys a preview and opens the pull request",
  },
  {
    id: "github",
    name: "GitHub",
    kind: "tool",
    description: "MCP server – code search, branches and pull requests in shop/web",
  },
  {
    id: "vercel",
    name: "Vercel",
    kind: "tool",
    description: "MCP server – preview deployments",
  },
];

const MESSAGES: SeqMessage[] = [
  { id: "m1", from: "you", to: "lead", label: "Fix the checkout crash", at: 0 },
  {
    id: "m2",
    from: "lead",
    to: "lead",
    label: "Plan: find, patch, preview",
    at: 2_000,
    detail: `1. Find the cause (Researcher)
2. Prepare a branch (Coder)
3. Patch, preview, open a PR`,
  },
  {
    id: "m3",
    from: "lead",
    to: "research",
    label: "Find the cause",
    at: 3_000,
    frame: "par",
    detail: "Checkout crashes when the cart is empty – find where and why",
  },
  { id: "m4", from: "lead", to: "coder", label: "Prepare a branch", at: 3_000, frame: "par" },
  {
    id: "m5",
    from: "research",
    to: "github",
    label: 'search_code("emptyCart")',
    at: 5_000,
    frame: "par",
    detail: `{ "query": "emptyCart", "repo": "shop/web" }`,
  },
  {
    id: "m6",
    from: "github",
    to: "research",
    label: "3 matches",
    kind: "reply",
    replyTo: "m5",
    at: 6_000,
    frame: "par",
    detail: `src/cart.ts:42
src/checkout.ts:118
test/cart.test.ts:9`,
  },
  {
    id: "m7",
    from: "coder",
    to: "lead",
    label: "fix/empty-cart ready",
    kind: "reply",
    replyTo: "m4",
    at: 8_000,
    frame: "par",
  },
  {
    id: "m8",
    from: "research",
    to: "lead",
    label: "Null total in cart.ts:42",
    kind: "reply",
    replyTo: "m3",
    at: 11_000,
    frame: "par",
    detail: "total() returns undefined for an empty cart; checkout reads total.amount",
  },
  {
    id: "m9",
    from: "lead",
    to: "coder",
    label: "Guard empty carts",
    at: 12_000,
    detail: "Return 0 for an empty cart in total(), add a test, open a PR",
  },
  {
    id: "m10",
    from: "coder",
    to: "vercel",
    label: "deploy_preview()",
    at: 31_000,
    frame: "retry",
    detail: `{ "branch": "fix/empty-cart" }`,
  },
  {
    id: "m11",
    from: "vercel",
    to: "coder",
    label: "Build failed",
    kind: "reply",
    replyTo: "m10",
    status: "failed",
    at: 49_000,
    frame: "retry",
    detail: "cart.test.ts:14 – expected 0, received undefined",
  },
  {
    id: "m12",
    from: "coder",
    to: "vercel",
    label: "deploy_preview()",
    at: 52_000,
    frame: "retry",
  },
  {
    id: "m13",
    from: "vercel",
    to: "coder",
    label: "Preview ready",
    kind: "reply",
    replyTo: "m12",
    at: 68_000,
    frame: "retry",
    detail: "shop-web-git-fix-empty-cart.vercel.app",
  },
  {
    id: "m14",
    from: "coder",
    to: "lead",
    label: "PR #482 opened",
    kind: "reply",
    replyTo: "m9",
    at: 70_000,
    detail: "fix: guard empty carts in total() · +12 −2 · 1 test added",
  },
  {
    id: "m15",
    from: "lead",
    to: "you",
    label: "Fixed – PR #482 ready to merge",
    kind: "reply",
    replyTo: "m1",
    at: 72_000,
  },
];

const DELAYS = [600, 900, 800, 350, 800, 800, 900, 900, 900, 900, 1_000, 900, 1_000, 900, 900];

function barePage(): boolean {
  return new URLSearchParams(location.search).get("bare") === "1";
}

@Component({
  selector: "dz-page",
  imports: [AgentSequence, NgTemplateOutlet],
  template: `
    <div
      class="asq-demo"
      [attr.data-fading]="fading() ? '' : null"
      (pointerdown)="stop()"
      (pointercancel)="stop()"
      (keydown)="stop()"
    >
      <dz-agent-sequence
        title="Fix the checkout crash"
        [participants]="participants()"
        [messages]="messages()"
        [running]="running()"
      />
    </div>

    <ng-template #githubLogo>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-asqc-strong, #000)"
      >
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        ></path>
      </svg>
    </ng-template>
    <ng-template #vercelLogo>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-asqc-strong, #000)"
      >
        <path d="M24 22.525H0l12-21.05 12 21.05z" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly githubLogo = viewChild.required<TemplateRef<unknown>>("githubLogo");
  private readonly vercelLogo = viewChild.required<TemplateRef<unknown>>("vercelLogo");

  private readonly bare = barePage();
  private readonly count = signal(0);
  protected readonly fading = signal(false);
  private stopped = false;

  protected readonly participants = computed<SeqParticipant[]>(() =>
    PARTICIPANTS.map((participant) => {
      if (participant.id === "github") return { ...participant, logo: this.githubLogo() };
      if (participant.id === "vercel") return { ...participant, logo: this.vercelLogo() };
      return participant;
    }),
  );

  protected readonly messages = computed(() => MESSAGES.slice(0, this.count()));
  protected readonly running = computed(() => this.count() < MESSAGES.length);

  constructor() {
    effect((onCleanup) => {
      const value = this.count();
      if (this.stopped || this.bare) return;
      const timer = window.setTimeout(
        () => {
          if (this.stopped) return;
          if (value < DELAYS.length) this.count.set(value + 1);
          else this.fading.set(true);
        },
        value < DELAYS.length ? DELAYS[value] : 4200,
      );
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      if (!this.fading() || this.stopped) return;
      const timer = window.setTimeout(() => {
        if (this.stopped) return;
        this.count.set(0);
        this.fading.set(false);
      }, 400);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected stop(): void {
    this.stopped = true;
  }
}
