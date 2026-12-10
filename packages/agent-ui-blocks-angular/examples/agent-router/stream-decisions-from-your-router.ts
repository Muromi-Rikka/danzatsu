import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { AgentRouter } from "@danzatsu/agent-ui-blocks-angular/agent-router";
import type { RouterAgent, RouterRequest } from "@danzatsu/agent-ui-blocks-angular/agent-router";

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
  {
    id: "lead",
    name: "Support lead",
    model: "Human",
    human: true,
    status: "idle",
    activity: "Nothing needs you",
  },
];

const REQUEST: RouterRequest = {
  id: "r1",
  title: "Refund for order #4821",
  from: "maria@northwind.io",
  channel: "email",
  preview: "I was charged twice for the same order – can you refund one?",
  status: "new",
  scores: { billing: 0.94, tech: 0.12, sales: 0.04 },
  reason: "A double charge – billing owns refunds.",
};

const SECOND: RouterRequest = {
  id: "r2",
  title: "API returns 502",
  from: "Bolt · Ticket",
  channel: "ticket",
  preview: "Our webhook calls fail with 502 since this morning.",
  status: "routed",
  to: "tech",
  confidence: 0.88,
  scores: { tech: 0.88, billing: 0.03 },
  reason: "A 502 from the API – tech support.",
};

@Component({
  selector: "dz-example",
  imports: [AgentRouter],
  template: `
    <div style="display: grid; gap: 10px">
      <dz-agent-router
        title="Support inbox"
        [router]="router()"
        [agents]="agents"
        [requests]="requests()"
        [status]="first().status"
      />
      <p style="margin: 0px">{{ note() }}</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly agents = AGENTS;
  protected readonly stage = signal(0);

  protected readonly first = computed<RouterRequest>(() =>
    this.stage() === 0
      ? REQUEST
      : this.stage() === 1
        ? { ...REQUEST, status: "routing" }
        : { ...REQUEST, status: "routed", to: "billing", confidence: 0.94 },
  );
  protected readonly requests = computed(() => {
    const list: RouterRequest[] = [this.first()];
    if (this.stage() >= 3) list.unshift(SECOND);
    return list;
  });
  protected readonly router = computed<RouterAgent>(() => ({
    ...ROUTER,
    status: this.stage() === 1 ? "active" : "idle",
    activity: this.stage() === 1 ? "Reading “Refund for order #4821”" : "Waiting for requests",
  }));
  protected readonly note = computed(() =>
    this.stage() === 0
      ? "A request just came in as new."
      : this.stage() === 1
        ? "The router is reading it and weighing scores."
        : "It is routed to Billing at 0.94 confidence.",
  );

  constructor() {
    effect((onCleanup) => {
      const current = this.stage();
      const timer = window.setTimeout(() => this.stage.set(current === 3 ? 0 : current + 1), 1600);
      onCleanup(() => window.clearTimeout(timer));
    });
  }
}
