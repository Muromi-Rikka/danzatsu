import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AgentRouter, type RouterAgent, type RouterRequest } from "./agent-router";

const router: RouterAgent = {
  id: "router",
  name: "Router",
  model: "Claude Haiku",
  status: "idle",
  activity: "Waiting for requests",
};

const agents: RouterAgent[] = [
  {
    id: "billing",
    name: "Billing",
    model: "Claude Sonnet",
    status: "idle",
    activity: "Waiting for work",
    load: 0.2,
    queue: 1,
  },
  {
    id: "tech",
    name: "Tech support",
    model: "GPT-5",
    status: "idle",
    activity: "Waiting for work",
    load: 0.3,
    queue: 1,
  },
  { id: "lead", name: "Support lead", human: true },
];

const requests: RouterRequest[] = [
  {
    id: "r1",
    title: "Refund for order #4821",
    from: "maria@northwind.io",
    channel: "email",
    preview: "I was charged twice",
    status: "routed",
    to: "billing",
    confidence: 0.94,
    scores: { billing: 0.94, tech: 0.12 },
    reason: "A double charge – billing.",
    tags: ["billing"],
  },
  {
    id: "r2",
    title: "Login loop",
    from: "sam@northwind.io",
    status: "escalated",
    to: "lead",
    confidence: 0.42,
  },
];

interface Inputs {
  router?: RouterAgent;
  agents?: RouterAgent[];
  requests?: RouterRequest[];
  layout?: "lanes" | "columns";
  title?: string;
  max?: number;
}

function mount(inputs: Inputs = {}) {
  const fixture = TestBed.createComponent(AgentRouter);
  fixture.componentRef.setInput("router", inputs.router ?? router);
  fixture.componentRef.setInput("agents", inputs.agents ?? agents);
  fixture.componentRef.setInput("requests", inputs.requests ?? requests);
  if (inputs.layout) fixture.componentRef.setInput("layout", inputs.layout);
  if (inputs.title !== undefined) fixture.componentRef.setInput("title", inputs.title);
  if (inputs.max !== undefined) fixture.componentRef.setInput("max", inputs.max);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentRouter>): HTMLElement {
  return fixture.nativeElement.querySelector(".ui-artrc");
}

function card(fixture: ComponentFixture<AgentRouter>, label: RegExp | string): HTMLElement | null {
  return (
    [...root(fixture).querySelectorAll<HTMLElement>(".ui-artrc__node")].find((node) =>
      (node.getAttribute("aria-label") ?? "").match(
        label instanceof RegExp ? label : new RegExp(label),
      ),
    ) ?? null
  );
}

