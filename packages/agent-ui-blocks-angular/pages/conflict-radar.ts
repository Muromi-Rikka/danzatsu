import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { ConflictRadar } from "@danzatsu/agent-ui-blocks-angular/conflict-radar";
import type {
  WatchAgent,
  WatchEdit,
  WatchFile,
} from "@danzatsu/agent-ui-blocks-angular/conflict-radar";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

const AGENTS = [
  {
    id: "fix",
    name: "Checkout",
    model: "Opus 5.5 · fix/flaky-checkout",
    vendor: "claude" as const,
  },
  { id: "stripe", name: "Stripe v2", model: "GPT-5 · chore/stripe-v2", vendor: "openai" as const },
  { id: "retry", name: "Retries", model: "Grok 4 · feat/payment-retry", vendor: "grok" as const },
];

interface Beat {
  path: string;
  agentId: string;
  lines: [number, number];
  from: number;
  to: number;
  summary?: string;
}

const BEATS: Beat[] = [
  { path: "src/lib/stripe.ts", agentId: "stripe", lines: [1, 120], from: 0.6, to: 5 },
  { path: "src/checkout/receipt.tsx", agentId: "fix", lines: [12, 30], from: 1, to: 3.5 },
  { path: "src/lib/retry.ts", agentId: "retry", lines: [1, 48], from: 1.5, to: 6 },
  { path: "package.json", agentId: "stripe", lines: [18, 18], from: 2, to: 2.8 },
  {
    path: "src/checkout/payment.ts",
    agentId: "fix",
    lines: [40, 68],
    from: 3,
    to: 7,
    summary: "Waits for the charge to settle before the receipt renders",
  },
  {
    path: "src/checkout/payment.ts",
    agentId: "stripe",
    lines: [52, 80],
    from: 5.5,
    to: 11,
    summary: "Moves to PaymentIntents.confirm with an idempotency key",
  },
  {
    path: "tests/checkout.spec.ts",
    agentId: "fix",
    lines: [20, 44],
    from: 6.5,
    to: 10,
    summary: "Waits for the payment before it looks for the receipt",
  },
  {
    path: "src/checkout/payment.ts",
    agentId: "retry",
    lines: [44, 58],
    from: 7.5,
    to: 12,
    summary: "Wraps the charge in three retries with backoff",
  },
  {
    path: "tests/checkout.spec.ts",
    agentId: "retry",
    lines: [30, 52],
    from: 9,
    to: 13,
    summary: "Adds a case where the first two charges fail",
  },
  { path: "src/checkout/receipt.tsx", agentId: "retry", lines: [90, 104], from: 12, to: 13.5 },
];

const FILE_ORDER = [
  "src/checkout/payment.ts",
  "src/checkout/receipt.tsx",
  "tests/checkout.spec.ts",
  "src/lib/stripe.ts",
  "src/lib/retry.ts",
  "package.json",
];

const DONE_AT: Record<string, number> = { fix: 10.5, stripe: 11.5, retry: 14 };
const AUTO_PICKS: Array<[number, string, string]> = [
  [16.5, "src/checkout/payment.ts", "stripe"],
  [19.5, "tests/checkout.spec.ts", "retry"],
];
const LOOP_AT = 26;
const TICK = 200;

function buildFiles(elapsed: number): WatchFile[] {
  return FILE_ORDER.map((path) => ({
    path,
    edits: BEATS.filter((beat) => beat.path === path && elapsed >= beat.from).map<WatchEdit>(
      (beat) => ({
        agentId: beat.agentId,
        lines: beat.lines,
        summary: beat.summary,
        active: elapsed < beat.to,
      }),
    ),
  }));
}

function autoPicks(elapsed: number): Record<string, string> {
  const picks: Record<string, string> = {};
  for (const [at, path, agentId] of AUTO_PICKS) if (elapsed >= at) picks[path] = agentId;
  return picks;
}

@Component({
  selector: "dz-page",
  imports: [ConflictRadar, ModelMark],
  template: `
    <ng-template #claude><dz-model-mark vendor="claude" /></ng-template>
    <ng-template #openai><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #grok><dz-model-mark vendor="grok" /></ng-template>
    <div
      class="gallery-stack"
      (pointerdown)="freeze()"
      (pointercancel)="freeze()"
      (keydown)="freeze()"
    >
      <dz-conflict-radar
        [agents]="roster()"
        [files]="files()"
        [resolved]="resolved()"
        (onResolve)="resolve($event)"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly destroyRef = inject(DestroyRef);
  private readonly claude = viewChild<TemplateRef<unknown>>("claude");
  private readonly openai = viewChild<TemplateRef<unknown>>("openai");
  private readonly grok = viewChild<TemplateRef<unknown>>("grok");
  private readonly elapsed = signal(0);
  private readonly picked = signal<Record<string, string> | null>(null);
  private stopped = false;
  private clock = 0;
  private origin = performance.now();

  protected readonly roster = computed<WatchAgent[]>(() => {
    const avatars = { claude: this.claude(), openai: this.openai(), grok: this.grok() };
    return AGENTS.map((agent) => ({
      id: agent.id,
      name: agent.name,
      model: agent.model,
      avatar: avatars[agent.vendor],
      status:
        this.elapsed() >= (DONE_AT[agent.id] ?? Number.POSITIVE_INFINITY) ? "done" : "running",
    }));
  });
  protected readonly files = computed(() => buildFiles(this.elapsed()));
  protected readonly resolved = computed(() => this.picked() ?? autoPicks(this.elapsed()));

  constructor() {
    if (new URLSearchParams(location.search).get("bare") === "1") return;
    const id = window.setInterval(() => {
      if (this.stopped) return;
      const seconds = (performance.now() - this.origin) / 1000;
      if (seconds > LOOP_AT) {
        this.origin = performance.now();
        this.clock = 0;
        this.elapsed.set(0);
        this.picked.set(null);
        return;
      }
      this.clock = seconds;
      this.elapsed.set(seconds);
    }, TICK);
    this.destroyRef.onDestroy(() => window.clearInterval(id));
  }

  protected freeze(): void {
    this.stopped = true;
  }

  protected resolve(event: { path: string; agentId: string }): void {
    this.picked.set({ ...autoPicks(this.clock), [event.path]: event.agentId });
  }
}
