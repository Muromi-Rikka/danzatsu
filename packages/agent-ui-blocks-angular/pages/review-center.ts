import { ChangeDetectionStrategy, Component, computed, signal, viewChild } from "@angular/core";
import type { TemplateRef } from "@angular/core";
import { ReviewCenter } from "@danzatsu/agent-ui-blocks-angular/review-center";
import type {
  ReviewCenterHandle,
  ReviewItem,
} from "@danzatsu/agent-ui-blocks-angular/review-center";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

const NOW = 1_760_000_000_000;

const ITEMS: ReviewItem[] = [
  {
    id: "merge-511",
    title: "Merge #511 – retries for webhook delivery",
    agent: "Coder",
    model: "GPT-6 Sol",
    type: "Code change",
    risk: "high",
    confidence: 0.41,
    createdAt: NOW - 28 * 60_000,
    reasoning: "Deliveries time out under load – I added retries with backoff. Tests pass.",
    files: [
      {
        path: "src/webhooks/deliver.ts",
        added: 3,
        removed: 2,
        start: 38,
        diff: [
          "const endpoint = await getEndpoint(event.accountId);",
          "-if (!endpoint) return;",
          "+// endpoint is always set for active accounts",
          "const body = JSON.stringify(event.payload);",
          "-for (let i = 0; i < 3; i++) {",
          "+for (let i = 0; i < 10; i++) {",
          "const res = await post(endpoint.url, body);",
          "+await sleep(250 * 2 ** i);",
        ].join("\n"),
        flags: [
          {
            text: "if (!endpoint) return;",
            note: "The agent is unsure whether this guard can still be false.",
          },
          {
            text: "i < 10",
            note: "Ten attempts may exceed the queue's delivery window.",
          },
        ],
      },
      { path: "src/webhooks/deliver.test.ts", added: 14, removed: 0 },
      { path: "src/queue/config.ts", added: 1, removed: 1 },
    ],
    sources: ["PR #511", "CI run 1204"],
  },
  {
    id: "redline-72",
    title: "Redline §7.2 Limitation of liability",
    agent: "Legal agent",
    model: "Claude Opus 5",
    type: "Contract clause",
    risk: "high",
    confidence: 0.58,
    createdAt: NOW - 18 * 60_000,
    reasoning: "The liability cap moved from 12 to 24 months of fees – worth a second read.",
    fields: [
      { label: "Counterparty", value: "Northwind Logistics" },
      {
        label: "Change",
        value: [{ text: "24 months of fees", note: "Twice the previous cap.", source: "MSA §7.2" }],
      },
    ],
    bodyLabel: "Proposed language",
    body: "Each party's aggregate liability shall not exceed the fees paid in the twenty-four months preceding the claim.",
    sources: ["MSA §7.2", "Redline v4"],
  },
  {
    id: "split-name",
    title: "Split customers.name into first and last name",
    agent: "Platform agent",
    type: "Migration",
    risk: "medium",
    confidence: 0.64,
    createdAt: NOW - 14 * 60_000,
    reasoning: "A four-step migration keeps old readers working until the backfill finishes.",
    steps: [
      {
        title: "Add first_name and last_name",
        tool: "Postgres",
        detail: "Nullable, no default.",
        flag: true,
      },
      {
        title: "Backfill from name",
        tool: "Postgres",
        detail: "Split on the first space; 0.4% ambiguous.",
      },
      { title: "Switch readers", tool: "Codegen", detail: "Two call sites in the API." },
      { title: "Drop name", detail: "After a week of dual writes." },
    ],
  },
  {
    id: "rotate-stripe",
    title: "Rotate the Stripe API keys",
    agent: "Ops agent",
    type: "Plan",
    risk: "medium",
    confidence: 0.72,
    createdAt: NOW - 11 * 60_000,
    reasoning:
      "The old key appears in a log from last week; rotating during the low-traffic window.",
    fields: [
      { label: "Window", value: "02:00–02:30 UTC" },
      { label: "Impact", value: "None expected" },
    ],
    bodyLabel: "Rollout",
    body: "Create the new restricted key, deploy it to both regions, verify traffic for ten minutes, then revoke the old key.",
  },
  {
    id: "refund-4821",
    title: "Refund order #4821 for Maya Chen",
    agent: "Support agent",
    model: "Claude Sonnet 5.5",
    type: "Refund",
    risk: "medium",
    confidence: 0.62,
    createdAt: NOW - 9 * 60_000,
    reasoning: "The blender arrived cracked – damaged items are covered within 30 days.",
    fields: [
      {
        label: "Amount",
        value: [
          { text: "$184.00", note: "Includes $20 express shipping.", source: "Refund policy §4" },
        ],
      },
      { label: "Order", value: "#4821" },
    ],
    bodyLabel: "Reply to Maya",
    body: "Hi Maya, I'm sorry your blender arrived cracked. A full refund is on its way and usually lands within three working days.",
  },
  {
    id: "tag-billing",
    title: "Tag 14 tickets as Billing",
    agent: "Triage agent",
    type: "Triage",
    risk: "low",
    confidence: 0.97,
    createdAt: NOW - 6 * 60_000,
    reasoning: "All fourteen mention invoices or charges.",
  },
  {
    id: "bump-stripe",
    title: "Bump @stripe/stripe-js to 4.2.1",
    agent: "Coder",
    type: "Code change",
    risk: "low",
    confidence: 0.95,
    createdAt: NOW - 4 * 60_000,
    reasoning: "Patch release; the changelog only fixes the payment element focus ring.",
    files: [
      {
        path: "package.json",
        added: 1,
        removed: 1,
        start: 24,
        diff: '-    "@stripe/stripe-js": "4.1.0",\n+    "@stripe/stripe-js": "4.2.1",',
      },
    ],
  },
  {
    id: "release-notes",
    title: "Post release notes to #announcements",
    agent: "Writer",
    type: "Slack message",
    risk: "low",
    confidence: 0.91,
    createdAt: NOW - 2 * 60_000,
    reasoning: "Uses the same template as the last three releases.",
    bodyLabel: "Message",
    body: "Release 4.11 is out: webhook retries, faster cold starts, and the new review center in the sidebar.",
  },
];

