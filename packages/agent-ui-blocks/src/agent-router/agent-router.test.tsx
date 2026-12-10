import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AgentRouter, type RouterAgent, type RouterRequest } from ".";

const sizedRect = (left: number, top: number, width: number, height: number): DOMRect =>
  new DOMRect(left, top, width, height);

const rectOf = (element: Element): DOMRect => {
  if (element.classList.contains("ui-artrc__map")) return sizedRect(0, 0, 400, 430);
  const kind = element.getAttribute("data-kind");
  const label = element.getAttribute("aria-label") ?? "";
  const entry: readonly [number, number, number, number] | null =
    kind === "request"
      ? [100, 0, 200, 100]
      : kind === "router"
        ? [100, 150, 200, 100]
        : label.startsWith("Billing")
          ? [0, 300, 200, 100]
          : label.startsWith("Tech support")
            ? [200, 300, 200, 100]
            : null;
  if (!entry) return sizedRect(0, 0, 0, 0);
  const [left, top, width, height] = entry;
  return sizedRect(left, top, width, height);
};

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

const card = (container: HTMLElement, label: RegExp | string) =>
  [...container.querySelectorAll<HTMLElement>(".ui-artrc__node")].find((node) =>
    (node.getAttribute("aria-label") ?? "").match(
      label instanceof RegExp ? label : new RegExp(label),
    ),
  ) ?? null;

