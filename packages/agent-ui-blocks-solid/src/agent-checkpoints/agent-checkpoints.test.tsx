import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { renderWithProps } from "../test-utils";
import { AgentCheckpoints, lanesOf, pathTo, type Checkpoint } from "./agent-checkpoints";

const checkpoints: Checkpoint[] = [
  { id: "c1", title: "Read the brief", at: 9_000 },
  { id: "c2", parent: "c1", title: "Built the pricing table", files: 3, at: 64_000 },
  { id: "c3", parent: "c2", title: "Tests failing – 4 of 12", status: "failed", at: 131_000 },
  { id: "c4", parent: "c2", title: "Switched to Stripe Elements", status: "running", at: 169_000 },
];

const row = (name: RegExp | string) => screen.getByRole("listitem", { name });

describe("AgentCheckpoints", () => {
  it("lays the run out as lanes and marks the head", () => {
    render(() => <AgentCheckpoints checkpoints={checkpoints} head="c4" task="Checkout rebuild" />);
    flush();

    expect(screen.getByRole("list", { name: "Checkpoints" })).toBeInTheDocument();
    expect(row(/Switched to Stripe Elements, attempt 2, running, current/)).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(row("Built the pricing table")).toBeInTheDocument();
    expect(row(/Tests failing – 4 of 12, failed, left behind/)).toBeInTheDocument();
    expect(screen.getByText("4 checkpoints · 2 attempts")).toBeInTheDocument();
    expect(screen.getByText("Attempt 2")).toBeInTheDocument();
    expect(lanesOf(checkpoints).laneCount).toBe(2);
    expect(pathTo("c4", checkpoints)).toEqual(["c4", "c2", "c1"]);
  });

  it("gives the run one tab stop, on the head", () => {
    render(() => <AgentCheckpoints checkpoints={checkpoints} head="c4" />);
    flush();

    expect(row(/Read the brief/)).toHaveAttribute("tabindex", "-1");
    expect(row(/Switched to Stripe Elements/)).toHaveAttribute("tabindex", "0");
  });

  it("rewinds with Enter and with Space", async () => {
    const user = userEvent.setup();
    const onRewind = vi.fn();
    render(() => <AgentCheckpoints checkpoints={checkpoints} head="c4" onRewind={onRewind} />);
    flush();

    row(/Built the pricing table/).focus();
    await user.keyboard("{Enter}");
    expect(onRewind).toHaveBeenCalledWith(expect.objectContaining({ id: "c2" }));

    row(/Read the brief/).focus();
    await user.keyboard(" ");
    expect(onRewind).toHaveBeenLastCalledWith(expect.objectContaining({ id: "c1" }));
  });

  it("does not rewind from the current checkpoint", async () => {
    const user = userEvent.setup();
    const onRewind = vi.fn();
    render(() => <AgentCheckpoints checkpoints={checkpoints} head="c4" onRewind={onRewind} />);
    flush();

    const current = row(/Switched to Stripe Elements/);
    expect(within(current).queryByText("Rewind")).not.toBeInTheDocument();
    current.focus();
    await user.keyboard("{Enter}");
    expect(onRewind).not.toHaveBeenCalled();
  });

  it("rewinds from the pointer shortcut", async () => {
    const user = userEvent.setup();
    const onRewind = vi.fn();
    render(() => <AgentCheckpoints checkpoints={checkpoints} head="c4" onRewind={onRewind} />);
    flush();

    const target = row(/Read the brief/);
    await user.click(within(target).getByText("Rewind"));
    expect(onRewind).toHaveBeenCalledWith(expect.objectContaining({ id: "c1" }));
  });

  it("moves between checkpoints with the arrow keys and Home/End", async () => {
    const user = userEvent.setup();
    render(() => <AgentCheckpoints checkpoints={checkpoints} head="c4" />);
    flush();

    row(/Read the brief/).focus();
    await user.keyboard("{End}");
    flush();
    const last = row(/Switched to Stripe Elements/);
    expect(last).toHaveFocus();
    expect(last).toHaveAttribute("tabindex", "0");
    await user.keyboard("{Home}");
    flush();
    expect(row(/Read the brief/)).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    flush();
    expect(row(/Built the pricing table/)).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    flush();
    expect(row(/Read the brief/)).toHaveFocus();
  });

  it("names the totals politely and formats cost", () => {
    render(() => (
      <AgentCheckpoints
        checkpoints={[
          { id: "a", title: "Plan", cost: 0.12 },
          { id: "b", parent: "a", title: "Build", cost: 0.3, status: "stopped" },
        ]}
        renderCost={(amount) => `${amount.toFixed(2)} USD`}
      />
    ));
    flush();

    expect(screen.getByText("2 checkpoints · 0.42 USD")).toBeInTheDocument();
    expect(row("Build, stopped, current")).toBeInTheDocument();
    expect(screen.getByText("Stopped")).toBeInTheDocument();
  });

  it("badges a failed checkpoint", () => {
    render(() => <AgentCheckpoints checkpoints={checkpoints} head="c2" />);
    flush();

    expect(screen.getByText("Failed")).toBeInTheDocument();
  });

  it("scrolls at fourteen checkpoints and keeps the head in view", () => {
    const many: Checkpoint[] = Array.from({ length: 16 }, (_, index) => ({
      id: `c${index + 1}`,
      parent: index === 0 ? undefined : `c${index}`,
      title: `Step ${index + 1}`,
    }));
    const { rerender } = renderWithProps<{ checkpoints: Checkpoint[]; head?: string }>(
      (p) => <AgentCheckpoints {...p()} />,
      { checkpoints: many.slice(0, 13) },
    );
    flush();
    expect(screen.getByRole("list", { name: "Checkpoints" })).not.toHaveAttribute("data-scrolls");

    rerender({ checkpoints: many, head: "c16" });
    expect(screen.getByRole("list", { name: "Checkpoints" })).toHaveAttribute("data-scrolls");
    expect(row(/Step 16/)).toHaveAttribute("aria-current", "step");
  });

  it("says so when there is nothing to rewind to", () => {
    render(() => <AgentCheckpoints checkpoints={[]} />);
    flush();

    expect(screen.getByText("No checkpoints yet")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});
