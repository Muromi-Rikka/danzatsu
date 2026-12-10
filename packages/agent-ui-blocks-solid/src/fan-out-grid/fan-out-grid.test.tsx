/* oxlint-disable oxc/no-map-spread */

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { flush } from "solid-js";
import { FanoutGrid, type FanoutTask } from ".";

const tasks: FanoutTask[] = [
  { id: "a", label: "Northwind", status: "done", worker: "w1", start: 0, end: 4000, cost: 0.02 },
  { id: "b", label: "Contoso", status: "running", worker: "w2", start: 1000 },
  { id: "c", label: "Fabrikam", status: "failed", cost: 0.01, error: "Timed out", attempts: 2 },
  { id: "d", label: "Tailspin", status: "queued", start: 6000, end: 9000 },
];

function cells(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(".ui-fogc__cell"));
}

describe("FanoutGrid", () => {
  it("counts the work and its cost", () => {
    render(() => <FanoutGrid tasks={tasks} job="Enrich 240 leads" workers={2} now={3000} />);
    expect(document.querySelector(".ui-fogc__sum")?.textContent).toContain("1 / 4");
    expect(screen.getByText("$0.03")).toBeInTheDocument();
    expect(screen.getByText("3.0s so far")).toBeInTheDocument();
  });

  it("shows the details of the cell the arrow keys walk to", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <FanoutGrid tasks={tasks} now={3000} />);
    await user.tab();
    flush();
    expect(document.activeElement).toBe(screen.getByRole("group", { name: /4 tasks/ }));
    await user.keyboard("{End}");
    flush();
    expect(cells(container)[3]).toHaveAttribute("data-on");
    expect(screen.getByText("Tailspin")).toBeInTheDocument();
    await user.keyboard("{ArrowLeft}");
    flush();
    expect(cells(container)[2]).toHaveAttribute("data-on");
    expect(screen.getByText("Fabrikam")).toBeInTheDocument();
    expect(screen.getByText("Timed out")).toHaveClass("ui-fogc__tip-error");
    await user.keyboard("{Home}");
    flush();
    expect(cells(container)[0]).toHaveAttribute("data-on");
    expect(screen.getByText("Northwind")).toBeInTheDocument();
  });

  it("keeps the details with Enter and lets them go with Esc", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    const { container } = render(() => <FanoutGrid tasks={tasks} now={3000} onSelect={onSelect} />);
    await user.tab();
    await user.keyboard("{ArrowRight}{Enter}");
    flush();
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: "b" }));
    expect(cells(container)[1]).toHaveAttribute("data-pinned");
    await user.keyboard("{Escape}");
    flush();
    expect(onSelect).toHaveBeenLastCalledWith(null);
    expect(cells(container)[1]).not.toHaveAttribute("data-pinned");
    expect(screen.queryByText("Contoso")).not.toBeInTheDocument();
  });

  it("opens a cell's details on hover and pins it when clicked", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    const { container } = render(() => <FanoutGrid tasks={tasks} now={3000} onSelect={onSelect} />);
    await user.hover(cells(container)[2]!);
    flush();
    expect(screen.getByText("Fabrikam")).toBeInTheDocument();
    expect(screen.getByText(/2 attempts/)).toBeInTheDocument();
    await user.click(cells(container)[2]!);
    flush();
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "c" }));
    expect(cells(container)[2]).toHaveAttribute("data-pinned");
    await user.click(cells(container)[0]!);
    flush();
    expect(cells(container)[2]).not.toHaveAttribute("data-pinned");
    expect(cells(container)[0]).toHaveAttribute("data-pinned");
  });

  it("shows only one state from the tray and dims the rest", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <FanoutGrid tasks={tasks} />);
    const running = screen.getByRole("button", { name: /running/ });
    await user.click(running);
    flush();
    expect(running).toHaveAttribute("aria-pressed", "true");
    expect(cells(container)[1]).not.toHaveAttribute("data-dim");
    expect(cells(container)[0]).toHaveAttribute("data-dim");
    expect(screen.getByRole("button", { name: /done/ })).toHaveAttribute("data-off");
    expect(screen.queryByRole("button", { name: /failed/ })).not.toHaveAttribute("data-zero");
  });

  it("hides the zero counts in the wide layout", () => {
    const quiet = tasks.map((task) => ({ ...task, status: "queued" as const }));
    render(() => <FanoutGrid tasks={quiet} />);
    expect(screen.getByRole("button", { name: /failed/ })).toHaveAttribute("data-zero");
    expect(screen.getByRole("button", { name: /retrying/ })).toHaveAttribute("data-zero");
    expect(screen.getByRole("button", { name: /done/ })).not.toHaveAttribute("data-zero");
  });

  it("sends the failed ids to onRetry", async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(() => <FanoutGrid tasks={tasks} onRetry={onRetry} />);
    await user.click(screen.getByRole("button", { name: "Retry failed" }));
    flush();
    expect(onRetry).toHaveBeenCalledWith(["c"]);
  });

  it("announces progress in steps of ten percent", () => {
    render(() => <FanoutGrid tasks={tasks} />);
    const live = document.querySelector(".ui-fogc__sr");
    expect(live).toHaveAttribute("data-step", "5");
    expect(live).toHaveTextContent("1 of 4 done, 1 failed.");
  });

  it("speaks milliseconds and small change the way the grid does", () => {
    const tiny: FanoutTask[] = [{ id: "a", label: "A", status: "running", start: 0, cost: 0.0054 }];
    render(() => <FanoutGrid tasks={tiny} now={510} />);
    expect(screen.getByText("510ms so far")).toBeInTheDocument();
    expect(screen.getByText("$0.005")).toBeInTheDocument();
  });

  it("marks the clock as done once every task lands", () => {
    const allDone: FanoutTask[] = tasks.map((task) => ({ ...task, status: "done" }));
    render(() => <FanoutGrid tasks={allDone} now={9000} />);
    expect(screen.getByText("Finished in 9.0s")).toHaveAttribute("data-done");
    expect(document.querySelector(".ui-fogc__sr")?.textContent).toBe(
      "Finished: 4 done, 0 failed, $0.03.",
    );
  });
});
