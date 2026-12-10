import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  ViewChild,
  computed,
  effect,
  signal,
} from "@angular/core";
import { AgentLedger } from "@danzatsu/agent-ui-blocks-angular/agent-ledger";
import type { RecordEntry } from "@danzatsu/agent-ui-blocks-angular/agent-ledger";

const SECOND = 1_000;
const CYCLE = 24;
const SCALE = 22;

@Component({
  selector: "dz-page",
  imports: [AgentLedger],
  template: `
    <div
      (pointerdown)="stop()"
      (keydown)="stop()"
      (pointerenter)="hover($event)"
      (pointerleave)="hovered = false"
    >
      <dz-agent-ledger
        [entries]="entries()"
        agent="Launch agent"
        [now]="now()"
        [reverted]="reverted()"
        [focusEntry]="focus()"
        (onUndo)="undo($event)"
        (onRedo)="redo($event)"
      />
    </div>

    <ng-template #github>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        />
      </svg>
    </ng-template>
    <ng-template #vercel>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M24 22.525H0l12-21.05 12 21.05z" />
      </svg>
    </ng-template>
    <ng-template #stripe>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="6" fill="#635BFF" />
        <path
          fill="#fff"
          transform="translate(5 5) scale(0.5833)"
          d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
        />
      </svg>
    </ng-template>
    <ng-template #notion>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="4" fill="#fff" stroke="rgba(0,0,0,0.16)" />
        <path fill="#191919" d="M6 5.5v13h2.6l.9-9.2 5.2 9.2h3V5.5h-2.5l-1 8.6-4.8-8.6H6Z" />
      </svg>
    </ng-template>
    <ng-template #hubspot>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="17.5" cy="6.5" r="2.2" fill="none" stroke="#FF7A59" stroke-width="2" />
        <circle cx="8" cy="12" r="2.6" fill="none" stroke="#FF7A59" stroke-width="2" />
        <circle cx="17" cy="17.5" r="2" fill="#FF7A59" />
        <path d="M10.4 11.2 15.7 7.4M10.2 13.3 15.4 16.4" stroke="#FF7A59" stroke-width="2" />
      </svg>
    </ng-template>
    <ng-template #slack>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="10" width="6" height="4" rx="2" fill="#36C5F0" />
        <rect x="10" y="2" width="4" height="6" rx="2" fill="#36C5F0" />
        <rect x="16" y="10" width="6" height="4" rx="2" fill="#2EB67D" />
        <rect x="10" y="16" width="4" height="6" rx="2" fill="#2EB67D" />
        <rect x="5" y="3" width="4" height="6" rx="2" fill="#E01E5A" />
        <rect x="14" y="15" width="6" height="4" rx="2" fill="#ECB22E" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  @ViewChild("github", { read: TemplateRef }) protected github!: TemplateRef<unknown>;
  @ViewChild("vercel", { read: TemplateRef }) protected vercel!: TemplateRef<unknown>;
  @ViewChild("stripe", { read: TemplateRef }) protected stripe!: TemplateRef<unknown>;
  @ViewChild("notion", { read: TemplateRef }) protected notion!: TemplateRef<unknown>;
  @ViewChild("hubspot", { read: TemplateRef }) protected hubspot!: TemplateRef<unknown>;
  @ViewChild("slack", { read: TemplateRef }) protected slack!: TemplateRef<unknown>;

  protected hovered = false;
  protected readonly frozen = signal(false);
  protected readonly elapsed = signal(0.5);
  protected readonly reverted = signal<string[]>([]);
  protected readonly base = Date.now();
  private readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";

  protected readonly entries = computed<RecordEntry[]>(() => {
    if (this.bare) {
      return [
        {
          id: "pr",
          action: "Merged PR #482",
          target: "Pricing page v2",
          system: "GitHub",
          icon: this.github,
          at: this.base - 11 * SECOND,
          change: ["pricing-v2", "main"],
        },
      ];
    }
    const beats = this.beats();
    return beats
      .filter((beat) => this.elapsed() >= beat.t)
      .map((beat) =>
        Object.assign({}, beat.entry, {
          at: this.base + beat.t * SCALE * SECOND,
          icon: this.iconFor(beat.entry.system),
        }),
      );
  });

  protected now(): number {
    return this.bare ? this.base : this.base + this.elapsed() * SCALE * SECOND;
  }

  protected focus(): string | null {
    return !this.frozen() && this.elapsed() >= 10 && this.elapsed() < 12.2 ? "price" : null;
  }

  protected stop(): void {
    this.frozen.set(true);
  }

  protected hover(event: PointerEvent): void {
    if (event.pointerType === "mouse") this.hovered = true;
  }

  protected undo(ids: string[]): void {
    this.stop();
    this.reverted.update((current) => [...current, ...ids.filter((id) => !current.includes(id))]);
  }

  protected redo(ids: string[]): void {
    this.stop();
    this.reverted.update((current) => current.filter((id) => !ids.includes(id)));
  }

  private iconFor(system: string): TemplateRef<unknown> | undefined {
    const icons: Record<string, TemplateRef<unknown> | undefined> = {
      GitHub: this.github,
      Vercel: this.vercel,
      Stripe: this.stripe,
      Notion: this.notion,
      HubSpot: this.hubspot,
      Slack: this.slack,
    };
    return icons[system];
  }

  private beats(): { t: number; entry: Omit<RecordEntry, "icon" | "at"> }[] {
    return [
      {
        t: 0,
        entry: {
          id: "pr",
          action: "Merged PR #482",
          target: "Pricing page v2",
          system: "GitHub",
          change: ["pricing-v2", "main"],
        },
      },
      {
        t: 1.5,
        entry: {
          id: "deploy",
          action: "Deployed",
          target: "danzatsu.dev",
          system: "Vercel",
          change: ["#481", "#483 in production"],
          dependsOn: ["pr"],
        },
      },
      {
        t: 2.6,
        entry: {
          id: "price",
          action: "Changed price",
          target: "Pro plan",
          system: "Stripe",
          change: ["$29 / month", "$34 / month"],
        },
      },
      {
        t: 3.7,
        entry: {
          id: "coupon",
          action: "Created coupon",
          target: "LAUNCH20",
          system: "Stripe",
          detail: "20% off the first year · ends in 7 days",
        },
      },
      {
        t: 4.8,
        entry: {
          id: "faq",
          action: "Updated page",
          target: "Pricing FAQ",
          system: "Notion",
          change: ["3 answers", "3 answers rewritten"],
        },
      },
      {
        t: 5.9,
        entry: {
          id: "deals",
          action: "Updated 212 deals",
          target: "Renewals in Q4",
          system: "HubSpot",
          change: ["$29 per seat", "$34 per seat"],
          dependsOn: ["price"],
        },
      },
      {
        t: 7,
        entry: {
          id: "post",
          action: "Posted in #launch",
          target: "New pricing is live",
          system: "Slack",
          detail: "With a link to the pricing page",
          dependsOn: ["deploy"],
        },
      },
      {
        t: 8.1,
        entry: {
          id: "email",
          action: "Sent email",
          target: "3,812 customers",
          system: "HubSpot",
          detail: "New price and the code LAUNCH20",
          dependsOn: ["price", "coupon"],
          reversible: false,
        },
      },
    ];
  }

  constructor() {
    effect((onCleanup) => {
      if (this.bare) return;
      const timer = window.setInterval(() => {
        if (this.frozen() || this.hovered) return;
        let clock = this.elapsed() + 0.1;
        if (clock > CYCLE) {
          clock = 0;
          this.reverted.set([]);
        } else if (clock >= 12.2) {
          this.reverted.update((current) => (current.length > 0 ? current : ["price", "deals"]));
        }
        this.elapsed.set(clock);
      }, 100);
      onCleanup(() => window.clearInterval(timer));
    });
  }
}
