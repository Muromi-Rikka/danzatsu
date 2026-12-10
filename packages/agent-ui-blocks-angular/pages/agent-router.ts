import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  effect,
  signal,
  viewChild,
} from "@angular/core";
import { AgentRouter } from "@danzatsu/agent-ui-blocks-angular/agent-router";
import type { RouterAgent, RouterRequest } from "@danzatsu/agent-ui-blocks-angular/agent-router";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

const ROUTER: RouterAgent = {
  id: "router",
  name: "Router",
  model: "GLM-5 Air",
  status: "idle",
  activity: "Waiting for requests",
};

const AGENTS: RouterAgent[] = [
  {
    id: "billing",
    name: "Billing",
    model: "Qwen 4 Pro",
    status: "idle",
    activity: "Waiting for work",
    load: 0.2,
    queue: 1,
    color: "rgba(166, 81, 240, 0.85)",
  },
  {
    id: "tech",
    name: "Tech support",
    model: "GPT-5",
    status: "idle",
    activity: "Waiting for work",
    load: 0.35,
    queue: 2,
    color: "rgba(20, 179, 240, 0.85)",
  },
  {
    id: "sales",
    name: "Sales",
    model: "Gemini 3.8 Flash",
    status: "idle",
    activity: "Waiting for work",
    load: 0.1,
    queue: 0,
    color: "rgba(95, 200, 138, 0.9)",
  },
  { id: "lead", name: "Support lead", human: true },
];

const REQUESTS: RouterRequest[] = [
  {
    id: "r1",
    title: "Refund for order #4821",
    from: "maria@northwind.io",
    channel: "email",
    preview: "I was charged twice for the same order – can you refund one?",
    status: "new",
    scores: { billing: 0.94, tech: 0.12, sales: 0.04 },
    reason: "A double charge – billing owns refunds.",
  },
  {
    id: "r2",
    title: "Invoice address change",
    from: "Kai",
    channel: "chat",
    status: "routed",
    to: "billing",
    confidence: 0.96,
    scores: { billing: 0.96, tech: 0.05, sales: 0.02 },
    reason: "An invoice an address change belongs to – billing.",
    tags: ["Invoice"],
  },
  {
    id: "r3",
    title: "API returns 502",
    from: "Bolt",
    channel: "ticket",
    status: "routed",
    to: "tech",
    confidence: 0.88,
    scores: { billing: 0.03, tech: 0.88, sales: 0.06 },
    reason: "A 502 from the API – tech support.",
    tags: [{ label: "Outage", color: "#f04438" }, "API"],
  },
];

const BASE_AGENTS: RouterAgent[] = [
  {
    id: "billing",
    name: "Billing",
    model: "Qwen 4 Pro",
    status: "idle",
    activity: "Waiting for work",
    load: 0.2,
    queue: 1,
    color: "rgba(166, 81, 240, 0.85)",
  },
  {
    id: "tech",
    name: "Tech support",
    model: "GPT-5",
    status: "idle",
    activity: "Waiting for work",
    load: 0.35,
    queue: 2,
    color: "rgba(20, 179, 240, 0.85)",
  },
  {
    id: "sales",
    name: "Sales",
    model: "Gemini 3.8 Flash",
    status: "idle",
    activity: "Waiting for work",
    load: 0.1,
    queue: 0,
    color: "rgba(95, 200, 138, 0.9)",
  },
  {
    id: "lead",
    name: "Support lead",
    model: "Human",
    human: true,
    status: "idle",
    activity: "Nothing needs you",
    load: 0,
    queue: 0,
    color: "var(--ui-artrc-orange)",
  },
];

type InboxRequest = Omit<RouterRequest, "status">;

