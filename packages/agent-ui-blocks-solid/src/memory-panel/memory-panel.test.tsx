import { render, screen, waitFor, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { flush } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { MemoryPanel, type Memory } from "./memory-panel";

const MEMORIES: Memory[] = [
  {
    id: "ts",
    text: "Prefers TypeScript examples",
    category: "Preferences",
    source: "From chat",
    date: "Oct 12",
  },
  {
    id: "role",
    text: "Product designer and developer",
    category: "Work",
    source: "From chat",
    date: "Sep 28",
  },
  {
    id: "fin",
    text: "Redesigning a fintech onboarding flow",
    category: "Projects",
    source: "From chat",
    date: "Oct 11",
    paused: true,
  },
];

describe("MemoryPanel", () => {
  it("groups memories, shows counts and filters by category", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <MemoryPanel memories={MEMORIES} />);

    expect(screen.getByRole("group", { name: "Memory" })).toBeInTheDocument();
    expect(container.querySelector(".ui-mpc__count")?.textContent).toBe("3");
    const chips = screen.getByRole("radiogroup", { name: "Category" });
    expect(within(chips).getByRole("radio", { name: /All/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByText("Prefers TypeScript examples")).toBeInTheDocument();

    const sections = [...container.querySelectorAll<HTMLElement>(".ui-mpc__fold[aria-label]")];
    expect(sections.map((section) => section.getAttribute("aria-label"))).toEqual([
      "Preferences",
      "Work",
      "Projects",
    ]);
    expect(sections.every((section) => section.hasAttribute("data-open"))).toBe(true);

    await user.click(within(chips).getByRole("radio", { name: /Projects/ }));
    flush();

    expect(within(chips).getByRole("radio", { name: /Projects/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(sections[0]).not.toHaveAttribute("data-open");
    expect(sections[0]).toHaveAttribute("inert");
    expect(sections[2]).toHaveAttribute("data-open");
  });

  it("moves between category chips with the arrow keys", async () => {
    const user = userEvent.setup();
    render(() => <MemoryPanel memories={MEMORIES} />);

    const chips = screen.getByRole("radiogroup", { name: "Category" });
    const all = within(chips).getByRole("radio", { name: /All/ });
    all.focus();
    await user.keyboard("{ArrowRight}");
    flush();

    const preferences = within(chips).getByRole("radio", { name: /Preferences/ });
    expect(preferences).toHaveAttribute("aria-checked", "true");
    expect(preferences).toHaveFocus();
  });

  it("toggles memory off with the switch and unfolds the note", async () => {
    const user = userEvent.setup();
    const onEnabledChange = vi.fn();
    const { container } = render(() => (
      <MemoryPanel memories={MEMORIES} onEnabledChange={onEnabledChange} />
    ));

    const toggle = screen.getByRole("switch", { name: "Use memory" });
    expect(toggle).toHaveAttribute("aria-checked", "true");

    await user.click(toggle);
    flush();

    expect(onEnabledChange).toHaveBeenCalledWith(false);
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(container.querySelector(".ui-mpc")).toHaveAttribute("data-off");
    const note = container.querySelector(`#${CSS.escape(toggle.getAttribute("aria-controls")!)}`);
    expect(note).toHaveAttribute("data-open");
    expect(note).not.toHaveAttribute("inert");
    expect(screen.getByText(/won't use or save memories/)).toBeInTheDocument();
  });

  it("edits a memory with Enter and reports it", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(() => <MemoryPanel memories={MEMORIES} onEdit={onEdit} />);

    await user.click(screen.getByRole("button", { name: "Edit “Prefers TypeScript examples”" }));
    flush();
    const field = screen.getByRole("textbox", { name: "Edit memory" });
    await user.clear(field);
    await user.type(field, "Prefers TypeScript with strict mode");
    await user.keyboard("{Enter}");
    flush();

    expect(onEdit).toHaveBeenCalledWith("ts", "Prefers TypeScript with strict mode");
    expect(screen.getByText("Prefers TypeScript with strict mode")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Edit memory" })).not.toBeInTheDocument();
  });

  it("cancels an edit with Escape", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(() => <MemoryPanel memories={MEMORIES} onEdit={onEdit} />);

    await user.click(screen.getByRole("button", { name: "Edit “Prefers TypeScript examples”" }));
    flush();
    await user.type(screen.getByRole("textbox", { name: "Edit memory" }), " more");
    await user.keyboard("{Escape}");
    flush();

    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox", { name: "Edit memory" })).not.toBeInTheDocument();
    expect(screen.getByText("Prefers TypeScript examples")).toBeInTheDocument();
  });

  it("forgets a memory and brings it back with Undo", async () => {
    const user = userEvent.setup();
    const onForget = vi.fn();
    const onRestore = vi.fn();
    render(() => <MemoryPanel memories={MEMORIES} onForget={onForget} onRestore={onRestore} />);

    await user.click(screen.getByRole("button", { name: "Forget “Prefers TypeScript examples”" }));
    flush();
    expect(onForget).toHaveBeenCalledWith("ts");

    const undo = await screen.findByRole("button", { name: "Undo" });
    expect(screen.queryByText("Prefers TypeScript examples")).not.toBeInTheDocument();
    expect(screen.getByText(/Forgot/)).toBeInTheDocument();

    await user.click(undo);
    flush();

    expect(onRestore).toHaveBeenCalledWith(expect.objectContaining({ id: "ts" }));
    expect(screen.getByText("Prefers TypeScript examples")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
  });

  it("adds a memory with the category of the new row", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(() => (
      <MemoryPanel
        memories={MEMORIES}
        onAdd={onAdd}
        categories={["Preferences", "Work", "Projects"]}
      />
    ));

    await user.click(screen.getByRole("button", { name: "New memory" }));
    flush();
    await user.type(screen.getByRole("textbox", { name: "New memory" }), "Ships on Fridays");
    const cats = screen.getByRole("radiogroup", { name: "Category of the new memory" });
    await user.click(within(cats).getByRole("radio", { name: "Projects" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    flush();

    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "Ships on Fridays",
        category: "Projects",
        source: "You added",
      }),
    );
    expect(screen.getByText("Ships on Fridays")).toBeInTheDocument();
    const field = screen.getByRole("textbox", { name: "New memory" });
    expect(field.closest(".ui-mpc__fold")).toHaveAttribute("inert");
  });

  it("keeps Save disabled until the new memory has text", async () => {
    const user = userEvent.setup();
    render(() => <MemoryPanel memories={MEMORIES} />);

    await user.click(screen.getByRole("button", { name: "New memory" }));
    flush();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

    await user.type(screen.getByRole("textbox", { name: "New memory" }), "Ships on Fridays");
    flush();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("pauses a memory and keeps it in the count", async () => {
    const user = userEvent.setup();
    const onPause = vi.fn();
    const { container } = render(() => <MemoryPanel memories={MEMORIES} onPause={onPause} />);

    await user.click(screen.getByRole("button", { name: "Pause “Prefers TypeScript examples”" }));
    flush();

    expect(onPause).toHaveBeenCalledWith("ts", true);
    expect(container.querySelector(".ui-mpc__count")?.textContent).toBe("3");
    expect(
      screen.getByRole("button", { name: "Resume “Prefers TypeScript examples”" }),
    ).toBeInTheDocument();
    expect(container.querySelector(".ui-mpc__item[data-memory=ts] .ui-mpc__tag")).toHaveAttribute(
      "data-on",
    );
  });

  it("folds the rows that do not match the search and shows the empty line", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <MemoryPanel memories={MEMORIES} />);

    await user.click(screen.getByRole("button", { name: "Search memories" }));
    flush();
    await user.type(screen.getByRole("textbox", { name: "Search memories" }), "fintech");
    flush();

    const rows = [...container.querySelectorAll(".ui-mpc__fold--row")];
    expect(rows.filter((row) => row.hasAttribute("data-open"))).toHaveLength(1);
    expect(rows.filter((row) => row.hasAttribute("inert"))).toHaveLength(2);
    expect(
      container.querySelector(".ui-mpc__empty")?.parentElement?.parentElement,
    ).not.toHaveAttribute("data-open");

    await user.clear(screen.getByRole("textbox", { name: "Search memories" }));
    await user.type(screen.getByRole("textbox", { name: "Search memories" }), "zzz");
    flush();

    expect(container.querySelector(".ui-mpc__empty")?.parentElement?.parentElement).toHaveAttribute(
      "data-open",
    );
  });

  it("closes the search field with Escape", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <MemoryPanel memories={MEMORIES} />);

    await user.click(screen.getByRole("button", { name: "Search memories" }));
    flush();
    const input = screen.getByRole("textbox", { name: "Search memories" });
    await user.type(input, "role{Escape}");
    flush();

    const search = container.querySelector(".ui-mpc__search");
    expect(search).toHaveAttribute("inert");
    expect(container.querySelector(".ui-mpc__filters")).not.toHaveAttribute("data-searching");
    expect(screen.getByRole("textbox", { name: "Search memories" })).toHaveValue("");
  });

  it("shows a tray action and swaps it for Undo after forgetting", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(() => <MemoryPanel memories={MEMORIES} action={{ label: "Export", onClick }} />);

    await user.click(screen.getByRole("button", { name: "Export" }));
    flush();
    expect(onClick).toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: "Forget “Product designer and developer”" }),
    );
    flush();
    await waitFor(() => expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Export" })).not.toBeInTheDocument();
  });

  it("counts paused memories in the caption", () => {
    const { container } = render(() => <MemoryPanel memories={MEMORIES} />);

    expect(container.querySelector(".ui-mpc__caption")?.textContent).toBe("3 memories · 1 paused");
  });

  it("names the pointed-at memory's category in the caption", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <MemoryPanel memories={MEMORIES} />);

    await user.hover(screen.getByText("Prefers TypeScript examples"));
    flush();

    await waitFor(() =>
      expect(container.querySelector(".ui-mpc__caption")?.textContent).toContain(
        "Preferences · used in answers",
      ),
    );
  });

  it("keeps the caption quiet while the panel is off", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <MemoryPanel memories={MEMORIES} />);

    await user.click(screen.getByRole("switch", { name: "Use memory" }));
    flush();
    await waitFor(() =>
      expect(container.querySelector(".ui-mpc__caption")?.textContent).toBe("Memory is off"),
    );
  });

  it("separates an empty list from an empty search", async () => {
    const user = userEvent.setup();
    const empty = render(() => <MemoryPanel memories={[]} />);

    expect(empty.container.querySelector(".ui-mpc__empty")?.textContent).toBe(
      "Nothing remembered yet",
    );

    const { container } = render(() => <MemoryPanel memories={MEMORIES} />);
    await user.click(within(container).getByRole("button", { name: "Search memories" }));
    flush();
    await user.type(within(container).getByRole("textbox", { name: "Search memories" }), "zzz");
    flush();

    expect(container.querySelector(".ui-mpc__empty")?.textContent).toBe("No memory mentions “zzz”");
  });

  it("matches the search against the category as well as the text", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <MemoryPanel memories={MEMORIES} />);

    await user.click(screen.getByRole("button", { name: "Search memories" }));
    flush();
    await user.type(screen.getByRole("textbox", { name: "Search memories" }), "Projects");
    flush();

    const rows = [...container.querySelectorAll(".ui-mpc__fold--row")];
    expect(rows.filter((row) => row.hasAttribute("data-open"))).toHaveLength(1);
  });
});
