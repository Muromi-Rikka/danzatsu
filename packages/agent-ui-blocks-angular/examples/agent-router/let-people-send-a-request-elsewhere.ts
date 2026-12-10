import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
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

const INITIAL: RouterRequest[] = [
  {
    id: "r1",
    title: "Refund for order #4821",
    from: "maria@northwind.io",
    channel: "email",
    preview: "I was charged twice for the same order – can you refund one?",
    status: "routed",
    to: "billing",
    confidence: 0.94,
    scores: { billing: 0.94, tech: 0.12, sales: 0.04 },
    reason: "A double charge – billing owns refunds.",
  },
  {
    id: "r2",
    title: "Pricing for 300 seats",
    from: "Acme · Ticket",
    channel: "ticket",
    preview: "We'd like an offer for 300 seats with SSO and yearly billing.",
    status: "routed",
    to: "sales",
    confidence: 0.92,
    scores: { sales: 0.92, billing: 0.31, tech: 0.07 },
    reason: "A large seat count and a request for an offer – sales.",
    tags: ["Enterprise", "SSO"],
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentRouter],
  template: `
    <div style="display: grid; gap: 10px">
      <dz-agent-router
        title="Support inbox"
        [router]="router"
        [agents]="agents"
        [requests]="requests()"
        (onReroute)="reroute($event)"
      />
      <p style="margin: 0px">Open a request, then pick another agent to send it elsewhere.</p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly router = ROUTER;
  protected readonly agents = AGENTS;
  protected readonly requests = signal<RouterRequest[]>(INITIAL);

  protected reroute(event: { request: RouterRequest; agentId: string }): void {
    this.requests.update((list) =>
      list.map((item) =>
        item.id === event.request.id
          ? {
              ...item,
              to: event.agentId,
              status: event.agentId === "human" ? "escalated" : "routed",
              confidence: undefined,
              reason: "Moved here by hand.",
            }
          : item,
      ),
    );
  }
}
