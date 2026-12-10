import { flush } from "solid-js";
import { render, screen, waitFor, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProps } from "../test-utils";
import { AgentGraph, type GraphCall, type GraphNode } from "./agent-graph";

const NOW = Date.UTC(2026, 4, 12, 12);

// jsdom reports every element as zero-wide; the graph waits for its first measurement.
const measureWidth = Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth");
beforeEach(() => {
  Object.defineProperty(Element.prototype, "clientWidth", {
    configurable: true,
    get: () => 756,
  });
});
afterEach(() => {
  if (measureWidth) Object.defineProperty(Element.prototype, "clientWidth", measureWidth);
  else Reflect.deleteProperty(Element.prototype, "clientWidth");
});

const NODES: GraphNode[] = [
  {
    id: "lead",
    kind: "agent",
    name: "Orchestrator",
    detail: "Opus 5.5",
    status: "working",
    lead: true,
  },
  {
    id: "research",
    kind: "agent",
    name: "Researcher",
    detail: "Sonnet 5.5",
    status: "waiting",
    cost: 0.12,
  },
  {
    id: "analyst",
    kind: "agent",
    name: "Analyst",
    detail: "Gemini 3.8 Pro",
    status: "error",
  },
  { id: "web", kind: "tool", name: "Web search", short: "Search" },
  { id: "notion", kind: "tool", name: "Notion" },
  { id: "you", kind: "user", name: "You" },
];

const CALLS: GraphCall[] = [
  {
    id: "c1",
    from: "lead",
    to: "research",
    at: NOW - 4000,
    status: "pending",
    label: "Compare pricing",
  },
  {
    id: "c2",
    from: "research",
    to: "web",
    at: NOW - 900,
    status: "error",
    ms: 820,
    label: "pricing linear.app",
  },
];

const group = () => screen.getByRole("group", { name: "Agent graph: 3 agents and 2 tools" });

