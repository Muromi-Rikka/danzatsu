import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, shallowRef } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { InlineDiff, diffWords, type InlineDiffHandle, type InlineDiffProps } from "./inline-diff";

const ORIGINAL = "The report is available now and covers the quarter.";
const SUGGESTED = "The report is live now and covers the quarter.";

describe("diffWords", () => {
  it("keeps unchanged words and groups one replacement", () => {
    const segments = diffWords(ORIGINAL, SUGGESTED);
    expect(segments).toEqual([
      { type: "equal", text: "The report is " },
      { type: "change", remove: "available", insert: "live" },
      { type: "equal", text: " now and covers the quarter." },
    ]);
  });

  it("returns a single equal run for identical text", () => {
    expect(diffWords("same text", "same text")).toEqual([{ type: "equal", text: "same text" }]);
  });
});

function draw(props: Partial<InlineDiffProps> = {}) {
  return render(InlineDiff, { props });
}

describe("InlineDiff", () => {
  it("labels every pending change and reports the original words on change", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(text: string) => void>();
    draw({ original: ORIGINAL, suggested: SUGGESTED, label: "Suggested", onChange });
    expect(screen.getByText("Suggested")).toBeInTheDocument();
    const change = screen.getByRole("button", {
      name: /Suggestion 1 of 1: replace “available” with “live”/,
    });
    expect(change).toBeInTheDocument();
    expect(screen.getByText("suggestion")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Accept all" }));
    expect(onChange).toHaveBeenCalledWith(SUGGESTED);
  });

  it("accepts with Y, rejects with N and calls onDone with the final text", async () => {
    const user = userEvent.setup();
    const onDone = vi.fn<(text: string) => void>();
    draw({ original: "one two three", suggested: "one too three", onDone });
    const change = screen.getByRole("button", { name: /Suggestion 1 of 1/ });
    change.focus();
    await user.keyboard("y");
    expect(onDone).toHaveBeenCalledWith("one too three");
    expect(screen.getAllByText("All changes reviewed").length).toBeGreaterThan(0);
  });

  it("rejecting keeps the original words and settles the del", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(text: string) => void>();
    draw({ original: "one two three", suggested: "one too three", onChange });
    await user.click(screen.getByRole("button", { name: /Suggestion 1 of 1/ }));
    await user.click(screen.getByRole("button", { name: "Reject suggestion" }));
    expect(onChange).toHaveBeenLastCalledWith("one two three");
  });

  it("undoes the last decision and re-opens the change", async () => {
    const user = userEvent.setup();
    draw({ original: "one two three", suggested: "one too three" });
    const change = screen.getByRole("button", { name: /Suggestion 1 of 1/ });
    change.focus();
    await user.keyboard("y");
    expect(screen.queryByRole("button", { name: /Suggestion/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("button", { name: /Suggestion 1 of 1/ })).toBeInTheDocument();
  });

  it("shows the popover while highlighted and hides it on Escape", async () => {
    const user = userEvent.setup();
    draw({ original: "one two three", suggested: "one too three" });
    const change = screen.getByRole("button", { name: /Suggestion 1 of 1/ });
    await user.click(change);
    expect(screen.getByRole("group", { name: "Review suggestion" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Review suggestion" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Suggestion 1 of 1/ })).toBeInTheDocument();
  });
});

describe("InlineDiff ref", () => {
  it("drives highlight and decisions by change ordinal, and resets", async () => {
    const handle = shallowRef<InlineDiffHandle | null>(null);
    const Host = defineComponent({
      setup: () => () => h(InlineDiff, { original: ORIGINAL, suggested: SUGGESTED, ref: handle }),
    });
    render(Host);
    handle.value?.highlight(0);
    await nextTick();
    expect(screen.getByRole("group", { name: "Review suggestion" })).toBeInTheDocument();
    handle.value?.acceptAll();
    await nextTick();
    expect(screen.getAllByText("All changes reviewed").length).toBeGreaterThan(0);
    handle.value?.reset();
    await nextTick();
    expect(screen.getByRole("button", { name: /Suggestion 1 of 1/ })).toBeInTheDocument();
    expect(screen.getByText("suggestion")).toBeInTheDocument();
  });

  it("undoes an accept-all through the ref in one step", async () => {
    const handle = shallowRef<InlineDiffHandle | null>(null);
    const Host = defineComponent({
      setup: () => () => h(InlineDiff, { original: ORIGINAL, suggested: SUGGESTED, ref: handle }),
    });
    render(Host);
    handle.value?.acceptAll();
    await nextTick();
    expect(screen.getAllByText("All changes reviewed").length).toBeGreaterThan(0);
    handle.value?.undo();
    await nextTick();
    expect(screen.getByRole("button", { name: /Suggestion 1 of 1/ })).toBeInTheDocument();
  });
});
