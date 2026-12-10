import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen, waitFor, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { renderWithProps } from "../test-utils";
import { AgentTrail, type TrackStep } from "./agent-trail";

const NOW = 1_764_000_000_000;

const steps: TrackStep[] = [
  { id: "read", title: "Read the spec", state: "done", duration: 8000 },
  {
    id: "patch",
    title: "Patch the parser",
    state: "running",
    status: "Editing",
    startedAt: NOW - 21_000,
    substeps: Array.from({ length: 9 }, (_, index) => ({
      id: `s${index}`,
      title: `Substep ${index + 1}`,
      state:
        index < 7 ? ("done" as const) : index === 7 ? ("running" as const) : ("pending" as const),
      detail: `file-${index}.ts`,
    })),
  },
  { id: "merge", title: "Merge it", state: "waiting", gate: true, ask: "Ship it to main?" },
  { id: "pr", title: "Open a pull request", state: "pending", gate: true },
];

const runningRow = () => screen.getByRole("button", { name: /Patch the parser/ });

const stepItem = (index: number): HTMLElement | null =>
  document.querySelectorAll<HTMLElement>(".ui-atrc__step").item(index);

describe("AgentTrail", () => {
  it("names the list after the task and counts the finished steps", () => {
    render(() => (
      <AgentTrail steps={steps} title="Nightly run" agent={{ name: "Kestrel" }} now={NOW} />
    ));
    flush();

    expect(screen.getByText("1/4")).toBeInTheDocument();
    expect(screen.getByLabelText("1 of 4 steps done")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Nightly run" })).toBeInTheDocument();
    expect(screen.getByText("8s")).toBeInTheDocument();
    expect(screen.getByText("21s")).toBeInTheDocument();
  });

  it("opens the running step and folds a long sub-step list around it", () => {
    render(() => <AgentTrail steps={steps} now={NOW} />);
    flush();

    const list = screen.getByRole("list", { name: "Trail" });
    expect(runningRow()).toHaveAttribute("aria-expanded", "true");
    expect(within(list).getByText("Substep 8")).toBeInTheDocument();
    expect(within(list).queryByText("Substep 1")).not.toBeInTheDocument();
    expect(within(list).getByRole("button", { name: /4 earlier/ })).toBeInTheDocument();
  });

  it("shows every sub-step from the fold row and folds them again, keeping focus", async () => {
    const user = userEvent.setup();
    render(() => <AgentTrail steps={steps} now={NOW} />);
    flush();

    const earlier = screen.getByRole("button", { name: /4 earlier/ });
    earlier.focus();
    await user.keyboard("{Enter}");
    flush();

    expect(screen.getByText("Substep 1")).toBeInTheDocument();
    const fewer = screen.getByRole("button", { name: /Show fewer/ });
    expect(fewer).toHaveFocus();

    await user.keyboard("{Enter}");
    flush();
    expect(screen.queryByText("Substep 1")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /4 earlier/ })).toHaveFocus();
  });

  it("toggles the sub-steps from the keyboard and marks closed ones inert", async () => {
    const user = userEvent.setup();
    render(() => <AgentTrail steps={steps} now={NOW} />);
    flush();

    runningRow().focus();
    await user.keyboard("{Enter}");
    flush();

    const subs = document.querySelector(".ui-atrc__subs");
    expect(subs).not.toHaveAttribute("data-open");
    expect(subs).toHaveAttribute("inert");
    expect(runningRow()).toHaveAttribute("aria-expanded", "false");

    await user.keyboard(" ");
    flush();
    expect(subs).toHaveAttribute("data-open", "true");
    expect(subs).not.toHaveAttribute("inert");
    expect(runningRow()).toHaveAttribute("aria-expanded", "true");
  });

  it("opens the answer panel from Needs you, focuses Approve and closes on Esc", async () => {
    const user = userEvent.setup();
    render(() => <AgentTrail steps={steps} now={NOW} onApprove={() => {}} onDecline={() => {}} />);
    flush();

    const needs = screen.getByRole("button", { name: /Needs you/ });
    await user.click(needs);
    flush();

    expect(screen.getByText("Ship it to main?")).toBeInTheDocument();
    expect(document.querySelector(".ui-atrc__ask")).toHaveAttribute("data-open", "true");
    expect(screen.getByRole("button", { name: "Approve" })).toHaveFocus();

    await user.keyboard("{Escape}");
    flush();
    expect(document.querySelector(".ui-atrc__ask")).not.toHaveAttribute("data-open");
    expect(needs).toHaveFocus();
  });

  it("routes approve and decline to the callbacks", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const onDecline = vi.fn();
    render(() => (
      <AgentTrail steps={steps} now={NOW} onApprove={onApprove} onDecline={onDecline} />
    ));
    flush();

    await user.click(screen.getByRole("button", { name: /Needs you/ }));
    flush();
    await user.click(screen.getByRole("button", { name: "Approve" }));
    flush();
    expect(onApprove).toHaveBeenCalledWith(expect.objectContaining({ id: "merge" }));

    await user.click(screen.getByRole("button", { name: /Needs you/ }));
    flush();
    await user.click(screen.getByRole("button", { name: "Decline" }));
    flush();
    expect(onDecline).toHaveBeenCalledWith(expect.objectContaining({ id: "merge" }));
  });

  it("keeps the gate badge until the step is reached", () => {
    render(() => <AgentTrail steps={steps} now={NOW} />);
    flush();

    expect(screen.getByText("Approval")).toBeInTheDocument();
    expect(stepItem(0)).toHaveAttribute("data-state", "done");
    expect(stepItem(1)).toHaveAttribute("data-open", "true");
    expect(stepItem(1)).toHaveAttribute("data-in", "on");
    expect(stepItem(1)?.querySelector(".ui-atrc__mark")).toHaveAttribute("data-kind", "running");
    expect(stepItem(2)?.querySelector(".ui-atrc__mark")).toHaveAttribute("data-kind", "waiting");
    expect(stepItem(3)).toHaveAttribute("data-gate", "true");
    expect(stepItem(3)?.querySelector(".ui-atrc__mark")).toHaveAttribute("data-kind", "gate");
  });

  it("honours the controlled expanded list", async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    render(() => (
      <AgentTrail steps={steps} now={NOW} expanded={[]} onExpandedChange={onExpandedChange} />
    ));
    flush();

    expect(runningRow()).toHaveAttribute("aria-expanded", "false");
    await user.click(runningRow());
    flush();
    expect(onExpandedChange).toHaveBeenCalledWith(["patch"]);
  });

  it("announces a step that finishes", async () => {
    const finished: TrackStep[] = [
      { id: "read", title: "Read the spec", state: "done", duration: 8000 },
      { id: "merge", title: "Merge it", state: "done", gate: true, ask: "Ship it to main?" },
    ];
    const { rerender } = renderWithProps<{ steps: TrackStep[]; now: number }>(
      (p) => <AgentTrail steps={p().steps} now={p().now} />,
      { steps, now: NOW },
    );
    flush();
    rerender({ steps: finished, now: NOW });

    await waitFor(
      () => {
        flush();
        expect(screen.getByRole("status")).toHaveTextContent("Merge it");
      },
      { timeout: 3000 },
    );
    expect(screen.getByRole("status")).toHaveTextContent("Done");
  });

  it("shows a quiet empty state without steps", () => {
    const { container } = render(() => <AgentTrail steps={[]} title="Nothing yet" />);
    flush();

    expect(screen.getByText("No steps yet")).toBeInTheDocument();
    expect(container.querySelector(".ui-atrc__list")).toHaveAttribute("hidden");
  });
});
