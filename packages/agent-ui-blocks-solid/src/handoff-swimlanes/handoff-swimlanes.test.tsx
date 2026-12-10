import { flush } from "solid-js";
import { render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { HandoffSwimlanes, type SwimLane, type SwimTask } from "./handoff-swimlanes";

const lanes: SwimLane[] = [
  { id: "you", name: "You", kind: "person", role: "Owner" },
  { id: "planner", name: "Planner", role: "Splits the work" },
  { id: "vercel", name: "Vercel", kind: "tool", role: "Deploys" },
];

const tasks: SwimTask[] = [
  { id: "start", lane: "you", title: "Ship the billing fix", kind: "start" },
  {
    id: "plan",
    lane: "planner",
    title: "Split into tasks",
    status: "done",
    duration: "14s",
    after: ["start"],
  },
  {
    id: "approve",
    lane: "you",
    title: "Approve deploy",
    kind: "gate",
    status: "waiting",
    detail: "Two files touch billing.",
    after: ["plan"],
  },
  {
    id: "deploy",
    lane: "vercel",
    title: "Deploy to production",
    status: "active",
    after: ["approve"],
  },
];

describe("HandoffSwimlanes", () => {
  it("draws a box in every lane and states the run", () => {
    render(() => <HandoffSwimlanes lanes={lanes} tasks={tasks} />);
    flush();
    expect(screen.getByRole("button", { name: "Split into tasks – Planner, Done" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Deploy to production – Vercel, Running" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Start – Ship the billing fix – You, Done" }),
    ).toBeTruthy();
    expect(screen.getByRole("status").getAttribute("data-state")).toBe("waiting");
    expect(screen.getByRole("status").textContent).toContain("Waiting for you");
  });

  it("opens a task card from the keyboard and closes it with Escape", async () => {
    const user = userEvent.setup();
    render(() => <HandoffSwimlanes lanes={lanes} tasks={tasks} />);
    flush();
    const plan = screen.getByRole("button", { name: "Split into tasks – Planner, Done" });
    plan.focus();
    await user.keyboard("{Enter}");
    flush();
    const card = screen.getByRole("dialog", { name: "Split into tasks" });
    expect(card.textContent).toContain("From");
    expect(card.textContent).toContain("You");
    expect(card.textContent).toContain("To");
    expect(card.textContent).toContain("Planner");
    expect(card.textContent).toContain("Splits the work");
    expect(plan.getAttribute("aria-expanded")).toBe("true");
    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("dialog", { name: "Split into tasks" })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(plan));
    expect(plan.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens a lane card with the steps it owns", async () => {
    const user = userEvent.setup();
    render(() => <HandoffSwimlanes lanes={lanes} tasks={tasks} />);
    flush();
    const lane = screen.getByRole("button", { name: "Vercel, Deploys – 1 task" });
    await user.click(lane);
    flush();
    const card = screen.getByRole("dialog", { name: "Vercel" });
    expect(card.textContent).toContain("Tool");
    expect(card.textContent).toContain("Deploys");
    expect(card.textContent).toContain("Working");
    expect(card.textContent).toContain("Tasks");
    expect(card.textContent).toContain("Handed to it");
    expect(card.textContent).toContain("Handed on");
    expect(lane.getAttribute("aria-expanded")).toBe("true");
  });

  it("puts focus on Approve for a waiting gate and reports the decision", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn<(task: SwimTask) => void>();
    render(() => <HandoffSwimlanes lanes={lanes} tasks={tasks} onApprove={onApprove} />);
    flush();
    const gate = screen.getByRole("button", { name: "Approve deploy – You, Waiting" });
    gate.focus();
    await user.keyboard("{Enter}");
    flush();
    const approve = await screen.findByRole("button", { name: "Approve" });
    await waitFor(() => expect(document.activeElement).toBe(approve));
    await user.click(approve);
    flush();
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onApprove.mock.calls[0]?.[0]?.id).toBe("approve");
    expect(screen.queryByRole("dialog", { name: "Approve deploy" })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(gate));
  });

  it("reports the opened task and null again when it closes", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn<(task: SwimTask | null) => void>();
    render(() => <HandoffSwimlanes lanes={lanes} tasks={tasks} onSelect={onSelect} />);
    flush();
    const plan = screen.getByRole("button", { name: "Split into tasks – Planner, Done" });
    await user.click(plan);
    flush();
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "plan" }));
    await user.keyboard("{Escape}");
    flush();
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("reports a failed run", () => {
    const failed = tasks.map((task) =>
      task.id === "deploy" ? Object.assign({}, task, { status: "failed" as const }) : task,
    );
    render(() => <HandoffSwimlanes lanes={lanes} tasks={failed} />);
    flush();
    expect(screen.getByRole("status").getAttribute("data-state")).toBe("failed");
    expect(
      screen.getByRole("button", { name: "Deploy to production – Vercel, Failed" }),
    ).toBeTruthy();
  });

  it("drops tasks in a lane that does not exist and starts new branches with after", () => {
    const many: SwimTask[] = [
      { id: "a", lane: "planner", title: "Alpha", status: "done" },
      { id: "b", lane: "nobody", title: "Ghost" },
      { id: "c", lane: "vercel", title: "Beta", after: [] },
    ];
    render(() => <HandoffSwimlanes lanes={lanes} tasks={many} />);
    flush();
    expect(screen.queryByRole("button", { name: /Ghost/ })).toBeNull();
    const alpha = screen.getByRole("button", { name: "Alpha – Planner, Done" });
    const beta = screen.getByRole("button", { name: "Beta – Vercel, Queued" });
    expect(beta.parentElement).toBe(alpha.parentElement);
    expect(beta.style.left).toBe(alpha.style.left);
    expect(beta.style.top).not.toBe(alpha.style.top);
    expect(screen.getByText("1 of 2")).toBeTruthy();
  });

  it("reads an empty chart out loud", () => {
    render(() => <HandoffSwimlanes lanes={[]} tasks={[]} />);
    flush();
    expect(screen.getByText("Nothing to hand over yet")).toBeTruthy();
  });
});
