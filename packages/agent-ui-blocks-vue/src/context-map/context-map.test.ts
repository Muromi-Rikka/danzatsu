import { beforeEach, describe, expect, it, vi } from "vitest";
import { h, nextTick } from "vue";
import { fireEvent, screen } from "@testing-library/vue";
import userEvent from "@testing-library/user-event";
import { render } from "../test-utils";
import { ContextMap, type ContextBlock } from "./context-map";

const BLOCKS: ContextBlock[] = [
  { id: "system", label: "System prompt", kind: "system", tokens: 6200 },
  { id: "tools", label: "Tool definitions", kind: "tools", tokens: 14_800 },
  {
    id: "spec",
    label: "checkout.spec.ts",
    kind: "file",
    tokens: 8200,
    detail: "Read at 0:09",
    items: [{ label: "useCart", icon: h("span", "◇") }, { label: "renderWithCart" }],
  },
  { id: "chat", label: "Chat", kind: "chat", tokens: 41_000 },
  { id: "run", label: "Test run · 20×", kind: "result", tokens: 22_400 },
];

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 680,
    bottom: 280,
    width: 680,
    height: 280,
    toJSON: () => ({}),
  });
});

const tile = (name: RegExp) => screen.getByRole("listitem", { name });

describe("ContextMap", () => {
  it("lists every block and the free space", async () => {
    render(ContextMap, { props: { blocks: BLOCKS, limit: 200_000, model: "Opus 5.5" } });
    await nextTick();

    expect(screen.getByRole("list", { name: "Context" })).toBeInTheDocument();
    expect(tile(/Chat, Chat – 41k tokens/)).toBeInTheDocument();
    expect(tile(/Free – 107k tokens/)).toBeInTheDocument();
    expect(document.querySelector(".ui-cmpc__sum")?.textContent).toBe("92.6k / 200k46%");
    expect(
      screen.getByText("Not compacted yet – once it is, compare before and after here."),
    ).toBeInTheDocument();
  });

  it("squares the tiles by token share inside the measured area", async () => {
    render(ContextMap, {
      props: {
        blocks: [
          { id: "system", label: "System prompt", kind: "system", tokens: 6200 },
          { id: "tools", label: "Tool definitions", kind: "tools", tokens: 14_800 },
          { id: "memory", label: "Project memory", kind: "memory", tokens: 9400 },
        ],
        limit: 200_000,
      },
    });
    await nextTick();

    const tiles = screen.getAllByRole("listitem");
    expect(tiles).toHaveLength(4);
    const box = (index: number) => {
      const element = tiles[index];
      if (!element) throw new Error("missing tile");
      const read = (name: string) => Number.parseFloat(element.style.getPropertyValue(name));
      return { x: read("--x"), y: read("--y"), w: read("--w"), h: read("--h") };
    };
    expect(box(0).x).toBe(3);
    expect(box(0).y).toBe(3);
    expect(box(0).w).toBeCloseTo(102.448, 4);
    expect(box(0).h).toBeCloseTo(55.8816, 4);
    expect(box(1).y).toBeCloseTo(58.8816, 4);
    expect(box(2).y).toBeCloseTo(192.2763, 4);
    expect(box(3).x).toBeCloseTo(105.448, 4);
    expect(box(3).y).toBe(3);
    expect(box(3).w).toBeCloseTo(571.552, 4);
    expect(box(3).h).toBe(274);
    expect(screen.getAllByRole("listitem").at(-1)).toHaveAttribute("data-kind", "free");
  });

  it("shows the block card on hover and pins it on click", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(ContextMap, { props: { blocks: BLOCKS, limit: 200_000, onSelect } });
    await nextTick();

    const spec = tile(/checkout.spec.ts, File – 8.2k tokens/);
    await fireEvent.mouseEnter(spec);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Read at 0:09");
    expect(screen.getByRole("tooltip")).toHaveTextContent("useCart");
    expect(document.querySelector(".ui-cmpc__logo")).toHaveTextContent("◇");
    await fireEvent.mouseLeave(document.querySelector(".ui-cmpc__area")!);
    expect(screen.queryByRole("tooltip")).toBeNull();

    await user.click(spec);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "spec" }));
    expect(spec).toHaveAttribute("data-pinned");
    expect(tile(/Chat, Chat/)).toHaveAttribute("data-dim");
    await fireEvent.mouseLeave(document.querySelector(".ui-cmpc__area")!);
    expect(screen.getByRole("tooltip")).toHaveTextContent("checkout.spec.ts");

    await user.click(spec);
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "spec" }));
    expect(spec).not.toHaveAttribute("data-pinned");
  });

  it("lets a pinned tile go with Escape", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(ContextMap, { props: { blocks: BLOCKS, limit: 200_000, onSelect } });
    await nextTick();

    const chat = tile(/Chat, Chat/);
    await user.click(chat);
    expect(chat).toHaveAttribute("data-pinned");
    await user.keyboard("{Escape}");
    expect(chat).not.toHaveAttribute("data-pinned");
    await fireEvent.mouseLeave(document.querySelector(".ui-cmpc__area")!);
    expect(document.querySelector(".ui-cmpc__tip")).toBeNull();
  });

  it("treats the free space as unselecting", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(ContextMap, { props: { blocks: BLOCKS, limit: 200_000, onSelect } });
    await nextTick();

    await user.click(tile(/Free – 107k tokens/));
    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it("fills the window: high over 80%, full at the limit", async () => {
    const mounted = render(ContextMap, { props: { blocks: BLOCKS, limit: 100_000 } });
    await nextTick();
    expect(document.querySelector(".ui-cmpc__pct")).toHaveAttribute("data-level", "high");
    await mounted.rerender({ blocks: BLOCKS, limit: 90_000 });
    expect(document.querySelector(".ui-cmpc__pct")).toHaveAttribute("data-level", "full");
    expect(document.querySelector(".ui-cmpc__pct")?.textContent).toBe("103%");
  });

  it("switches between the compaction sides and marks each block's fate", async () => {
    const user = userEvent.setup();
    const before: ContextBlock[] = [
      ...BLOCKS,
      { id: "old", label: "Older turns", kind: "chat", tokens: 58_000 },
    ];
    const blocks: ContextBlock[] = [
      { id: "system", label: "System prompt", kind: "system", tokens: 6200 },
      { id: "summary", label: "Summary", kind: "summary", tokens: 4200 },
    ];
    render(ContextMap, {
      props: {
        blocks,
        limit: 200_000,
        status: "Compacting",
        compaction: { before, summarized: ["chat", "old"], dropped: ["run"], summary: "summary" },
      },
    });
    await nextTick();

    expect(screen.getByRole("group", { name: "Compaction" })).toBeInTheDocument();
    expect(screen.getByText("Compacting")).toBeInTheDocument();
    expect(document.querySelector(".ui-cmpc__status .ui-cmpc__spin")).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "Before" }));
    expect(screen.getByRole("button", { name: "Before" })).toHaveAttribute("aria-pressed", "true");
    expect(tile(/Chat, Chat – 41k tokens/)).toHaveAttribute("data-fate", "summarized");
    expect(tile(/Test run · 20×, Tool result – 22.4k tokens/)).toHaveAttribute(
      "data-fate",
      "dropped",
    );
    expect(document.querySelector(".ui-cmpc__badge")).not.toBeNull();
    expect(document.querySelector(".ui-cmpc__fates")).toHaveTextContent("2 summarized");
    expect(document.querySelector(".ui-cmpc__fates")).toHaveTextContent("1 dropped");

    await user.click(screen.getByRole("button", { name: "After" }));
    expect(tile(/Summary, Summary – 4.2k tokens/)).toHaveAttribute("data-fate", "summary");
    expect(document.querySelector(".ui-cmpc__fates")).toHaveTextContent("into 4.2k");
    expect(document.querySelector(".ui-cmpc__roll-out")).not.toBeNull();
  });

  it("opens the agent menu and reports the chosen agent", async () => {
    const user = userEvent.setup();
    const onAgentChange = vi.fn();
    render(ContextMap, {
      props: {
        blocks: BLOCKS,
        limit: 200_000,
        agent: "planner",
        onAgentChange,
        agents: [
          { id: "planner", name: "Planner", limit: 128_000, model: "Sonnet" },
          { id: "coder", name: "Coder", limit: 1_000_000, model: "Opus" },
        ],
      },
    });
    await nextTick();

    const trigger = screen.getByRole("button", { name: /Planner/ });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(document.querySelector(".ui-cmpc__sum")?.textContent).toBe("92.6k / 128k72%");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const options = screen.getAllByRole("menuitemradio");
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveAttribute("aria-checked", "true");

    await user.click(options[1]!);
    expect(onAgentChange).toHaveBeenCalledWith("coder");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("switches the limit when the chosen agent changes", async () => {
    const agents = [
      { id: "planner", name: "Planner", limit: 128_000, model: "Sonnet" },
      { id: "coder", name: "Coder", limit: 1_000_000, model: "Opus" },
    ];
    const mounted = render(ContextMap, {
      props: { blocks: BLOCKS, limit: 200_000, agent: "planner", onAgentChange: () => {}, agents },
    });
    await nextTick();
    await mounted.rerender({
      blocks: BLOCKS,
      limit: 200_000,
      agent: "coder",
      onAgentChange: () => {},
      agents,
    });
    expect(screen.getByRole("button", { name: /Coder/ })).toHaveTextContent("Coder");
    expect(document.querySelector(".ui-cmpc__sum")?.textContent).toBe("92.6k / 1M9%");
  });

  it("closes the agent menu with Escape", async () => {
    const user = userEvent.setup();
    render(ContextMap, {
      props: { blocks: BLOCKS, limit: 200_000, agents: [{ id: "planner", name: "Planner" }] },
    });
    await nextTick();

    const trigger = screen.getByRole("button", { name: /Planner/ });
    await user.click(trigger);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});
