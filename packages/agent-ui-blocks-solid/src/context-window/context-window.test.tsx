import { flush } from "solid-js";
import { render, screen, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithProps } from "../test-utils";
import { ContextWindow, type ContextPart } from "./context-window";

const PARTS: ContextPart[] = [
  { id: "system", label: "System prompt", tokens: 4200, locked: true },
  { id: "tools", label: "Tools", tokens: 12_800 },
  {
    id: "files",
    label: "Files",
    items: [
      { id: "schema", label: "schema.prisma", tokens: 9400 },
      { id: "billing", label: "billing.ts", tokens: 21_300 },
    ],
  },
  { id: "chat", label: "Conversation", tokens: 108_600, compact: 0.3 },
];

describe("ContextWindow", () => {
  it("names the group, reads the window out and opens a part from the keyboard", async () => {
    const user = userEvent.setup();
    render(() => <ContextWindow parts={PARTS} limit={200_000} model="claude-sonnet-5-5" />);
    flush();

    expect(screen.getByRole("group", { name: "Context window" })).toBeInTheDocument();
    expect(screen.getByText(/of 200K tokens used, 78 percent/)).toBeInTheDocument();
    expect(screen.getByText("78%")).toBeInTheDocument();
    expect(screen.getByText("claude-sonnet-5-5")).toBeInTheDocument();

    const files = screen.getByRole("button", { name: /Files/ });
    expect(files).toHaveAttribute("aria-expanded", "false");
    const fold = document.getElementById(files.getAttribute("aria-controls") ?? "");
    expect(fold).toHaveAttribute("inert");

    files.focus();
    await user.keyboard("{Enter}");
    flush();

    expect(files).toHaveAttribute("aria-expanded", "true");
    expect(fold).not.toHaveAttribute("inert");
    expect(screen.getByRole("button", { name: "Remove schema.prisma" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove billing.ts" })).toBeInTheDocument();
  });

  it("closes an open part with Space", async () => {
    const user = userEvent.setup();
    render(() => <ContextWindow parts={PARTS} limit={200_000} />);
    flush();

    const files = screen.getByRole("button", { name: /Files/ });
    files.focus();
    await user.keyboard("{ }");
    flush();
    expect(files).toHaveAttribute("aria-expanded", "true");

    items().forEach((node) => expect(node).toHaveAttribute("data-open"));
    await user.keyboard("{ }");
    flush();
    expect(files).toHaveAttribute("aria-expanded", "false");
  });

  it("removes an item inside the card and folds it away first", async () => {
    const user = userEvent.setup();
    render(() => <ContextWindow parts={PARTS} limit={200_000} />);
    flush();

    await user.click(screen.getByRole("button", { name: /Files/ }));
    flush();
    const billing = screen.getByRole("button", { name: "Remove billing.ts" });
    await user.click(billing);
    flush();

    expect(screen.getByText("billing.ts")).toBeInTheDocument();
    await vi.waitFor(() => expect(screen.queryByText("billing.ts")).not.toBeInTheDocument());
  });

  it("hands removals to onRemoveItem instead of changing itself", async () => {
    const user = userEvent.setup();
    const onRemoveItem = vi.fn();
    render(() => <ContextWindow parts={PARTS} limit={200_000} onRemoveItem={onRemoveItem} />);
    flush();

    await user.click(screen.getByRole("button", { name: /Files/ }));
    flush();
    await user.click(screen.getByRole("button", { name: "Remove schema.prisma" }));
    flush();

    await vi.waitFor(() => expect(onRemoveItem).toHaveBeenCalledWith("files", "schema"));
    expect(screen.getByText("schema.prisma")).toBeInTheDocument();
    expect(within(partByLabel("Files")).getByText("30.7K")).toBeInTheDocument();
  });

  it("shows the empty state once every item of a part is gone", async () => {
    const user = userEvent.setup();
    render(() => (
      <ContextWindow
        parts={[
          { id: "files", label: "Files", items: [{ id: "one", label: "one.ts", tokens: 1200 }] },
        ]}
        limit={200_000}
      />
    ));
    flush();

    await user.click(screen.getByRole("button", { name: /Files/ }));
    flush();
    await user.click(screen.getByRole("button", { name: "Remove one.ts" }));
    expect(await screen.findByText("Nothing attached")).toBeInTheDocument();
  });

  it("shimmers while compacting, then marks the button done", async () => {
    const user = userEvent.setup();
    const deferred = Promise.withResolvers<void>();
    const onCompact = vi.fn<(partId: string) => Promise<void>>(() => deferred.promise);
    render(() => <ContextWindow parts={PARTS} limit={200_000} onCompact={onCompact} />);
    flush();

    const button = screen.getByRole("button", { name: "Compact Conversation" });
    await user.click(button);
    flush();

    expect(onCompact).toHaveBeenCalledWith("chat");
    expect(button).toHaveAttribute("data-busy");
    expect(button).toBeDisabled();
    expect(button.querySelector(".ui-cwc__spinner")).not.toBeNull();
    expect(screen.getByText("Compacting…")).toBeInTheDocument();

    deferred.resolve();
    const done = await screen.findByRole(
      "button",
      { name: "Conversation is compacted" },
      { timeout: 3000 },
    );
    expect(done).toHaveAttribute("data-done");
    expect(done).toHaveTextContent("Compacted");
    expect(done).toBeDisabled();
  });

  it("shrinks the compacted part on its own without onCompact", async () => {
    const user = userEvent.setup();
    render(() => <ContextWindow parts={PARTS} limit={200_000} />);
    flush();

    await user.click(screen.getByRole("button", { name: "Compact Conversation" }));
    expect(
      await within(partByLabel("Conversation")).findByText("32.6K", undefined, { timeout: 3000 }),
    ).toBeInTheDocument();
  });

  it("lights a part and its cells while hovered", async () => {
    const user = userEvent.setup();
    render(() => <ContextWindow parts={PARTS} limit={200_000} />);
    flush();

    const part = screen.getByText("Tools").closest<HTMLElement>("li");
    expect(part).not.toBeNull();
    await user.hover(screen.getByText("Tools"));
    flush();

    expect(part).toHaveAttribute("data-hot");
    expect(screen.getByText("System prompt").closest("li")).toHaveAttribute("data-dim");
    const field = document.querySelector(".ui-cwc__field");
    expect(field).toHaveAttribute("data-hot");
    expect(field?.querySelectorAll("[data-on]").length).toBeGreaterThan(0);
    expect(within(part!).getByText("12.8K")).toBeInTheDocument();
  });

  it("turns the pill and the tray warm near the limit and full at the top", () => {
    const { rerender } = renderWithProps(
      (p) => <ContextWindow parts={p().parts} limit={p().limit} />,
      { parts: [{ id: "chat", label: "Chat", tokens: 170_000 }], limit: 200_000 },
    );
    flush();
    expect(document.querySelector(".ui-cwc")).toHaveAttribute("data-level", "warn");
    expect(screen.getByText("30K left")).toBeInTheDocument();

    rerender({ parts: [{ id: "chat", label: "Chat", tokens: 196_000 }], limit: 200_000 });
    expect(document.querySelector(".ui-cwc")).toHaveAttribute("data-level", "full");
    expect(document.querySelector(".ui-cwc__caption")?.textContent).toContain("Window is full");
  });

  it("runs the action from the tray", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(() => (
      <ContextWindow parts={PARTS} limit={200_000} action={{ label: "New chat", onClick }} />
    ));
    flush();

    await user.click(screen.getByRole("button", { name: "New chat" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("offers compaction only where the part allows it", () => {
    render(() => <ContextWindow parts={PARTS} limit={200_000} />);
    flush();

    expect(partByLabel("System prompt").querySelector(".ui-cwc__compact")).toBeNull();
    expect(partByLabel("Tools").querySelector(".ui-cwc__compact")).toBeNull();
    expect(partByLabel("Conversation").querySelector(".ui-cwc__compact")).not.toBeNull();
  });

  it("draws one cell per slot in the requested column layout", () => {
    render(() => <ContextWindow parts={PARTS} limit={200_000} cells={12} columns={6} />);
    flush();
    const field = document.querySelector<HTMLElement>(".ui-cwc__field");

    expect(field?.querySelectorAll(".ui-cwc__cell").length).toBe(12);
    expect(field?.style.getPropertyValue("--ui-cwc-cols")).toBe("6");
    expect(field?.style.getPropertyValue("--ui-cwc-cols-narrow")).toBe("8");
  });

  it("fades out the caption that was showing, not an older one", () => {
    const { rerender } = renderWithProps(
      (p) => <ContextWindow parts={p().parts} limit={p().limit} />,
      { parts: [{ id: "chat", label: "Chat", tokens: 170_000 }], limit: 200_000 },
    );
    flush();

    rerender({ parts: [{ id: "chat", label: "Chat", tokens: 172_000 }], limit: 200_000 });
    rerender({ parts: [{ id: "chat", label: "Chat", tokens: 196_000 }], limit: 200_000 });

    expect(document.querySelector(".ui-cwc__swap-item[data-out]")).toHaveTextContent("28K left");
  });
});

function items(): HTMLElement[] {
  return Array.from(document.querySelectorAll(".ui-cwc__fold--item"));
}

function partByLabel(label: string): HTMLElement {
  const part = Array.from(document.querySelectorAll<HTMLElement>(".ui-cwc__part")).find(
    (node) => node.querySelector(".ui-cwc__label-text")?.textContent === label,
  );
  if (!part) throw new Error(`No part labelled ${label}`);
  return part;
}