const INBOX: InboxRequest[] = [
  {
    id: "r1",
    title: "Refund for order #4821",
    from: "maria@northwind.io",
    channel: "email",
    preview: "I was charged twice for the same order – can you refund one?",
    to: "billing",
    confidence: 0.94,
    scores: { billing: 0.94, tech: 0.12, sales: 0.08, human: 0.05 },
    reason: "Mentions a double charge and an order number – a billing case.",
    working: "Refunding order #4821",
    tags: ["Refund"],
  },
  {
    id: "r2",
    title: "Can't log in after reset",
    from: "Jonas · Chat",
    channel: "chat",
    preview: "The reset link opens, but the new password never works.",
    to: "tech",
    confidence: 0.9,
    scores: { tech: 0.9, billing: 0.06, sales: 0.03, human: 0.08 },
    reason: "Login and password reset – the tech agent has the auth tools.",
    working: "Checking the reset token",
    tags: ["Auth", { label: "Urgent", color: "#f04438" }],
  },
  {
    id: "r3",
    title: "Pricing for 300 seats",
    from: "Acme · Ticket",
    channel: "ticket",
    preview: "We'd like an offer for 300 seats with SSO and yearly billing.",
    to: "sales",
    confidence: 0.92,
    scores: { sales: 0.92, billing: 0.31, tech: 0.07, human: 0.1 },
    reason: "A large seat count and a request for an offer – sales.",
    working: "Drafting an offer for Acme",
    tags: [{ label: "Enterprise", color: "var(--artr-violet)" }, "SSO"],
  },
  {
    id: "r4",
    title: "Delete all my data",
    from: "lena@fastmail.com",
    channel: "email",
    preview: "Under GDPR, please delete my account and every record you hold.",
    to: "human",
    confidence: 0.48,
    scores: { human: 0.48, tech: 0.41, billing: 0.22, sales: 0.02 },
    reason:
      "A legal request with a deadline – too unsure to hand to an agent, so a person decides.",
    working: "Review a GDPR deletion request",
    tags: ["GDPR"],
  },
];

const HISTORY: RouterRequest[] = [
  {
    id: "e2",
    title: "Invoice address change",
    from: "Kai · Chat",
    channel: "chat",
    preview: "Please put our new office on future invoices.",
    status: "routed",
    to: "billing",
    confidence: 0.96,
    scores: { billing: 0.96, sales: 0.1 },
    reason: "Invoices – billing.",
    tags: ["Invoice"],
  },
  {
    id: "e1",
    title: "API returns 502",
    from: "Bolt · Ticket",
    channel: "ticket",
    preview: "Our webhook calls fail with 502 since this morning.",
    status: "routed",
    to: "tech",
    confidence: 0.88,
    scores: { tech: 0.88, billing: 0.04 },
    reason: "An API error – tech support.",
    tags: [{ label: "Outage", color: "#f04438" }, "API"],
  },
];

const STAGES = [
  ["new", 900],
  ["routing", 1700],
  ["routed", 2600],
] as const;

interface Beat {
  i: number;
  s: number;
}

function inboxView(
  frame: Beat,
  moved: Record<string, string>,
  logo: (id: string) => TemplateRef<unknown> | undefined,
): { model: RouterAgent; team: RouterAgent[]; queue: RouterRequest[] } {
  const list: RouterRequest[] = [];
  for (let index = 0; index <= frame.i; index += 1) {
    const request = INBOX[index];
    if (!request) continue;
    const stage: RouterRequest["status"] =
      index < frame.i ? "routed" : (STAGES[frame.s] ?? STAGES[0])[0];
    const to = moved[request.id] ?? request.to;
    const manual = Boolean(moved[request.id]);
    const status: RouterRequest["status"] =
      stage === "routed" ? (to === "human" ? "escalated" : "routed") : stage;
    list.unshift(
      Object.assign({}, request, {
        status,
        to: stage === "routed" ? to : undefined,
        confidence: stage === "new" || manual ? undefined : request.confidence,
        scores: stage === "routed" ? request.scores : undefined,
        reason: manual ? "Moved here by hand." : request.reason,
      }),
    );
  }
  const incoming = frame.s === STAGES.length - 1 ? INBOX[frame.i + 1] : undefined;
  if (incoming) {
    list.unshift(
      Object.assign({}, incoming, {
        status: "new" as const,
        to: undefined,
        confidence: undefined,
        scores: undefined,
      }),
    );
  }
  for (const request of HISTORY) {
    const to = moved[request.id];
    list.push(
      to
        ? Object.assign({}, request, {
            to,
            confidence: undefined,
            reason: "Moved here by hand.",
            status: to === "human" ? "escalated" : "routed",
          })
        : request,
    );
  }
  const firstRouted = list.find((item) => item.status === "routed" || item.status === "escalated");
  const routing = list.find((item) => item.status === "routing");
  const team = BASE_AGENTS.map((agent) => {
    const queued = list.filter(
      (item) => item.to === agent.id && item.status !== "new" && item.status !== "routing",
    );
    const busy =
      firstRouted && firstRouted.to === agent.id && INBOX.some((item) => item.id === firstRouted.id)
        ? firstRouted
        : undefined;
    const shaped = busy
      ? Object.assign({}, agent, {
          status: agent.id === "lead" ? "waiting" : "active",
          activity: busy.working ?? busy.reason,
          load: Math.min(1, (agent.load ?? 0) + 0.25),
          queue: (agent.queue ?? 0) + queued.length,
        })
      : Object.assign({}, agent, {
          queue:
            (agent.queue ?? 0) +
            Math.max(0, queued.length - (agent.id === "tech" || agent.id === "billing" ? 1 : 0)),
        });
    return Object.assign({}, shaped, { logo: logo(agent.id) });
  });
  const model: RouterAgent = Object.assign({}, ROUTER, {
    status: routing ? "active" : "idle",
    activity: routing ? `Reading “${routing.title}”` : "Waiting for requests",
    logo: logo("glm"),
  });
  return { model, team, queue: list };
}

