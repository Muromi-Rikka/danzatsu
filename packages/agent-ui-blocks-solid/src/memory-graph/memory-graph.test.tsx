import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@solidjs/testing-library";
import { renderWithProps } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { flush } from "solid-js";
import { MemoryGraph, type Memory, type MemoryGraphProps, type MemoryTool } from ".";

const agent = { id: "assistant", name: "Assistant", subtitle: "Personal assistant" };

const memories: Memory[] = [
  {
    id: "m1",
    text: "Prefers short answers",
    source: "You asked twice",
    artifact: { name: "Feedback", kind: "chat" },
    learned: 1_700_000_000_000,
    uses: 4,
  },
  {
    id: "m2",
    text: "Q4 design budget €48k",
    artifact: { name: "budget-q4.xlsx" },
    learned: 1_700_000_000_000,
    outdated: true,
  },
];

const tools: MemoryTool[] = [
  { id: "notion", name: "Notion", access: "Read", scope: "Design wiki" },
  { id: "github", name: "GitHub", access: "Read & write", scope: "lumen/web", disabled: true },
];

function graph(extra: Partial<MemoryGraphProps> = {}) {
  return render(() => <MemoryGraph agent={agent} memories={memories} tools={tools} {...extra} />);
}

describe("MemoryGraph", () => {
  it("names every memory and tool with where it came from", () => {
    graph();
    expect(screen.getByRole("region", { name: "Assistant's memory" })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Assistant, Personal assistant – 1 memory/)).toBeInTheDocument();
    expect(screen.getByLabelText("Prefers short answers, from Feedback")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Q4 design budget €48k, from budget-q4.xlsx, outdated"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Notion, Read, Design wiki")).toBeInTheDocument();
    expect(
      screen.getByLabelText("GitHub, Read & write, lumen/web, switched off"),
    ).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Memory" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Tools" })).toBeInTheDocument();
  });

  it("opens a memory's card with its artifact, source and switch", async () => {
    const user = userEvent.setup();
    graph({ onToggle: () => undefined });
    await user.click(screen.getByLabelText("Prefers short answers, from Feedback"));
    flush();
    const card = screen.getByRole("dialog", { hidden: true });
    expect(card.textContent).toContain("Feedback");
    expect(card.textContent).toContain("You asked twice");
    expect(card.textContent).toContain("Used 4×");
    expect(
      screen.getByRole("switch", { name: "Use this memory", hidden: true }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close", hidden: true }));
    flush();
    expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
  });

  it("reports forgetting and switching off", async () => {
    const onForget = vi.fn();
    const onToggle = vi.fn();
    const user = userEvent.setup();
    graph({ onForget, onToggle });
    await user.click(screen.getByLabelText("Q4 design budget €48k, from budget-q4.xlsx, outdated"));
    flush();
    await user.click(screen.getByRole("button", { name: "Forget", hidden: true }));
    flush();
    expect(onForget).toHaveBeenCalledWith(expect.objectContaining({ id: "m2" }));
    await user.click(screen.getByLabelText("Notion, Read, Design wiki"));
    flush();
    await user.click(screen.getByRole("switch", { name: "Allow access", hidden: true }));
    flush();
    expect(onToggle).toHaveBeenCalledWith("tool", "notion", false);
  });

  it("lights the tools in use and the memories being recalled", () => {
    graph({ using: ["notion"], recalling: ["m1"] });
    expect(screen.getByLabelText("Notion, Read, Design wiki, in use")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Prefers short answers, from Feedback, recalled now"),
    ).toBeInTheDocument();
    expect(screen.getByText("Using Notion")).toBeInTheDocument();
  });

  it("walks the memories with the arrows and crosses to the agent", async () => {
    const user = userEvent.setup();
    graph();
    screen.getByLabelText("Prefers short answers, from Feedback").focus();
    await user.keyboard("{ArrowDown}");
    flush();
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^Q4 design budget/);
    await user.keyboard("{ArrowRight}");
    flush();
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(
      /^Assistant, Personal assistant/,
    );
    await user.keyboard("{ArrowRight}");
    flush();
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Notion, Read, Design wiki");
    await user.keyboard("{ArrowLeft}");
    flush();
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(
      /^Assistant, Personal assistant/,
    );
  });

  it("adds a catalog tool from the agent's Add panel", async () => {
    const onAddTool = vi.fn();
    const user = userEvent.setup();
    graph({
      onAddTool,
      catalog: [{ id: "slack", name: "Slack", access: "Post messages" }],
    });
    await user.click(screen.getByLabelText(/^Assistant, Personal assistant/));
    flush();
    await user.click(screen.getByRole("button", { name: "Add", hidden: true }));
    flush();
    await user.click(screen.getByRole("button", { name: /Slack/, hidden: true }));
    flush();
    expect(onAddTool).toHaveBeenCalledWith(expect.objectContaining({ id: "slack" }));
  });

  it("keeps memory and tool nodes mounted when the storyboard sends fresh objects", () => {
    const { container, rerender } = renderWithProps<Pick<MemoryGraphProps, "memories" | "tools">>(
      (p) => <MemoryGraph agent={agent} memories={p().memories} tools={p().tools} />,
      { memories, tools },
    );
    const prefers = container.querySelector<HTMLElement>(
      '.ui-mgc__node[aria-label="Prefers short answers, from Feedback"]',
    )!;
    const notion = container.querySelector<HTMLElement>(
      '.ui-mgc__node[aria-label="Notion, Read, Design wiki"]',
    )!;

    rerender({
      memories: [
        ...memories.map((memory) => ({ ...memory })),
        { id: "m3", text: "Likes dark mockups", learned: 1_700_000_000_000 },
      ],
      tools: tools.map((tool) => ({ ...tool })),
    });

    expect(
      container.querySelector('.ui-mgc__node[aria-label="Prefers short answers, from Feedback"]'),
    ).toBe(prefers);
    expect(container.querySelector('.ui-mgc__node[aria-label="Notion, Read, Design wiki"]')).toBe(
      notion,
    );
  });
});
