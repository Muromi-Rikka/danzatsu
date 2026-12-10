import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { fireEvent, render, screen, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import {
  AgentHandoff,
  type AgentHandoffProps,
  type Relay,
  type RelayAgent,
  type RelayItem,
  type RelayTask,
} from "./agent-handoff";
import { renderWithProps } from "../test-utils";

const agents: RelayAgent[] = [
  {
    id: "r",
    name: "Researcher",
    model: "Opus 5.5",
    description: "reads sources",
    cost: 1.24,
    tools: [{ name: "web search", detail: "24 calls" }],
  },
  { id: "w", name: "Writer", model: "GPT-5", description: "writes the brief", cost: 0.57 },
  { id: "e", name: "Editor", model: "Gemini Pro", description: "tightens it", cost: 0.3 },
];
const items: RelayItem[] = [
  { id: "i1", label: "brief.md", kind: "file" },
  { id: "i2", label: "38% growth", kind: "fact" },
  { id: "i3", label: "competitor list", kind: "source", lost: true, why: "The source timed out." },
];
const relays: Relay[] = [
  { id: "h1", from: "r", to: "w", task: "Brief", items: ["i1", "i2"] },
  { id: "h2", from: "w", to: "e", task: "Draft", items: ["i3"] },
];
const tasks: RelayTask[] = [
  { id: "t1", title: "Brief", status: "done", agent: "r" },
  { id: "t2", title: "Draft", status: "working" },
  { id: "t3", title: "Polish", status: "todo", agent: "r" },
];

function renderRelay(overrides: Partial<AgentHandoffProps> = {}) {
  return render(() => (
    <AgentHandoff agents={agents} relays={relays} items={items} tasks={tasks} {...overrides} />
  ));
}

describe("AgentHandoff", () => {
  it("lays out the relay, the columns and what was handed over", () => {
    renderRelay();
    flush();
    expect(screen.getByRole("button", { name: "Researcher – Polish" })).toBeInTheDocument();
    const column = screen.getByRole("region", { name: "Handed from Researcher to Writer" });
    expect(within(column).getByText("Brief")).toBeInTheDocument();
    expect(within(column).getByText("brief.md, 38% growth")).toBeInTheDocument();
    expect(within(column).getByText("1")).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Handed from Writer to Editor" }),
    ).toBeInTheDocument();
  });

  it("opens a card in place and restores a lost item", async () => {
    const user = userEvent.setup();
    const onRestore = vi.fn();
    renderRelay({ onRestore });
    flush();
    const card = screen.getByRole("button", { name: /^Draft/ });
    expect(card).toHaveAttribute("aria-expanded", "false");
    await user.click(card);
    flush();
    expect(card).toHaveAttribute("aria-expanded", "true");
    const lost = screen.getByRole("button", { name: /competitor list/ });
    expect(lost).toHaveAttribute("aria-expanded", "false");
    await user.click(lost);
    flush();
    expect(screen.getByText("The source timed out.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add back" }));
    flush();
    expect(onRestore).toHaveBeenCalledWith(
      expect.objectContaining({ id: "h2" }),
      expect.objectContaining({ id: "i3" }),
    );
  });

  it("picks a card up and hands it to a later agent", async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn();
    renderRelay({ onAssign });
    flush();
    const card = screen.getByRole("button", { name: /^Brief/ });
    await user.dblClick(card);
    flush();
    expect(card).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Give the task to Writer" }));
    flush();
    expect(onAssign).toHaveBeenCalledWith(
      expect.objectContaining({ id: "t1" }),
      expect.objectContaining({ id: "w" }),
    );
    expect(card).toHaveAttribute("aria-pressed", "false");
  });

  it("supports the keyboard hand-off and the peek", async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn();
    const { container } = renderRelay({ onAssign });
    flush();
    const agent = screen.getByRole("button", { name: "Researcher – Polish" });
    agent.focus();
    await user.keyboard("{Enter}");
    flush();
    expect(container.querySelector(".ui-ahc__peek")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));
    flush();
    expect(container.querySelector(".ui-ahc__peek")).not.toBeInTheDocument();

    const card = screen.getByRole("button", { name: /^Brief/ });
    await user.dblClick(card);
    flush();
    screen.getByRole("button", { name: "Give the task to Writer" }).focus();
    await user.keyboard(" ");
    flush();
    expect(onAssign).toHaveBeenCalledWith(
      expect.objectContaining({ id: "t1" }),
      expect.objectContaining({ id: "w" }),
    );
  });

  it("shows a ghost while a card is carried", () => {
    const { container } = renderRelay();
    flush();
    const card = screen.getByRole("button", { name: /^Brief/ });
    fireEvent.pointerDown(card, { button: 0, clientX: 20, clientY: 20, pointerId: 1 });
    fireEvent.pointerMove(card, { clientX: 120, clientY: 80, pointerId: 1 });
    flush();
    expect(container.querySelector(".ui-ahc__ghost")).toBeInTheDocument();
    fireEvent.pointerUp(card, { pointerId: 1 });
    flush();
    expect(container.querySelector(".ui-ahc__ghost")).not.toBeInTheDocument();
  });

  it("covers the empty relay, the empty lane and the working status", () => {
    const { container, rerender } = renderWithProps(
      (p) => (
        <AgentHandoff agents={p().agents} relays={p().relays} items={items} tasks={p().tasks} />
      ),
      { agents: [] as RelayAgent[], relays: [] as Relay[], tasks },
    );
    expect(screen.getByText("No agents yet")).toBeInTheDocument();

    rerender({
      agents: agents.map((agent) =>
        Object.assign({}, agent, {
          status: agent.id === "r" ? ("working" as const) : ("idle" as const),
        }),
      ),
      relays: [],
      tasks: [{ id: "t1", title: "Brief", status: "working" as const, agent: "r" }],
    });
    expect(screen.getByText("Working")).toBeInTheDocument();
    expect(container.querySelector(".ui-ahc__spin")).toBeInTheDocument();
    expect(screen.getAllByText("Nothing handed over yet")).toHaveLength(2);
  });

  it("keeps the handed-over columns mounted when agent objects refresh", () => {
    const { container, rerender } = renderWithProps(
      (p) => (
        <AgentHandoff agents={p().agents} relays={p().relays} items={items} tasks={p().tasks} />
      ),
      { agents, relays, tasks },
    );
    flush();
    const columns = [...container.querySelectorAll(".ui-ahc__col")];
    expect(columns).toHaveLength(2);
    rerender({
      agents: agents.map((agent) => Object.assign({}, agent, { cost: (agent.cost ?? 0) + 0.01 })),
      relays,
      tasks,
    });
    const after = [...container.querySelectorAll(".ui-ahc__col")];
    expect(after[0]).toBe(columns[0]);
    expect(after[1]).toBe(columns[1]);
  });

  it("keeps the connectors visible when the preview scales the row gap down", () => {
    class FakeResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    const rect = (left: number, top: number, width: number, height: number): DOMRect =>
      ({
        x: left,
        y: top,
        left,
        top,
        right: left + width,
        bottom: top + height,
        width,
        height,
      }) as DOMRect;
    const rectOf = (element: Element): DOMRect => {
      if (element.classList.contains("ui-ahc")) return rect(0, 0, 400, 300);
      if (element.classList.contains("ui-ahc__agent")) {
        const index = Number(element.getAttribute("data-i") ?? 0);
        return rect(index * 120, 0, 160, 80);
      }
      if (element.classList.contains("ui-ahc__col")) {
        const columns = [...document.querySelectorAll(".ui-ahc__col")];
        return rect(60 + columns.indexOf(element) * 120, 100, 160, 120);
      }
      return rect(0, 0, 0, 0);
    };
    const rectSpy = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: Element) {
        return rectOf(this);
      });
    const widthSpy = vi
      .spyOn(HTMLElement.prototype, "offsetWidth", "get")
      .mockImplementation(function (this: HTMLElement) {
        return this.classList.contains("ui-ahc") ? 800 : 0;
      });
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    try {
      const { container } = render(() => (
        <AgentHandoff agents={agents} relays={relays} items={items} tasks={tasks} />
      ));
      flush();
      const paths = [...container.querySelectorAll(".ui-ahc__lines path.ui-ahc__line")].map(
        (path) => path.getAttribute("d"),
      );
      expect(paths).toHaveLength(4);
      expect(paths[0]).toBe("M160 160V172Q160 180 168 180H258Q266 180 266 188V200");
      expect(paths[1]).toBe("M294 200V188Q294 180 302 180H392Q400 180 400 172V160");
    } finally {
      rectSpy.mockRestore();
      widthSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