@Component({
  selector: "dz-page",
  imports: [AgentRouter, ModelMark],
  template: `
    <div
      class="artr-demo"
      (pointerdown)="stopped.set(true)"
      (pointercancel)="stopped.set(true)"
      (keydown)="stopped.set(true)"
    >
      <dz-agent-router
        title="Support inbox"
        [router]="shown().model"
        [agents]="shown().team"
        [requests]="shown().queue"
        (onReroute)="reroute($event)"
      />
    </div>
    <ng-template #glm><dz-model-mark vendor="glm" /></ng-template>
    <ng-template #qwen><dz-model-mark vendor="qwen" /></ng-template>
    <ng-template #openai><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #gemini><dz-model-mark vendor="gemini" /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly stopped = signal(false);
  protected readonly frame = signal<Beat>({ i: -1, s: 2 });
  protected readonly moved = signal<Record<string, string>>({});

  private readonly glm = viewChild<TemplateRef<unknown>>("glm");
  private readonly qwen = viewChild<TemplateRef<unknown>>("qwen");
  private readonly openai = viewChild<TemplateRef<unknown>>("openai");
  private readonly gemini = viewChild<TemplateRef<unknown>>("gemini");

  protected readonly shown = computed(() => {
    const frame = this.frame();
    if (frame.i < 0) {
      return {
        model: Object.assign({}, ROUTER, { logo: this.markFor("glm") }),
        team: AGENTS.map((agent) => Object.assign({}, agent, { logo: this.markFor(agent.id) })),
        queue: REQUESTS,
      };
    }
    return inboxView(frame, this.moved(), (id) => this.markFor(id));
  });

  constructor() {
    effect((onCleanup) => {
      if (this.stopped()) return;
      if (new URLSearchParams(location.search).get("bare") === "1") return;
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
        this.frame.set({ i: INBOX.length - 1, s: STAGES.length - 1 });
        return;
      }
      const current = this.frame();
      const last = current.i === INBOX.length - 1 && current.s === STAGES.length - 1;
      const delay = current.i < 0 ? 1200 : last ? 4200 : (STAGES[current.s]?.[1] ?? 0);
      const timer = window.setTimeout(() => {
        if (this.stopped()) return;
        if (last) {
          this.frame.set({ i: -1, s: 2 });
          this.moved.set({});
        } else if (current.s === STAGES.length - 1) {
          this.frame.set({ i: current.i + 1, s: 0 });
        } else {
          this.frame.set({ i: current.i, s: current.s + 1 });
        }
      }, delay);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected reroute(event: { request: RouterRequest; agentId: string }): void {
    this.moved.update((value) => Object.assign({}, value, { [event.request.id]: event.agentId }));
  }

  private markFor(id: string): TemplateRef<unknown> | undefined {
    const marks: Record<string, TemplateRef<unknown> | undefined> = {
      glm: this.glm(),
      qwen: this.qwen(),
      openai: this.openai(),
      gemini: this.gemini(),
    };
    return marks[id];
  }
}