describe("AgentRouter", () => {
  it("renders the expected markup", () => {
    const { container } = render(
      <AgentRouter router={router} agents={agents} requests={requests} title="Support inbox" />,
    );
    const root = container.querySelector(".ui-artrc");
    expect(root).not.toBeNull();
    expect(root).toHaveAttribute("aria-label", "Support inbox");
    expect(container.querySelector(".ui-artrc__bar .ui-artrc__title")).toHaveTextContent(
      "Support inbox",
    );
    expect(container.querySelector(".ui-artrc__map")).toHaveAttribute("data-layout", "lanes");
    expect(container.querySelector(".ui-artrc__slot .ui-artrc__node")).toBeTruthy();
    expect(container.querySelector(".ui-artrc__col[data-col='hub'] .ui-artrc__node")).toBeTruthy();
    const row = container.querySelector(".ui-artrc__row");
    expect(row?.getAttribute("style")).toContain("--ui-artrc-n");
    expect(container.querySelectorAll(".ui-artrc__lane")).toHaveLength(2);
    expect(container.querySelector(".ui-artrc__sr")).toHaveAttribute("aria-live", "polite");
  });

  it("labels the request, the router and every agent", () => {
    const { container } = render(
      <AgentRouter router={router} agents={agents} requests={requests} title="Support inbox" />,
    );
    expect(
      card(
        container,
        "Refund for order #4821, from maria@northwind.io: Routed, to Billing, 94% sure",
      ),
    ).toBeTruthy();
    expect(card(container, "Router, Claude Haiku: Idle, Waiting for requests")).toBeTruthy();
    expect(card(container, "Billing, Claude Sonnet: Idle, Waiting for work")).toBeTruthy();
    expect(card(container, "Tech support, GPT-5: Idle, Waiting for work")).toBeTruthy();
    expect(container.querySelector(".ui-artrc__human")).toHaveAttribute("title", "Support lead");
  });

  it("drops a routed request into the agent queue", () => {
    const { container } = render(
      <AgentRouter router={router} agents={agents} requests={requests} />,
    );
    const billing = container.querySelector('[aria-label="Billing\'s task queue"]');
    expect(billing).toHaveTextContent("Refund for order #4821");
    const tech = container.querySelector('[aria-label="Tech support\'s task queue"]');
    expect(tech).toHaveTextContent("No tasks yet");
    expect(container.querySelector(".ui-artrc__inbox-empty")).toBeTruthy();
    expect(container.querySelector(".ui-artrc__mail .ui-artrc__mail-tags")).toBeTruthy();
  });

  it("maps request states onto node states", () => {
    const { container, rerender } = render(
      <AgentRouter
        router={router}
        agents={agents}
        requests={[{ id: "n1", title: "New one", status: "new" }]}
      />,
    );
    expect(container.querySelector(".ui-artrc__slot .ui-artrc__node")).toHaveAttribute(
      "data-status",
      "idle",
    );
    expect(container.querySelector(".ui-artrc__status")).toHaveAttribute("data-status", "new");

    rerender(
      <AgentRouter
        router={router}
        agents={agents}
        requests={[{ id: "n1", title: "New one", status: "routing" }]}
      />,
    );
    expect(container.querySelector(".ui-artrc__slot .ui-artrc__node")).toHaveAttribute(
      "data-status",
      "active",
    );
    expect(container.querySelector(".ui-artrc__sum .ui-artrc__sum-run")).toHaveTextContent(
      "1 routing",
    );

    rerender(
      <AgentRouter
        router={router}
        agents={agents}
        requests={[{ id: "n1", title: "New one", status: "escalated", to: "lead" }]}
      />,
    );
    expect(container.querySelector(".ui-artrc__sum-wait")).toHaveTextContent("1 need you");
  });

  it("runs the light into the router and lights its card", async () => {
    const { container, rerender } = render(
      <AgentRouter
        router={router}
        agents={agents}
        requests={[{ id: "n1", title: "New one", status: "new" }]}
      />,
    );
    expect(container.querySelector(".ui-artrc__light")).toBeNull();
    rerender(
      <AgentRouter
        router={router}
        agents={agents}
        requests={[{ id: "n1", title: "New one", status: "routing" }]}
      />,
    );
    await waitFor(() => expect(container.querySelector(".ui-artrc__light")).toBeTruthy());
    expect(container.querySelector(".ui-artrc__col[data-col='hub'] .ui-artrc__got")).toBeTruthy();
    expect(
      container
        .querySelector(".ui-artrc__col[data-col='hub'] .ui-artrc__node")
        ?.hasAttribute("data-rest"),
    ).toBe(false);
  });

  it("opens the request with every score and reroutes it", async () => {
    const user = userEvent.setup();
    const onReroute = vi.fn();
    const onSelect = vi.fn();
    const { container } = render(
      <AgentRouter
        router={router}
        agents={agents}
        requests={requests}
        onReroute={onReroute}
        onSelect={onSelect}
      />,
    );
    await user.click(card(container, /^Refund for order #4821/)!);
    const panel = screen.getByRole("dialog", { hidden: true });
    expect(panel).toHaveTextContent("A double charge – billing.");
    expect(panel.querySelector(".ui-artrc__score[data-to]")).toHaveTextContent("Billing");
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "r1" }));
    fireEvent.click(
      panel.querySelector<HTMLButtonElement>(
        'button[aria-label="Send Refund for order #4821 to Tech support"]',
      )!,
    );
    expect(onReroute).toHaveBeenCalledWith(expect.objectContaining({ id: "r1" }), "tech");
    expect(
      screen.queryByRole("dialog", { name: "Refund for order #4821", hidden: true }),
    ).not.toBeInTheDocument();
  });

  it("walks the map with the arrow keys and closes with Escape", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <AgentRouter router={router} agents={agents} requests={requests} />,
    );
    await user.tab();
    expect(container.querySelector(".ui-artrc__slot .ui-artrc__node")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(container.querySelector(".ui-artrc__col[data-col='hub'] .ui-artrc__node")).toHaveFocus();
    await user.keyboard("{End}");
    expect(
      container.querySelectorAll(".ui-artrc__lane")[1]?.querySelector(".ui-artrc__node"),
    ).toHaveFocus();
    await user.keyboard("{Home}");
    await user.keyboard("{Enter}");
    const panel = () => container.querySelector(".ui-artrc__panel");
    expect(panel()?.getAttribute("role")).toBe("dialog");
    expect(panel()?.getAttribute("aria-label")).toBe("Refund for order #4821");
    await user.keyboard("{Escape}");
    expect(panel()).toBeNull();
    expect(container.querySelector(".ui-artrc__slot .ui-artrc__node")).toHaveFocus();
  });

  it("keeps one agent's requests clear when you look at it", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <AgentRouter router={router} agents={agents} requests={requests} />,
    );
    const billing = card(container, /^Billing/)!;
    await user.click(billing);
    expect(billing).toHaveAttribute("aria-pressed", "true");
    expect(billing).toHaveAttribute("data-open");
    expect(card(container, /^Tech support/)!.hasAttribute("data-dim")).toBe(true);
    expect(billing.hasAttribute("data-dim")).toBe(false);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(billing).toHaveAttribute("aria-pressed", "false"));
  });

  it("marks failed agents and empty maps", () => {
    const { container, rerender } = render(
      <AgentRouter
        router={router}
        agents={[{ id: "x", name: "Broken", status: "failed" }]}
        requests={[{ id: "n1", title: "New one", status: "routing" }]}
      />,
    );
    expect(container.querySelector(".ui-artrc__node[data-kind='agent']")).toHaveAttribute(
      "data-status",
      "failed",
    );
    expect(container.querySelector(".ui-artrc__status[data-status='failed']")).toBeTruthy();
    rerender(<AgentRouter router={router} agents={agents} requests={[]} layout="lanes" />);
    expect(container.querySelector(".ui-artrc__slot-empty")).toBeTruthy();
    rerender(<AgentRouter router={router} agents={agents} requests={[]} layout="columns" />);
    expect(container.querySelector(".ui-artrc__col[data-col='in'] .ui-artrc__empty")).toBeTruthy();
    expect(container.querySelector(".ui-artrc__col[data-col='out']")).toBeTruthy();
  });

  it("sets the agent color and the queue size on the grid", () => {
    const { container } = render(
      <AgentRouter
        router={router}
        agents={[{ id: "billing", name: "Billing", color: "#ff0000", queue: 3 }]}
        requests={requests}
      />,
    );
    const agent = container.querySelector<HTMLElement>(".ui-artrc__node[data-kind='agent']")!;
    expect(agent.style.getPropertyValue("--ui-artrc-c")).toBe("#ff0000");
    expect(container.querySelector(".ui-artrc__row .ui-artrc__num")).toHaveTextContent(
      "3 in queue",
    );
    expect(container.querySelector(".ui-artrc__row")?.getAttribute("style")).toContain(
      "--ui-artrc-n",
    );
  });

  it("reports how many requests are routed", () => {
    const { container, rerender } = render(
      <AgentRouter router={router} agents={agents} requests={requests} title="Support inbox" />,
    );
    expect(container.querySelector(".ui-artrc__sum")).toHaveTextContent("1 routed");
    rerender(<AgentRouter router={router} agents={agents} requests={[]} title="Support inbox" />);
    expect(container.querySelector(".ui-artrc__sum")).toHaveTextContent("");
  });

  it("measures the connectors in layout pixels inside a scaled preview", () => {
    class FakeResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }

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
      const { container } = render(
        <AgentRouter router={router} agents={agents} requests={requests} title="Support inbox" />,
      );
      const lines = container.querySelector<SVGSVGElement>(".ui-artrc__links");
      expect(lines).toHaveAttribute("width", "800");
      const paths = [...container.querySelectorAll(".ui-artrc__link")].map((path) =>
        path.getAttribute("d"),
      );
      // Top request feeds the hub down its centre, in layout (not visual) pixels.
      expect(paths[0]).toContain("M 400 200V 300");
      // Each lane gets an elbow that starts at the hub bottom in layout pixels.
      expect(paths.some((path) => path?.includes("M 400 500V 512"))).toBe(true);
      expect(paths.some((path) => path?.includes("V 600"))).toBe(true);
    } finally {
      rectSpy.mockRestore();
      widthSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