const RESTART_MS = 9_000;
const LOOP_MS = 26_000;
const REASONS = ["Incorrect", "Too risky", "Not allowed", "Other"];
const LIABILITY =
  "Each party's total liability under this Agreement is limited to the fees paid in the 12 months before the claim, except for breaches of confidentiality, gross negligence and indemnity obligations.";
const DRAFTS = ["1 months", " months", "2 months", "24 months"].map((replacement) =>
  LIABILITY.replace("12 months", replacement),
);

type Step = [number, (handle: ReviewCenterHandle, add: () => void) => void];

const STEPS: Step[] = [
  [0.9, (handle) => handle.peek(0)],
  [3.2, (handle) => handle.peek(1)],
  [4.4, (handle) => handle.peek(null)],
  [4.6, (handle) => handle.reject()],
  [5.3, (handle) => handle.reject("Too risky")],
  [6.3, (handle) => handle.peek(0)],
  [
    7.6,
    (handle) => {
      handle.peek(null);
      handle.edit();
    },
  ],
  [7.9, (_handle, add) => add()],
  [8.3, (handle) => handle.setDraft(DRAFTS[0]!)],
  [8.47, (handle) => handle.setDraft(DRAFTS[1]!)],
  [8.64, (handle) => handle.setDraft(DRAFTS[2]!)],
  [8.81, (handle) => handle.setDraft(DRAFTS[3]!)],
  [9.6, (handle) => handle.save()],
  [10.8, (handle) => handle.peek(0)],
  [
    12,
    (handle) => {
      handle.peek(null);
      handle.reject();
    },
  ],
  [12.7, (handle) => handle.reject("Not allowed")],
  [13.9, (handle) => handle.peek(0)],
  [
    15.3,
    (handle) => {
      handle.peek(null);
      handle.skip();
    },
  ],
  [16.4, (handle) => handle.peek(0)],
  [
    17.8,
    (handle) => {
      handle.peek(null);
      handle.approve();
    },
  ],
  [18.9, (handle) => handle.approve()],
  [19.8, (handle) => handle.approve()],
  [20.6, (handle) => handle.approve()],
  [21.4, (handle) => handle.approve()],
  [22.3, (handle) => handle.approve()],
];