describe("AgentRouter", () => {
  it("renders the expected markup", () => {
    const fixture = mount({ title: "Support inbox" });
    const rootElement = root(fixture);
    expect(rootElement).not.toBeNull();
    expect(rootElement.getAttribute("aria-label")).toBe("Support inbox");
    expect(rootElement.querySelector(".ui-artrc__bar .ui-artrc__title")?.textContent).toContain(
      "Support inbox",
    );
    expect(rootElement.querySelector(".ui-artrc__map")?.getAttribute("data-layout")).toBe("lanes");
    expect(rootElement.querySelector(".ui-artrc__slot .ui-artrc__node")).not.toBeNull();
    expect(
      rootElement.querySelector(".ui-artrc__col[data-col='hub'] .ui-artrc__node"),
    ).not.toBeNull();
    const row = rootElement.querySelector(".ui-artrc__row");
    expect(row?.getAttribute("style")).toContain("--ui-artrc-n");
    expect(rootElement.querySelectorAll(".ui-artrc__lane")).toHaveLength(2);
    expect(rootElement.querySelector(".ui-artrc__sr")?.getAttribute("aria-live")).toBe("polite");
  });

  it("labels the request, the router and every agent", () => {
    const fixture = mount({ title: "Support inbox" });
    expect(
      card(
        fixture,
        "Refund for order #4821, from maria@northwind.io: Routed, to Billing, 94% sure",
      ),
    ).not.toBeNull();
    expect(card(fixture, "Router, Claude Haiku: Idle, Waiting for requests")).not.toBeNull();
    expect(card(fixture, "Billing, Claude Sonnet: Idle, Waiting for work")).not.toBeNull();
    expect(card(fixture, "Tech support, GPT-5: Idle, Waiting for work")).not.toBeNull();
    expect(root(fixture).querySelector(".ui-artrc__human")?.getAttribute("title")).toBe(
      "Support lead",
    );
  });

  it("drops a routed request into the agent queue", () => {
    const fixture = mount();
    const rootElement = root(fixture);
    const billing = rootElement.querySelector('[aria-label="Billing\'s task queue"]');
    expect(billing?.textContent).toContain("Refund for order #4821");
    const tech = rootElement.querySelector('[aria-label="Tech support\'s task queue"]');
    expect(tech?.textContent).toContain("No tasks yet");
    expect(rootElement.querySelector(".ui-artrc__inbox-empty")).not.toBeNull();
    expect(rootElement.querySelector(".ui-artrc__mail .ui-artrc__mail-tags")).not.toBeNull();
  });

  it("maps request states onto node states", () => {
    const fixture = mount({ requests: [{ id: "n1", title: "New one", status: "new" }] });
    const requestNode = () => root(fixture).querySelector(".ui-artrc__slot .ui-artrc__node");
    expect(requestNode()?.getAttribute("data-status")).toBe("idle");
    expect(root(fixture).querySelector(".ui-artrc__status")?.getAttribute("data-status")).toBe(
      "new",
    );

    fixture.componentRef.setInput("requests", [{ id: "n1", title: "New one", status: "routing" }]);
    fixture.detectChanges();
    expect(requestNode()?.getAttribute("data-status")).toBe("active");
    expect(root(fixture).querySelector(".ui-artrc__sum .ui-artrc__sum-run")?.textContent).toContain(
      "1 routing",
    );

    fixture.componentRef.setInput("requests", [
      { id: "n1", title: "New one", status: "escalated", to: "lead" },
    ]);
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-artrc__sum-wait")?.textContent).toContain("1 need you");
  });

  it("runs the light into the router and lights its card", async () => {
    const fixture = mount({ requests: [{ id: "n1", title: "New one", status: "new" }] });
    expect(root(fixture).querySelector(".ui-artrc__light")).toBeNull();
    fixture.componentRef.setInput("requests", [{ id: "n1", title: "New one", status: "routing" }]);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root(fixture).querySelector(".ui-artrc__light")).not.toBeNull();
    });
    expect(
      root(fixture).querySelector(".ui-artrc__col[data-col='hub'] .ui-artrc__got"),
    ).not.toBeNull();
    expect(
      root(fixture)
        .querySelector(".ui-artrc__col[data-col='hub'] .ui-artrc__node")
        ?.hasAttribute("data-rest"),
    ).toBe(false);
  });

  it("opens the request with every score and reroutes it", async () => {
    const user = userEvent.setup();
    const onReroute = vi.fn();
    const onSelect = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onReroute.subscribe((event) =>
      onReroute(event.request, event.agentId),
    );
    fixture.componentInstance.onSelect.subscribe(onSelect);
    await user.click(card(fixture, /^Refund for order #4821/)!);
    fixture.detectChanges();
    const panel = root(fixture).querySelector(".ui-artrc__panel");
    expect(panel?.textContent).toContain("A double charge – billing.");
    expect(panel?.querySelector(".ui-artrc__score[data-to]")?.textContent).toContain("Billing");
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "r1" }));
    const target = panel?.querySelector<HTMLButtonElement>(
      'button[aria-label="Send Refund for order #4821 to Tech support"]',
    );
    await user.click(target!);
    expect(onReroute).toHaveBeenCalledWith(expect.objectContaining({ id: "r1" }), "tech");
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-artrc__panel")).toBeNull();
  });

  it("walks the map with the arrow keys and closes with Escape", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    await user.tab();
    expect(root(fixture).querySelector(".ui-artrc__slot .ui-artrc__node")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(
      root(fixture).querySelector(".ui-artrc__col[data-col='hub'] .ui-artrc__node"),
    ).toHaveFocus();
    await user.keyboard("{End}");
    fixture.detectChanges();
    expect(
      root(fixture).querySelectorAll(".ui-artrc__lane")[1]?.querySelector(".ui-artrc__node"),
    ).toHaveFocus();
    await user.keyboard("{Home}");
    fixture.detectChanges();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    const panel = () => root(fixture).querySelector(".ui-artrc__panel");
    expect(panel()?.getAttribute("role")).toBe("dialog");
    expect(panel()?.getAttribute("aria-label")).toBe("Refund for order #4821");
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(panel()).toBeNull();
    expect(root(fixture).querySelector(".ui-artrc__slot .ui-artrc__node")).toHaveFocus();
  });

  it("keeps one agent's requests clear when you look at it", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const billing = card(fixture, /^Billing/)!;
    await user.click(billing);
    fixture.detectChanges();
    expect(billing).toHaveAttribute("aria-pressed", "true");
    expect(billing).toHaveAttribute("data-open");
    expect(card(fixture, /^Tech support/)!.hasAttribute("data-dim")).toBe(true);
    expect(billing.hasAttribute("data-dim")).toBe(false);
    await user.keyboard("{Escape}");
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(billing).toHaveAttribute("aria-pressed", "false");
    });
  });

  it("marks failed agents and empty maps", () => {
    const fixture = mount({
      agents: [{ id: "x", name: "Broken", status: "failed" }],
      requests: [{ id: "n1", title: "New one", status: "routing" }],
    });
    expect(
      root(fixture)
        .querySelector(".ui-artrc__node[data-kind='agent']")
        ?.getAttribute("data-status"),
    ).toBe("failed");
    expect(root(fixture).querySelector(".ui-artrc__status[data-status='failed']")).not.toBeNull();
    fixture.componentRef.setInput("agents", agents);
    fixture.componentRef.setInput("requests", []);
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-artrc__slot-empty")).not.toBeNull();
    fixture.componentRef.setInput("layout", "columns");
    fixture.detectChanges();
    expect(
      root(fixture).querySelector(".ui-artrc__col[data-col='in'] .ui-artrc__empty"),
    ).not.toBeNull();
    expect(root(fixture).querySelector(".ui-artrc__col[data-col='out']")).not.toBeNull();
  });

  it("sets the agent color and the queue size on the grid", () => {
    const fixture = mount({
      agents: [{ id: "billing", name: "Billing", color: "#ff0000", queue: 3 }],
      requests,
    });
    const agent = root(fixture).querySelector<HTMLElement>(".ui-artrc__node[data-kind='agent']")!;
    expect(agent.style.getPropertyValue("--ui-artrc-c")).toBe("#ff0000");
    expect(root(fixture).querySelector(".ui-artrc__row .ui-artrc__num")?.textContent).toContain(
      "3 in queue",
    );
    expect(root(fixture).querySelector(".ui-artrc__row")?.getAttribute("style")).toContain(
      "--ui-artrc-n",
    );
  });

  it("reports how many requests are routed", () => {
    const fixture = mount({ title: "Support inbox" });
    expect(root(fixture).querySelector(".ui-artrc__sum")?.textContent).toContain("1 routed");
    fixture.componentRef.setInput("requests", []);
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-artrc__sum")?.textContent).toBe("");
  });

  it("measures the connectors in layout pixels inside a scaled preview", () => {
    class FakeResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    const box = (width: number, height: number): DOMRect =>
      ({ x: 0, y: 0, left: 0, top: 0, right: width, bottom: height, width, height }) as DOMRect;
    const rectOf = (element: Element): DOMRect => {
      if (element.classList.contains("ui-artrc__map")) return box(400, 430);
      const kind = element.getAttribute("data-kind");
      const label = element.getAttribute("aria-label") ?? "";
      const entry =
        kind === "request"
          ? [100, 0, 200, 100]
          : kind === "router"
            ? [100, 150, 200, 100]
            : label.startsWith("Billing")
              ? [0, 300, 200, 100]
              : label.startsWith("Tech support")
                ? [200, 300, 200, 100]
                : null;
      if (!entry) return box(0, 0);
      const [left, top, width, height] = entry as [number, number, number, number];
      return {
        x: left,
        y: top,
        left,
        top,
        right: left + width,
        bottom: top + height,
        width,
        height,
      } as DOMRect;
    };
    const rectSpy = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: Element) {
        return rectOf(this);
      });
    const widthSpy = vi
      .spyOn(HTMLElement.prototype, "offsetWidth", "get")
      .mockImplementation(function (this: HTMLElement) {
        return this.classList.contains("ui-artrc__map") ? 800 : 0;
      });
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    try {
      const fixture = mount({ title: "Support inbox" });
      const lines = root(fixture).querySelector<SVGSVGElement>(".ui-artrc__links");
      expect(lines?.getAttribute("width")).toBe("800");
      const paths = [...root(fixture).querySelectorAll(".ui-artrc__link")].map((path) =>
        path.getAttribute("d"),
      );
      expect(paths[0]).toContain("M 400 200V 300");
      expect(paths.some((path) => path?.includes("M 400 500V 512"))).toBe(true);
    } finally {
      rectSpy.mockRestore();
      widthSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
