import { render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { flush } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { TraceWaterfall, type TraceSpan } from "./trace-waterfall";

const run: TraceSpan = {
  id: "run",
  name: "Orchestrator",
  kind: "agent",
  status: "running",
  start: 0,
  input: "Launch the new pricing page by Friday",
  children: [
    {
      id: "plan",
      name: "Plan the launch",
      kind: "llm",
      status: "running",
      start: 900,
      model: "Opus 5.5",
      detail: "Opus 5.5",
      tokensIn: 2420,
      tokensOut: 880,
      cost: 0.03,
    },
  ],
};

const done: TraceSpan = {
  id: "run",
  name: "Orchestrator",
  kind: "agent",
  status: "done",
  start: 0,
  end: 9000,
  cost: 0.04,
  children: [
    {
      id: "plan",
      name: "Plan the launch",
      kind: "llm",
      status: "done",
      start: 100,
      end: 1200,
      cost: 0.01,
    },
    {
      id: "search",
      name: "web_search",
      kind: "tool",
      status: "done",
      start: 1300,
      end: 6000,
      cost: 0.02,
    },
  ],
};

const broken: TraceSpan = {
  id: "run",
  name: "Orchestrator",
  kind: "agent",
  status: "failed",
  start: 0,
  end: 4000,
  children: [
    {
      id: "lint",
      name: "check_tone",
      kind: "tool",
      status: "failed",
      start: 500,
      end: 3000,
      error: "The tone checker could not reach the glossary",
    },
  ],
};

function items() {
  return screen.getAllByRole("treeitem");
}

function item(name: RegExp | string) {
  return screen.getByRole("treeitem", { name });
}

function at(index: number) {
  const row = items()[index];
  if (!row) throw new Error(`No tree row at ${index}`);
  return row;
}

describe("TraceWaterfall", () => {
  it("renders one tree row per span with the run summary", () => {
    render(() => <TraceWaterfall root={run} now={1269} />);
    flush();

    expect(screen.getByRole("tree", { name: "Trace" })).toBeTruthy();
    expect(items()).toHaveLength(2);
    expect(screen.getAllByText(/\$0\.03/).length).toBeGreaterThan(0);
    expect(screen.getByText("3.3k")).toBeTruthy();
    expect(screen.getAllByText("1.3s").length).toBeGreaterThan(0);
    expect(screen.getByText("Live")).toBeTruthy();
    expect(
      screen.getByRole("treeitem", {
        name: "Orchestrator, Agent run, Running, 1.3s · $0.03",
      }),
    ).toBeTruthy();
    expect(at(1).getAttribute("aria-level")).toBe("2");
    expect(at(0).getAttribute("aria-expanded")).toBe("true");
  });

  it("keeps one row in the tab order and moves focus with the arrow keys", async () => {
    const user = userEvent.setup();
    render(() => <TraceWaterfall root={run} now={1269} />);
    flush();

    const first = at(0);
    const second = at(1);
    expect(first.tabIndex).toBe(0);
    expect(second.tabIndex).toBe(-1);

    await user.tab();
    flush();
    expect(document.activeElement).toBe(first);

    await user.keyboard("{ArrowDown}");
    flush();
    expect(document.activeElement).toBe(second);
    expect(second.tabIndex).toBe(0);
    expect(first.tabIndex).toBe(-1);

    await user.keyboard("{Home}");
    flush();
    expect(document.activeElement).toBe(first);

    await user.keyboard("{End}");
    flush();
    expect(document.activeElement).toBe(second);
  });

  it("folds a span with ArrowLeft and shows its children again with ArrowRight", async () => {
    const user = userEvent.setup();
    render(() => <TraceWaterfall root={run} now={1269} />);
    flush();

    await user.tab();
    flush();
    await user.keyboard("{ArrowLeft}");
    flush();

    await waitFor(() => expect(items()).toHaveLength(1));

    const folded = item(/Orchestrator/);
    expect(folded.hasAttribute("data-folded")).toBe(true);
    expect(folded.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("+1")).toBeTruthy();

    await user.keyboard("{ArrowRight}");
    flush();
    await waitFor(() => expect(items()).toHaveLength(2));
    expect(item(/Orchestrator/).getAttribute("aria-expanded")).toBe("true");
  });

  it("reports the fold through onCollapsedChange", async () => {
    const user = userEvent.setup();
    const onCollapsedChange = vi.fn();
    render(() => <TraceWaterfall root={run} now={1269} onCollapsedChange={onCollapsedChange} />);
    flush();

    await user.tab();
    flush();
    await user.keyboard("{ArrowLeft}");
    flush();
    expect(onCollapsedChange).toHaveBeenCalledWith(["run"]);
  });

  it("opens the details on Enter and closes them on Escape, back on the row", async () => {
    const user = userEvent.setup();
    render(() => <TraceWaterfall root={run} now={1269} />);
    flush();

    await user.tab();
    flush();
    await user.keyboard("{Enter}");
    flush();

    const dialog = screen.getByRole("dialog", { name: "Orchestrator details" });
    expect(dialog).toBeTruthy();
    expect(screen.getByText("Agent run")).toBeTruthy();
    expect(document.activeElement).toBe(at(0));

    await user.keyboard("{Escape}");
    flush();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(at(0));
  });

  it("marks the slowest finished call", () => {
    render(() => <TraceWaterfall root={done} now={9000} />);
    flush();
    expect(screen.getAllByText("Slowest").length).toBeGreaterThan(0);
    expect(item(/web_search, Tool call, Done/).getAttribute("data-kind")).toBe("tool");
  });

  it("shows the failure and its error inside the details window", async () => {
    const user = userEvent.setup();
    render(() => <TraceWaterfall root={broken} now={4000} />);
    flush();

    const failed = item(/check_tone/);
    expect(failed.getAttribute("data-status")).toBe("failed");

    await user.click(failed);
    flush();
    expect(screen.getByRole("dialog", { name: "check_tone details" })).toBeTruthy();
    expect(screen.getByText("The tone checker could not reach the glossary")).toBeTruthy();
    expect(screen.getAllByText("Failed").length).toBeGreaterThan(1);
  });

  it("falls back to a colour swatch when a span has no icon", () => {
    const { container } = render(() => <TraceWaterfall root={run} now={1269} />);
    flush();
    expect(container.querySelectorAll(".ui-trwc__swatch")).toHaveLength(2);
    expect(container.querySelectorAll(".ui-trwc__bar")).toHaveLength(2);
  });

  it("closes the details with the close button", async () => {
    const user = userEvent.setup();
    render(() => <TraceWaterfall root={run} now={1269} />);
    flush();

    await user.click(at(0));
    flush();
    expect(screen.getByRole("dialog")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Close details" }));
    flush();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
