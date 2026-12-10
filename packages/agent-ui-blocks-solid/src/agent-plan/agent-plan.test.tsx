/* oxlint-disable typescript/no-unnecessary-type-assertion */

import { flush } from "solid-js";
import { render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AgentPlan, type AgentPlanProps, type PlanStep } from "./agent-plan";
import { renderWithProps } from "../test-utils";

const steps: PlanStep[] = [
  { id: "1", title: "Map the routes", tool: "grep" },
  { id: "2", title: "Write migrations" },
  { id: "3", title: "Verify" },
];

const running: PlanStep[] = [
  { id: "1", title: "Map the routes", status: "done", duration: 4200 },
  { id: "2", title: "Write migrations", status: "active" },
  { id: "3", title: "Verify", status: "pending" },
];

function rows() {
  return screen.getAllByRole("listitem");
}

describe("AgentPlan", () => {
  it("renders the plan as an ordered list labelled with its title", () => {
    render(() => <AgentPlan steps={steps} title="Refactor billing" />);
    flush();
    expect(screen.getByRole("list", { name: "Plan: Refactor billing" })).toBeInTheDocument();
    expect(rows()).toHaveLength(3);
    expect(screen.getByText("Plan · 3 steps")).toBeInTheDocument();
  });

  it("renames a step with Enter, and Enter again saves", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(steps: PlanStep[]) => void>();
    render(() => <AgentPlan steps={steps} onChange={onChange} />);
    flush();

    rows()[1]?.focus();
    await user.keyboard("{Enter}");
    flush();
    const field = screen.getByRole("textbox", { name: "Step title" }) as HTMLInputElement;
    expect(field).toHaveValue("Write migrations");

    await user.clear(field);
    await user.type(field, "Write the migration{Enter}");
    flush();

    expect(onChange).toHaveBeenCalledTimes(1);
    const next = onChange.mock.calls[0]?.[0] ?? [];
    expect(next.map((step) => step.title)).toEqual([
      "Map the routes",
      "Write the migration",
      "Verify",
    ]);
    expect(screen.queryByRole("textbox", { name: "Step title" })).not.toBeInTheDocument();
  });

  it("abandons an edit on Escape", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(steps: PlanStep[]) => void>();
    render(() => <AgentPlan steps={steps} onChange={onChange} />);
    flush();

    await user.dblClick(screen.getByText("Verify"));
    flush();
    await user.type(screen.getByRole("textbox", { name: "Step title" }), "Nope{Escape}");
    flush();

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("Verify")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Step title" })).not.toBeInTheDocument();
  });

  it("reorders steps with Alt+ArrowDown and announces the move", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(steps: PlanStep[]) => void>();
    render(() => <AgentPlan steps={steps} onChange={onChange} />);
    flush();

    rows()[0]?.focus();
    await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
    flush();

    const next = onChange.mock.calls[0]?.[0] ?? [];
    expect(next.map((step) => step.id)).toEqual(["2", "1", "3"]);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Moved 'Map the routes' to position 2 of 3",
    );
  });

  it("moves focus between steps with the arrow keys", async () => {
    const user = userEvent.setup();
    render(() => <AgentPlan steps={steps} />);
    flush();

    rows()[0]?.focus();
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(rows()[1]);

    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(rows()[0]);
  });

  it("removes the focused step with Delete", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(steps: PlanStep[]) => void>();
    render(() => <AgentPlan steps={steps} onChange={onChange} />);
    flush();

    rows()[1]?.focus();
    await user.keyboard("{Delete}");
    flush();

    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    flush();
    const next = onChange.mock.calls[0]?.[0] ?? [];
    expect(next.map((step) => step.id)).toEqual(["1", "3"]);
    expect(screen.getByRole("status")).toHaveTextContent("Removed 'Write migrations'");
  });

  it("adds a step at the end from the Add step field", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(steps: PlanStep[]) => void>();
    render(() => <AgentPlan steps={steps} onChange={onChange} />);
    flush();

    const field = screen.getByRole("textbox", { name: "Add a step at the end" });
    await user.type(field, "Notify the team{Enter}");
    flush();

    const next = onChange.mock.calls[0]?.[0] ?? [];
    expect(next).toHaveLength(4);
    expect(next[3]?.title).toBe("Notify the team");
    expect(field).toHaveValue("");
  });

  it("hands the final order to onRun and swaps the tray with Cancel", async () => {
    const user = userEvent.setup();
    const onRun = vi.fn();
    const onCancel = vi.fn();
    const { rerender } = renderWithProps<AgentPlanProps>((p) => <AgentPlan {...p()} />, {
      steps,
      onRun,
      onCancel,
    });
    flush();

    await user.click(screen.getByRole("button", { name: "Run plan" }));
    expect(onRun).toHaveBeenCalledWith(steps);

    rerender({ steps, status: "running", onRun, onCancel });
    flush();
    expect(screen.queryByRole("button", { name: "Run plan" })).not.toBeInTheDocument();
    expect(document.querySelector(".ui-plc__tail")).toHaveAttribute("inert");
    expect(screen.getByText("Running · 1 of 3")).toBeInTheDocument();
  });

  it("marks the running step and reports its status as text", () => {
    render(() => <AgentPlan steps={running} status="running" />);
    flush();

    expect(rows()[1]).toHaveAttribute("aria-current", "step");
    expect(rows()[1]).toHaveAttribute("data-step", "active");
    expect(screen.getByText(", In progress")).toBeInTheDocument();
    expect(rows()[0]).toHaveAttribute("data-step", "done");
    expect(rows()[1]).not.toHaveAttribute("tabindex");
  });

  it("shows the error and offers Retry from here on a failed step", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(() => (
      <AgentPlan
        status="running"
        onRetry={onRetry}
        steps={[
          { id: "a", title: "Snapshot the schema", status: "done", duration: 2100 },
          {
            id: "b",
            title: "Apply migration 0042",
            status: "failed",
            error: "duplicate column name: stripe_id",
          },
          { id: "c", title: "Verify", status: "pending" },
        ]}
      />
    ));
    flush();

    expect(screen.getByText("duplicate column name: stripe_id")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry from here" }));
    expect(onRetry).toHaveBeenCalledWith("b");
  });

  it("offers Run again once the plan is done", async () => {
    const user = userEvent.setup();
    const onRun = vi.fn();
    render(() => (
      <AgentPlan
        status="done"
        onRun={onRun}
        steps={[
          { id: "a", title: "Snapshot", status: "done", duration: 2100 },
          { id: "b", title: "Apply", status: "done", duration: 900 },
        ]}
      />
    ));
    flush();

    expect(screen.getByText("Done in 3s")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Run again" }));
    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it("does not edit while the plan is running", async () => {
    const user = userEvent.setup();
    render(() => <AgentPlan steps={running} status="running" />);
    flush();

    rows()[0]?.focus();
    await user.keyboard("{Enter}");
    flush();
    expect(screen.queryByRole("textbox", { name: "Step title" })).not.toBeInTheDocument();
  });

  it("stops at the failed step and hides the run clock", () => {
    render(() => (
      <AgentPlan
        status="running"
        steps={[
          { id: "a", title: "Snapshot", status: "done", duration: 1200 },
          { id: "b", title: "Apply", status: "failed", error: "Connection reset" },
          { id: "c", title: "Verify", status: "pending" },
        ]}
      />
    ));
    flush();

    expect(screen.getByText("Stopped · step 2 failed")).toBeInTheDocument();
    expect(document.querySelector(".ui-plc__elapsed")).toBeNull();
  });

  it("keeps tenths in a step's own span and marks finished time as took", () => {
    render(() => (
      <AgentPlan
        status="done"
        steps={[{ id: "a", title: "Map the routes", status: "done", duration: 1300 }]}
      />
    ));
    flush();

    expect(screen.getByText("1.3s")).toBeInTheDocument();
    expect(document.querySelector(".ui-plc__time--done .ui-plc__sr")?.textContent).toBe("took ");
  });

  it("measures a step that finishes without a duration", async () => {
    const { rerender } = renderWithProps<AgentPlanProps>((p) => <AgentPlan {...p()} />, {
      status: "running",
      steps: [{ id: "a", title: "Map the routes", status: "active" }],
    });
    flush();
    const { promise, resolve } = Promise.withResolvers<void>();
    setTimeout(resolve, 120);
    await promise;

    rerender({
      status: "running",
      steps: [{ id: "a", title: "Map the routes", status: "done" }],
    });
    flush();

    await waitFor(() =>
      expect(document.querySelector(".ui-plc__time--done")?.textContent).toMatch(
        /^took \d+\.\d+s$/,
      ),
    );
  });

  it("hides the estimate once the plan runs", () => {
    const { rerender } = renderWithProps<AgentPlanProps>((p) => <AgentPlan {...p()} />, {
      steps,
      estimate: "~2 min",
    });
    flush();
    expect(screen.getByText("~2 min")).toBeInTheDocument();

    rerender({ steps, status: "running", estimate: "~2 min" });
    flush();
    expect(screen.queryByText("~2 min")).not.toBeInTheDocument();
  });

  it("announces the run starting, each settled step and the finished plan", () => {
    const pending = [
      { id: "a", title: "Map the routes", status: "pending" as const },
      { id: "b", title: "Write migrations", status: "pending" as const },
    ];
    const { rerender } = renderWithProps<AgentPlanProps>((p) => <AgentPlan {...p()} />, {
      steps: pending,
    });
    flush();

    rerender({ steps: pending, status: "running" });
    flush();
    expect(screen.getByRole("status")).toHaveTextContent("Running plan");

    rerender({
      status: "running",
      steps: [
        { id: "a", title: "Map the routes", status: "done", duration: 1200 },
        { id: "b", title: "Write migrations", status: "active" },
      ],
    });
    flush();
    expect(screen.getByRole("status")).toHaveTextContent("Step 1 done: Map the routes");

    rerender({
      status: "running",
      steps: [
        { id: "a", title: "Map the routes", status: "done", duration: 1200 },
        { id: "b", title: "Write migrations", status: "failed", error: "Connection reset" },
      ],
    });
    flush();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Step 2 failed: Write migrations. Connection reset",
    );

    rerender({
      status: "done",
      steps: [
        { id: "a", title: "Map the routes", status: "done", duration: 1200 },
        { id: "b", title: "Write migrations", status: "done", duration: 900 },
      ],
    });
    flush();

    expect(screen.getByRole("status")).toHaveTextContent("Plan done in");
  });
});