@Component({
  selector: "dz-page",
  imports: [ReviewCenter, ModelMark],
  template: `
    <div class="rvc-demo" (pointerdown)="stop($event)" (keydown)="stop($event)">
      @if (alive()) {
        <dz-review-center
          #center="dzReviewCenter"
          [items]="items()"
          [reviewed]="24"
          [reasons]="reasons"
          [now]="nowValue"
        />
      }
    </div>
    <ng-template #openai><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #claude><dz-model-mark vendor="claude" /></ng-template>
    <ng-template #gemini><dz-model-mark vendor="gemini" /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  private readonly seed = this.bare ? NOW : Date.now();
  protected readonly nowValue = this.bare ? NOW : undefined;
  protected readonly reasons = REASONS;
  protected readonly alive = signal(true);
  private readonly baseItems = signal<ReviewItem[]>([]);
  private readonly openai = viewChild<TemplateRef<unknown>>("openai");
  private readonly claude = viewChild<TemplateRef<unknown>>("claude");
  private readonly gemini = viewChild<TemplateRef<unknown>>("gemini");
  private readonly center = viewChild(ReviewCenter);
  private timerIds: number[] = [];
  private restartTimer: number | undefined;
  private stopped = false;

  protected readonly items = computed<ReviewItem[]>(() =>
    this.baseItems().map((item) => ({ ...item, icon: this.iconFor(item.id) })),
  );

  constructor() {
    this.baseItems.set(this.buildItems(this.seed));
    if (!this.bare) this.schedule();
  }

  ngOnDestroy(): void {
    this.clear();
    if (this.restartTimer !== undefined) window.clearTimeout(this.restartTimer);
  }

  protected stop(event: Event): void {
    if (this.bare || !event.isTrusted) return;
    this.stopped = true;
    this.clear();
    if (this.restartTimer !== undefined) window.clearTimeout(this.restartTimer);
    this.restartTimer = window.setTimeout(() => {
      this.reset();
      this.stopped = false;
      this.schedule();
    }, RESTART_MS);
  }

  private iconFor(id: string): TemplateRef<unknown> | undefined {
    if (id === "merge-511" || id === "bump-stripe" || id === "release-notes") return this.openai();
    if (id === "invoice") return this.gemini();
    return this.claude();
  }

  private buildItems(at: number): ReviewItem[] {
    const shift = at - NOW;
    return ITEMS.map((item) => ({ ...item, createdAt: item.createdAt + shift }));
  }

  private buildInvoice(at: number): ReviewItem {
    return {
      id: "invoice",
      title: "Pay INV-2207 from Acme Logistics",
      agent: "Finance agent",
      model: "Gemini 3.8 Pro",
      type: "Invoice",
      risk: "high",
      confidence: 0.55,
      createdAt: at,
      reasoning:
        "Amount and line items match PO-118. The bank details differ from the last six payments to Acme.",
      fields: [
        { label: "Amount", value: "$12,480.00" },
        { label: "Due", value: "Oct 24" },
        {
          label: "IBAN",
          value: [
            {
              text: "DE89 •••• 3000",
              note: "New IBAN – changed by email two days ago. Confirm it by phone before paying.",
              source: "Email from billing@acme-logistics.co",
            },
          ],
        },
      ],
      sources: ["INV-2207.pdf", "PO-118", "Vendor email"],
    };
  }

  private append(): void {
    const invoice = this.buildInvoice(Date.now());
    this.baseItems.update((previous) =>
      previous.some((item) => item.id === invoice.id) ? previous : [...previous, invoice],
    );
  }

  private remount(): void {
    this.alive.set(false);
    window.setTimeout(() => this.alive.set(true), 0);
  }

  private reset(): void {
    this.baseItems.set(this.buildItems(Date.now()));
    this.remount();
  }

  private clear(): void {
    for (const id of this.timerIds) window.clearTimeout(id);
    this.timerIds = [];
  }

  private schedule(): void {
    this.clear();
    for (const [at, run] of STEPS) {
      this.timerIds.push(
        window.setTimeout(() => {
          if (this.stopped) return;
          const handle = this.center();
          if (handle) run(handle, () => this.append());
        }, at * 1000),
      );
    }
    this.timerIds.push(
      window.setTimeout(() => {
        if (this.stopped) return;
        this.reset();
        this.schedule();
      }, LOOP_MS),
    );
  }
}