describe("AgentGraph", () => {
  it("renders the panel, every node and the minute summary", () => {
    render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} edges={[["you", "lead"]]} />);
    flush();

    expect(group()).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Orchestrator, agent, working. 1 call in the last minute",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Researcher, agent, needs you. 2 calls in the last minute",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Web search, tool\. 1 call in the last minute$/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^You, you\. 0 calls/ })).toBeInTheDocument();
    expect(screen.getByText("$0.12")).toBeInTheDocument();
  });

  it("counts the nodes that need you and that failed in the bar", () => {
    render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} />);
    flush();

    expect(screen.getByRole("button", { name: "Researcher needs you" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Analyst failed" })).toBeInTheDocument();
  });

  it("marks each node with its kind, status and badge", () => {
    const { container } = render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} />);
    flush();

    expect(container.querySelector(".ui-aggc__node[data-kind='agent'][data-lead]")).toBeTruthy();
    expect(container.querySelector(".ui-aggc__badge[data-status='waiting']")).toBeTruthy();
    expect(container.querySelector(".ui-aggc__badge[data-status='error']")).toBeTruthy();
    expect(container.querySelector(".ui-aggc__node[data-kind='user']")).toBeTruthy();
    expect(container.querySelector(".ui-aggc__line[data-status='waiting']")?.textContent).toBe(
      "Needs you",
    );
    expect(container.querySelector(".ui-aggc__line[data-status='error']")?.textContent).toBe(
      "Error",
    );
  });

  it("opens a node card, moves focus into it and closes back to the node", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} onSelect={onSelect} />);
    flush();

    const research = screen.getByRole("button", { name: /^Researcher, agent/ });
    await user.click(research);
    flush();
    expect(research).toHaveAttribute("aria-expanded", "true");
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "research" }));

    const dialog = screen.getByRole("dialog", { name: "Researcher" });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText("Needs you")).toBeInTheDocument();
    expect(within(dialog).getByText("2 calls in the last minute")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Close" }));
    flush();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(research).toHaveFocus();
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("closes the card with Escape and returns focus to the node", async () => {
    const user = userEvent.setup();
    render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} />);
    flush();

    const web = screen.getByRole("button", { name: /^Web search, tool/ });
    await user.click(web);
    flush();
    expect(screen.getByRole("dialog", { name: "Web search" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(web).toHaveFocus();
  });

  it("toggles a node card off on a second click", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} onSelect={onSelect} />);
    flush();

    const notion = screen.getByRole("button", { name: /^Notion, tool/ });
    await user.click(notion);
    flush();
    expect(screen.getByRole("dialog", { name: "Notion" })).toBeInTheDocument();

    await user.click(notion);
    flush();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("jumps to the first waiting node from the bar chip", async () => {
    const user = userEvent.setup();
    render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} />);
    flush();

    await user.click(screen.getByRole("button", { name: "Researcher needs you" }));
    flush();
    expect(screen.getByRole("dialog", { name: "Researcher" })).toBeInTheDocument();
  });

  it("jumps to the first failed node from the failing chip", async () => {
    const user = userEvent.setup();
    render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} />);
    flush();

    await user.click(screen.getByRole("button", { name: "Analyst failed" }));
    flush();
    expect(screen.getByRole("dialog", { name: "Analyst" })).toBeInTheDocument();
  });

  it("lists the recent calls of an open node with their outcomes", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} />);
    flush();

    await user.click(screen.getByRole("button", { name: /^Researcher, agent/ }));
    flush();

    const rows = container.querySelectorAll(".ui-aggc__call");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute("data-status", "error");
    expect(rows[0]?.textContent).toContain("Web search");
    expect(rows[0]?.textContent).toContain("Failed");
    expect(rows[1]).toHaveAttribute("data-status", "pending");
    expect(rows[1]?.textContent).toContain("Orchestrator");
    expect(container.querySelector(".ui-aggc__spin")).toBeTruthy();
  });

  it("lights a node and its links on focus, dimming the rest", async () => {
    const { container } = render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} />);
    flush();

    const lead = screen.getByRole("button", { name: /^Orchestrator/ });
    lead.focus();
    flush();

    expect(container.querySelector(".ui-aggc")).toHaveAttribute("data-focus");
    expect(container.querySelectorAll(".ui-aggc__edge[data-near]")).toHaveLength(1);
    expect(container.querySelectorAll(".ui-aggc__node[data-dim]")).toHaveLength(4);
  });

  it("keeps the hidden list in step with the nodes", () => {
    render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} />);
    flush();

    const hidden = screen.getByRole("list");
    expect(hidden).toHaveTextContent(
      "Researcher (agent, needs you). Calls in the last minute: Web search 1. Cost $0.12.",
    );
    expect(hidden).toHaveTextContent(
      "Orchestrator (agent, working). Calls in the last minute: Researcher 1.",
    );
    expect(hidden).toHaveTextContent("You (you).");
  });

  it("draws a link for every edge even before a call", () => {
    const { container } = render(() => (
      <AgentGraph
        nodes={NODES}
        calls={[]}
        now={NOW}
        edges={[
          ["you", "lead"],
          ["lead", "web"],
        ]}
      />
    ));
    flush();

    expect(container.querySelectorAll(".ui-aggc__edge")).toHaveLength(2);
    expect(screen.getByRole("button", { name: /^You, you\. 0 calls/ })).toBeInTheDocument();
  });

  it("announces the waiting and failed counts politely", () => {
    const { container } = render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} />);
    flush();

    const alerts = container.querySelector(".ui-aggc__alerts");
    expect(alerts).toHaveAttribute("aria-live", "polite");
    expect(alerts?.querySelectorAll(".ui-aggc__chip")).toHaveLength(2);
  });

  it("sends a pulse along a call that just started", async () => {
    const { container, rerender } = renderWithProps(
      (p) => <AgentGraph nodes={p().nodes} calls={p().calls} now={p().now} />,
      { nodes: NODES, calls: CALLS, now: NOW },
    );
    flush();
    const late: GraphCall = {
      id: "c3",
      from: "you",
      to: "lead",
      at: NOW - 500,
      status: "pending",
      label: "Ship it",
    };

    rerender({ nodes: NODES, calls: [...CALLS, late], now: NOW });
    flush();

    await waitFor(() => expect(container.querySelector(".ui-aggc__pulse")).toBeTruthy());
    expect(container.querySelector(".ui-aggc__pulse")).toHaveAttribute("data-kind", "ask");
  });

  it("answers with a returning pulse when a call lands", async () => {
    const { container, rerender } = renderWithProps(
      (p) => <AgentGraph nodes={p().nodes} calls={p().calls} now={p().now} />,
      { nodes: NODES, calls: CALLS, now: NOW },
    );
    flush();

    rerender({
      nodes: NODES,
      calls: CALLS.map((call) => (call.id === "c1" ? { ...call, status: "ok" as const } : call)),
      now: NOW,
    });
    flush();

    await waitFor(() =>
      expect(container.querySelector(".ui-aggc__pulse[data-kind='res']")).toBeTruthy(),
    );
  });

  it("fades a removed node out before dropping it", async () => {
    const { container, rerender } = renderWithProps(
      (p) => <AgentGraph nodes={p().nodes} calls={p().calls} now={p().now} />,
      { nodes: NODES, calls: CALLS, now: NOW },
    );
    flush();
    expect(container.querySelectorAll(".ui-aggc__node")).toHaveLength(NODES.length);

    rerender({ nodes: NODES.filter((node) => node.id !== "notion"), calls: CALLS, now: NOW });
    flush();

    await waitFor(() =>
      expect(container.querySelector(".ui-aggc__node[data-leaving]")).toBeTruthy(),
    );
    expect(container.querySelectorAll(".ui-aggc__node")).toHaveLength(NODES.length);
  });

  it("lights the link once instead of pulsing when motion is reduced", async () => {
    const original = globalThis.matchMedia;
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("reduce"),
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }));

    try {
      const { container } = render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} />);
      flush();

      await waitFor(() => expect(container.querySelector(".ui-aggc__stage")).toBeTruthy());
      expect(container.querySelector(".ui-aggc__pulse")).toBeNull();
      expect(container.querySelector(".ui-aggc")).not.toHaveAttribute("data-focus");
    } finally {
      vi.stubGlobal("matchMedia", original);
    }
  });

  it("drops the model line and uses short names when narrow", async () => {
    const original = globalThis.ResizeObserver;
    const observer: { fire?: () => void } = {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          observer.fire = callback;
        }
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return [];
        }
      },
    );

    try {
      const { container } = render(() => <AgentGraph nodes={NODES} calls={CALLS} now={NOW} />);
      flush();
      const root = container.firstElementChild!;
      Object.defineProperty(root, "clientWidth", { configurable: true, value: 400 });

      observer.fire?.();
      flush();

      expect(container.querySelector(".ui-aggc")).toHaveAttribute("data-narrow");
      expect(
        [...container.querySelectorAll(".ui-aggc__name")].map((name) => name.textContent),
      ).toContain("Search");
    } finally {
      vi.stubGlobal("ResizeObserver", original);
    }
  });
});
