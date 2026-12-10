import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentGraph, type GraphCall, type GraphNode } from "./agent-graph";

const NOW = Date.UTC(2026, 4, 12, 12);

const measureWidth = Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth");

beforeEach(() => {
  TestBed.resetTestingModule();
  vi.restoreAllMocks();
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

interface Mounted {
  fixture: ComponentFixture<AgentGraph>;
  selected: Array<GraphNode | null>;
}

function mount(overrides: Record<string, unknown> = {}): Mounted {
  const fixture = TestBed.createComponent(AgentGraph);
  fixture.componentRef.setInput("nodes", NODES);
  fixture.componentRef.setInput("calls", CALLS);
  fixture.componentRef.setInput("now", NOW);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  const selected: Mounted["selected"] = [];
  fixture.componentInstance.onSelect.subscribe((node) => selected.push(node));
  fixture.detectChanges();
  fixture.detectChanges();
  return { fixture, selected };
}

async function flush(fixture: ComponentFixture<unknown>): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
  fixture.detectChanges();
}

function root(mounted: Mounted): HTMLElement {
  return mounted.fixture.nativeElement as HTMLElement;
}

function buttonByName(mounted: Mounted, name: string | RegExp): HTMLButtonElement {
  const found = [...root(mounted).querySelectorAll<HTMLButtonElement>("button")].find((button) => {
    const label = button.getAttribute("aria-label") ?? "";
    return typeof name === "string" ? label === name : name.test(label);
  });
  if (!found) throw new Error(`missing button ${name}`);
  return found;
}

describe("AgentGraph", () => {
  it("renders the panel, every node and the minute summary", () => {
    const mounted = mount({ edges: [["you", "lead"]] });
    const host = root(mounted);

    expect(host.querySelector('[role="group"]')).toHaveAttribute(
      "aria-label",
      "Agent graph: 3 agents and 2 tools",
    );
    expect(
      buttonByName(mounted, "Orchestrator, agent, working. 1 call in the last minute"),
    ).toBeTruthy();
    expect(
      buttonByName(mounted, "Researcher, agent, needs you. 2 calls in the last minute"),
    ).toBeTruthy();
    expect(buttonByName(mounted, /^Web search, tool\. 1 call in the last minute$/)).toBeTruthy();
    expect(buttonByName(mounted, /^You, you\. 0 calls/)).toBeTruthy();
    expect(host.textContent).toContain("$0.12");
  });

  it("counts the nodes that need you and that failed in the bar", () => {
    const mounted = mount();
    const host = root(mounted);

    expect(host.textContent).toContain("Researcher needs you");
    expect(host.textContent).toContain("Analyst failed");
  });

  it("marks each node with its kind, status and badge", () => {
    const mounted = mount();
    const host = root(mounted);

    expect(host.querySelector(".ui-aggc__node[data-kind='agent'][data-lead]")).toBeTruthy();
    expect(host.querySelector(".ui-aggc__badge[data-status='waiting']")).toBeTruthy();
    expect(host.querySelector(".ui-aggc__badge[data-status='error']")).toBeTruthy();
    expect(host.querySelector(".ui-aggc__node[data-kind='user']")).toBeTruthy();
    expect(host.querySelector(".ui-aggc__line[data-status='waiting']")?.textContent).toBe(
      "Needs you",
    );
    expect(host.querySelector(".ui-aggc__line[data-status='error']")?.textContent).toBe("Error");
  });

  it("stages the first paint: node bodies pop in order and edges draw before them", () => {
    const mounted = mount();
    const host = root(mounted);

    const nodes = [...host.querySelectorAll<HTMLElement>(".ui-aggc__node")].map((node) => ({
      name: node.querySelector(".ui-aggc__name")?.textContent?.trim(),
      d: node.style.getPropertyValue("--d"),
      delay: node.querySelector<HTMLElement>(".ui-aggc__body")?.style.animationDelay,
      transform: node.style.transform,
    }));
    expect(nodes).toHaveLength(NODES.length);
    expect(nodes.find((node) => node.name === "Orchestrator")).toMatchObject({
      d: "56px",
      delay: "0ms",
    });
    expect(nodes.find((node) => node.name === "Researcher")).toMatchObject({
      d: "46px",
      delay: "400ms",
    });
    expect(nodes.find((node) => node.name === "Analyst")?.delay).toBe("490ms");
    expect(nodes.find((node) => node.name === "Web search")?.d).toBe("34px");
    for (const node of nodes) {
      expect(node.transform).toMatch(/^translate3d\(-?\d+(?:\.\d+)?px, -?\d+(?:\.\d+)?px, 0px\)$/);
    }

    const edge = host.querySelector<HTMLElement>(".ui-aggc__edge")!;
    expect(edge.style.animationDelay).toBe("140ms");
  });

  it("opens a node card, moves focus into it and closes back to the node", async () => {
    const user = userEvent.setup();
    const mounted = mount();
    const host = root(mounted);
    const research = buttonByName(mounted, /^Researcher, agent/);

    await user.click(research);
    await flush(mounted.fixture);
    expect(research).toHaveAttribute("aria-expanded", "true");
    expect(mounted.selected.at(-1)).toEqual(expect.objectContaining({ id: "research" }));

    const dialog = host.querySelector('[role="dialog"][aria-label="Researcher"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain("Needs you");
    expect(dialog?.textContent).toContain("2 calls in the last minute");
    expect(buttonByName(mounted, "Close")).toHaveFocus();

    await user.click(buttonByName(mounted, "Close"));
    await flush(mounted.fixture);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(research).toHaveFocus();
    expect(mounted.selected.at(-1)).toBeNull();
  });

  it("closes the card with Escape and returns focus to the node", async () => {
    const user = userEvent.setup();
    const mounted = mount();
    const web = buttonByName(mounted, /^Web search, tool/);

    await user.click(web);
    await flush(mounted.fixture);
    expect(root(mounted).querySelector('[role="dialog"][aria-label="Web search"]')).not.toBeNull();

    await user.keyboard("{Escape}");
    await flush(mounted.fixture);
    expect(root(mounted).querySelector('[role="dialog"]')).toBeNull();
    expect(web).toHaveFocus();
  });

  it("toggles a node card off on a second click", async () => {
    const user = userEvent.setup();
    const mounted = mount();
    const notion = buttonByName(mounted, /^Notion, tool/);

    await user.click(notion);
    await flush(mounted.fixture);
    expect(root(mounted).querySelector('[role="dialog"][aria-label="Notion"]')).not.toBeNull();

    await user.click(notion);
    await flush(mounted.fixture);
    expect(root(mounted).querySelector('[role="dialog"]')).toBeNull();
    expect(mounted.selected.at(-1)).toBeNull();
  });

  it("jumps to the first waiting node from the bar chip", async () => {
    const user = userEvent.setup();
    const mounted = mount();
    const chip = [...root(mounted).querySelectorAll<HTMLButtonElement>(".ui-aggc__chip")].find(
      (button) => button.textContent?.includes("Researcher needs you"),
    )!;

    await user.click(chip);
    await flush(mounted.fixture);
    expect(root(mounted).querySelector('[role="dialog"][aria-label="Researcher"]')).not.toBeNull();
  });

  it("jumps to the first failed node from the failing chip", async () => {
    const user = userEvent.setup();
    const mounted = mount();
    const chip = [...root(mounted).querySelectorAll<HTMLButtonElement>(".ui-aggc__chip")].find(
      (button) => button.textContent?.includes("Analyst failed"),
    )!;

    await user.click(chip);
    await flush(mounted.fixture);
    expect(root(mounted).querySelector('[role="dialog"][aria-label="Analyst"]')).not.toBeNull();
  });

  it("lists the recent calls of an open node with their outcomes", async () => {
    const user = userEvent.setup();
    const mounted = mount();
    const host = root(mounted);

    await user.click(buttonByName(mounted, /^Researcher, agent/));
    await flush(mounted.fixture);

    const rows = host.querySelectorAll(".ui-aggc__call");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute("data-status", "error");
    expect(rows[0]?.textContent).toContain("Web search");
    expect(rows[0]?.textContent).toContain("Failed");
    expect(rows[1]).toHaveAttribute("data-status", "pending");
    expect(rows[1]?.textContent).toContain("Orchestrator");
    expect(host.querySelector(".ui-aggc__spin")).toBeTruthy();
  });

  it("lights a node and its links on focus, dimming the rest", async () => {
    const mounted = mount();
    const host = root(mounted);
    const lead = buttonByName(mounted, /^Orchestrator/);

    lead.focus();
    mounted.fixture.detectChanges();

    expect(host.querySelector(".ui-aggc")).toHaveAttribute("data-focus");
    expect(host.querySelectorAll(".ui-aggc__edge[data-near]")).toHaveLength(1);
    expect(host.querySelectorAll(".ui-aggc__node[data-dim]")).toHaveLength(4);
  });

  it("keeps the hidden list in step with the nodes", () => {
    const mounted = mount();
    const hidden = root(mounted).querySelector("ul.ui-aggc__sr");

    expect(hidden?.textContent).toContain(
      "Researcher (agent, needs you). Calls in the last minute: Web search 1. Cost $0.12.",
    );
    expect(hidden?.textContent).toContain(
      "Orchestrator (agent, working). Calls in the last minute: Researcher 1.",
    );
    expect(hidden?.textContent).toContain("You (you).");
  });

  it("draws a link for every edge even before a call", () => {
    const mounted = mount({
      calls: [],
      edges: [
        ["you", "lead"],
        ["lead", "web"],
      ],
    });

    expect(root(mounted).querySelectorAll(".ui-aggc__edge")).toHaveLength(2);
    expect(buttonByName(mounted, /^You, you\. 0 calls/)).toBeTruthy();
  });

  it("announces the waiting and failed counts politely", () => {
    const mounted = mount();
    const alerts = root(mounted).querySelector(".ui-aggc__alerts");

    expect(alerts).toHaveAttribute("aria-live", "polite");
    expect(alerts?.querySelectorAll(".ui-aggc__chip")).toHaveLength(2);
  });

  it("sends a pulse along a call that just started", async () => {
    const mounted = mount();
    const late: GraphCall = {
      id: "c3",
      from: "you",
      to: "lead",
      at: NOW - 500,
      status: "pending",
      label: "Ship it",
    };

    mounted.fixture.componentRef.setInput("calls", [...CALLS, late]);
    await flush(mounted.fixture);

    const pulse = root(mounted).querySelector(".ui-aggc__pulse");
    expect(pulse).not.toBeNull();
    expect(pulse).toHaveAttribute("data-kind", "ask");
  });

  it("answers with a returning pulse when a call lands", async () => {
    const mounted = mount();

    mounted.fixture.componentRef.setInput(
      "calls",
      CALLS.map((call) => (call.id === "c1" ? { ...call, status: "ok" as const } : call)),
    );
    await flush(mounted.fixture);

    expect(root(mounted).querySelector(".ui-aggc__pulse[data-kind='res']")).not.toBeNull();
  });

  it("fades a removed node out before dropping it", async () => {
    const mounted = mount();
    const host = root(mounted);
    expect(host.querySelectorAll(".ui-aggc__node")).toHaveLength(NODES.length);

    mounted.fixture.componentRef.setInput(
      "nodes",
      NODES.filter((node) => node.id !== "notion"),
    );
    await flush(mounted.fixture);

    expect(host.querySelector(".ui-aggc__node[data-leaving]")).toBeTruthy();
    expect(host.querySelectorAll(".ui-aggc__node")).toHaveLength(NODES.length);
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
      const mounted = mount();
      const host = root(mounted);
      expect(host.querySelector(".ui-aggc__stage")).toBeTruthy();
      expect(host.querySelector(".ui-aggc__pulse")).toBeNull();
      expect(host.querySelector(".ui-aggc")).not.toHaveAttribute("data-focus");
    } finally {
      vi.stubGlobal("matchMedia", original);
    }
  });

  it("drops the model line and uses short names when narrow", async () => {
    const original = globalThis.ResizeObserver;
    let fire: () => void = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          fire = callback;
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
      const mounted = mount();
      const host = root(mounted);
      const stage = host.querySelector<HTMLElement>(".ui-aggc")!;
      Object.defineProperty(stage, "clientWidth", { configurable: true, value: 400 });
      fire();
      await flush(mounted.fixture);

      expect(host.querySelector(".ui-aggc")).toHaveAttribute("data-narrow");
      expect(
        [...host.querySelectorAll(".ui-aggc__name")].map((name) => name.textContent),
      ).toContain("Search");
    } finally {
      vi.stubGlobal("ResizeObserver", original);
    }
  });
});
