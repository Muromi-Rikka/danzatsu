import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { nextTick } from "vue";
import {
  AgentHandoff,
  type AgentHandoffProps,
  type RelayAgent,
  type Relay,
  type RelayItem,
  type RelayTask,
} from ".";

const sizedRect = (left: number, top: number, width: number, height: number): DOMRect =>
  new DOMRect(left, top, width, height);

const rectOf = (element: Element): DOMRect => {
  if (element.classList.contains("ui-ahc")) return sizedRect(0, 0, 400, 300);
  if (element.classList.contains("ui-ahc__agent")) {
    const index = Number(element.getAttribute("data-i") ?? 0);
    return sizedRect(index * 120, 0, 160, 80);
  }
  if (element.classList.contains("ui-ahc__col")) {
    const columns = [...document.querySelectorAll(".ui-ahc__col")];
    return sizedRect(60 + columns.indexOf(element) * 120, 100, 160, 120);
  }
  return sizedRect(0, 0, 0, 0);
};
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
  return render(AgentHandoff, {
    props: { agents, relays, items, tasks, ...overrides },
  });
}

describe("AgentHandoff", () => {
  it("lays out the relay, the columns and what was handed over", () => {
    renderRelay();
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
    const card = screen.getByRole("button", { name: /^Draft/ });
    expect(card).toHaveAttribute("aria-expanded", "false");
    await user.click(card);
    await nextTick();
    expect(card).toHaveAttribute("aria-expanded", "true");
    const lost = screen.getByRole("button", { name: /competitor list/ });
    expect(lost).toHaveAttribute("aria-expanded", "false");
    await user.click(lost);
    await nextTick();
    expect(screen.getByText("The source timed out.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add back" }));
    expect(onRestore).toHaveBeenCalledWith(
      expect.objectContaining({ id: "h2" }),
      expect.objectContaining({ id: "i3" }),
    );
  });

  it("picks a card up and hands it to a later agent", async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn();
    renderRelay({ onAssign });
    const card = screen.getByRole("button", { name: /^Brief/ });
    await user.dblClick(card);
    await nextTick();
    expect(card).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Give the task to Writer" }));
    expect(onAssign).toHaveBeenCalledWith(
      expect.objectContaining({ id: "t1" }),
      expect.objectContaining({ id: "w" }),
    );
    await nextTick();
    expect(card).toHaveAttribute("aria-pressed", "false");
  });

  it("supports the keyboard hand-off and the peek", async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn();
    const { container } = renderRelay({ onAssign });
    const agent = screen.getByRole("button", { name: "Researcher – Polish" });
    agent.focus();
    await user.keyboard("{Enter}");
    await nextTick();
    expect(container.querySelector(".ui-ahc__peek")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));
    await nextTick();
    expect(container.querySelector(".ui-ahc__peek")).not.toBeInTheDocument();

    const card = screen.getByRole("button", { name: /^Brief/ });
    await user.dblClick(card);
    await nextTick();
    screen.getByRole("button", { name: "Give the task to Writer" }).focus();
    await user.keyboard(" ");
    expect(onAssign).toHaveBeenCalledWith(
      expect.objectContaining({ id: "t1" }),
      expect.objectContaining({ id: "w" }),
    );
  });

  it("shows a ghost while a card is carried", async () => {
    const { container } = renderRelay();
    const card = screen.getByRole("button", { name: /^Brief/ });
    await fireEvent.pointerDown(card, { button: 0, clientX: 20, clientY: 20, pointerId: 1 });
    await fireEvent.pointerMove(card, { clientX: 120, clientY: 80, pointerId: 1 });
    await nextTick();
    expect(container.querySelector(".ui-ahc__ghost")).toBeInTheDocument();
    await fireEvent.pointerUp(card, { pointerId: 1 });
    await nextTick();
    expect(container.querySelector(".ui-ahc__ghost")).not.toBeInTheDocument();
  });

  it("covers the empty relay, the empty lane and the working status", async () => {
    const mounted = render(AgentHandoff, {
      props: { agents: [], relays: [], items, tasks },
    });
    const container = mounted.container;
    expect(screen.getByText("No agents yet")).toBeInTheDocument();

    await mounted.rerender({
      agents: agents.map((agent) =>
        Object.assign({}, agent, { status: agent.id === "r" ? "working" : "idle" }),
      ),
      relays: [],
      items,
      tasks: [{ id: "t1", title: "Brief", status: "working", agent: "r" }],
    });
    expect(screen.getByText("Working")).toBeInTheDocument();
    expect(container.querySelector(".ui-ahc__spin")).toBeInTheDocument();
    expect(screen.getAllByText("Nothing handed over yet")).toHaveLength(2);
  });

  it("keeps the handed-over columns mounted when agent objects refresh", async () => {
    const mounted = renderRelay();
    const columns = [...mounted.container.querySelectorAll(".ui-ahc__col")];
    await mounted.rerender({
      agents: agents.map((agent) => Object.assign({}, agent, { cost: (agent.cost ?? 0) + 0.01 })),
    });
    const after = [...mounted.container.querySelectorAll(".ui-ahc__col")];
    expect(after).toHaveLength(columns.length);
    after.forEach((column, index) => expect(column).toBe(columns[index]));
  });

  it("keeps the connectors visible when the preview scales the row gap down", async () => {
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
        return this.classList.contains("ui-ahc") ? 800 : 0;
      });
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    try {
      const mounted = render(AgentHandoff, {
        props: { agents, relays, items, tasks },
      });
      const container = mounted.container;
      await nextTick();
      const paths = [...container.querySelectorAll(".ui-ahc__lines path.ui-ahc__line")].map(
        (path) => path.getAttribute("d"),
      );
      // Two segments, each with an out and an in elbow, even though the visual
      // row gap (20px visual, 40px layout) is under the old 60px bail-out.
      expect(paths).toHaveLength(4);
      // Coordinates are layout pixels: twice the visual ones.
      expect(paths[0]).toBe("M160 160V172Q160 180 168 180H258Q266 180 266 188V200");
      expect(paths[1]).toBe("M294 200V188Q294 180 302 180H392Q400 180 400 172V160");
    } finally {
      rectSpy.mockRestore();
      widthSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
