import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { flush } from "solid-js";
import { FlowBuilder, type FlowStep, type FlowTemplate } from ".";

const templates: FlowTemplate[] = [
  { kind: "action", title: "Send email", icon: "mail" },
  { kind: "branch", title: "If / else", paths: ["Yes", "No"] },
];

const steps: FlowStep[] = [
  { id: "t1", kind: "trigger", title: "New form", detail: "Every submission" },
  { id: "a1", kind: "action", title: "Draft reply" },
];

describe("FlowBuilder", () => {
  it("draws the chain, the tags and the run state", () => {
    render(() => (
      <FlowBuilder
        name="Triage"
        steps={steps}
        templates={templates}
        status={{ a1: "running" }}
        onRun={() => undefined}
      />
    ));
    flush();
    expect(document.querySelector('.ui-flbc[aria-label="Triage"]')).toBeInTheDocument();
    const trigger = screen.getByTitle("New form – Every submission");
    expect(trigger.getAttribute("aria-pressed")).toBe("false");
    expect(within(trigger).getByText("Trigger")).toBeInTheDocument();
    const action = screen.getByTitle("Draft reply");
    expect(within(action).getByText("Running")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Running…" })).toBeDisabled();
  });

  it("selects a step and reports it", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(() => <FlowBuilder steps={steps} templates={templates} onSelect={onSelect} />);
    flush();
    const card = screen.getByTitle("Draft reply");
    await user.click(card);
    flush();
    expect(card.getAttribute("aria-pressed")).toBe("true");
    expect(onSelect).toHaveBeenCalledWith("a1");
    expect(screen.getByRole("button", { name: "Remove Draft reply" })).toBeInTheDocument();
  });

  it("adds a step from the + menu", async () => {
    const onStepsChange = vi.fn<(steps: FlowStep[]) => void>();
    const user = userEvent.setup();
    render(() => <FlowBuilder steps={steps} templates={templates} onStepsChange={onStepsChange} />);
    flush();
    await user.click(screen.getByRole("button", { name: "Add a step after Draft reply" }));
    flush();
    await user.click(screen.getByRole("menuitem", { name: /If \/ else/ }));
    flush();
    const next = onStepsChange.mock.calls[0]?.[0];
    expect(next).toHaveLength(3);
    expect(next?.[2]?.paths?.map((path) => path.title)).toEqual(["Yes", "No"]);
  });

  it("removes the selected step", async () => {
    const onStepsChange = vi.fn<(steps: FlowStep[]) => void>();
    const user = userEvent.setup();
    render(() => <FlowBuilder steps={steps} templates={templates} onStepsChange={onStepsChange} />);
    flush();
    await user.click(screen.getByTitle("Draft reply"));
    flush();
    await user.click(screen.getByRole("button", { name: "Remove Draft reply" }));
    flush();
    const next = onStepsChange.mock.calls.at(-1)?.[0];
    expect(next?.map((step) => step.id)).toEqual(["t1"]);
  });

  it("asks for a trigger when the flow is empty", async () => {
    const user = userEvent.setup();
    render(() => (
      <FlowBuilder defaultSteps={[]} triggers={[{ kind: "trigger", title: "Webhook" }]} />
    ));
    flush();
    await user.click(screen.getByRole("button", { name: /Add a trigger/ }));
    flush();
    await user.click(screen.getByRole("menuitem", { name: /Webhook/ }));
    flush();
    expect(screen.getAllByText("Webhook").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /Add a trigger/ })).toBeNull();
  });

  it("keeps the flow read-only while it runs", () => {
    render(() => (
      <FlowBuilder name="Triage" steps={steps} templates={templates} status={{ a1: "running" }} />
    ));
    flush();
    expect(screen.getByRole("button", { name: "Add a step after Draft reply" })).toBeDisabled();
  });

  it("names the step that is running in the status line", () => {
    render(() => <FlowBuilder steps={steps} status={{ t1: "done", a1: "running" }} />);
    flush();
    expect(screen.getByText("Running", { selector: ".ui-flbc__pill" })).toHaveAttribute(
      "data-tone",
      "info",
    );
    expect(
      screen.getByText("Draft reply", { selector: ".ui-flbc__note-text" }),
    ).toBeInTheDocument();
  });

  it("counts the steps that ran once the flow passes", () => {
    render(() => <FlowBuilder steps={steps} status={{ t1: "done", a1: "done" }} />);
    flush();
    const pill = screen.getByText("Passed", { selector: ".ui-flbc__pill" });
    expect(pill).toHaveAttribute("data-tone", "ok");
    expect(
      screen.getByText("2 steps ran", { selector: ".ui-flbc__note-text" }),
    ).toBeInTheDocument();
  });

  it("names the step that failed in the status line", () => {
    render(() => <FlowBuilder steps={steps} status={{ t1: "done", a1: "failed" }} />);
    flush();
    expect(screen.getByText("Failed", { selector: ".ui-flbc__pill" })).toHaveAttribute(
      "data-tone",
      "alert",
    );
    expect(
      screen.getByText("at Draft reply", { selector: ".ui-flbc__note-text" }),
    ).toBeInTheDocument();
  });

  it("offers Undo while the removal note is up, then lets it go", () => {
    const onStepsChange = vi.fn<(next: FlowStep[]) => void>();
    render(() => <FlowBuilder steps={steps} templates={templates} onStepsChange={onStepsChange} />);
    flush();
    fireEvent.click(screen.getByTitle("Draft reply"));
    flush();
    const remove = screen.getByRole("button", { name: "Remove Draft reply" });
    vi.useFakeTimers();
    fireEvent.click(remove);
    flush();
    expect(screen.getByText("Removed", { selector: ".ui-flbc__note" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Undo/ })).toBeInTheDocument();
    vi.advanceTimersByTime(6000);
    flush();
    expect(screen.queryByRole("button", { name: /Undo/ })).toBeNull();
    expect(screen.getByText(/Add steps with the \+ on each line/)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("shows Run test, not Stop, before the flow starts", () => {
    render(() => (
      <FlowBuilder
        steps={steps}
        templates={templates}
        onRun={() => undefined}
        onStop={() => undefined}
      />
    ));
    flush();
    const run = screen.getByRole("button", { name: /Run test/ });
    expect(run).toHaveTextContent("Run test");
    expect(run).toHaveAttribute("data-solid");
    expect(screen.queryByRole("button", { name: /Stop/ })).toBeNull();
  });

  it("shows Stop only while the flow runs", () => {
    render(() => (
      <FlowBuilder
        steps={steps}
        templates={templates}
        status={{ a1: "running" }}
        onRun={() => undefined}
        onStop={() => undefined}
      />
    ));
    flush();
    const stop = screen.getByRole("button", { name: /Stop/ });
    expect(stop).toHaveTextContent("Stop");
    expect(stop).not.toHaveAttribute("data-solid");
  });

  it("keeps a controlled selection on the given step", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(() => <FlowBuilder steps={steps} selected="a1" onSelect={onSelect} />);
    flush();
    expect(screen.getByTitle("Draft reply").getAttribute("aria-pressed")).toBe("true");
    const trigger = screen.getByTitle("New form – Every submission");
    await user.click(trigger);
    flush();
    expect(onSelect).toHaveBeenCalledWith("t1");
    expect(trigger.getAttribute("aria-pressed")).toBe("false");
  });

  it("deletes a card from the keyboard", () => {
    const onStepsChange = vi.fn<(next: FlowStep[]) => void>();
    render(() => <FlowBuilder steps={steps} onStepsChange={onStepsChange} />);
    flush();
    fireEvent.keyDown(screen.getByTitle("Draft reply"), { key: "Delete" });
    flush();
    const next = onStepsChange.mock.calls.at(-1)?.[0];
    expect(next?.map((step) => step.id)).toEqual(["t1"]);
  });

  it("closes the add menu on Escape", async () => {
    const user = userEvent.setup();
    render(() => <FlowBuilder steps={steps} templates={templates} />);
    flush();
    await user.click(screen.getByRole("button", { name: "Add a step after Draft reply" }));
    flush();
    const menu = screen.getByRole("menu");
    fireEvent.keyDown(menu, { key: "Escape" });
    flush();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("focuses the first menu item and walks the list with the keyboard", async () => {
    const user = userEvent.setup();
    render(() => <FlowBuilder steps={steps} templates={templates} />);
    flush();
    await user.click(screen.getByRole("button", { name: "Add a step after Draft reply" }));
    flush();
    const menu = screen.getByRole("menu");
    const items = Array.from(menu.querySelectorAll<HTMLElement>(".ui-flbc__item-btn"));
    expect(items).toHaveLength(2);
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(menu, { key: "Home" });
    expect(document.activeElement).toBe(items[0]);
  });
});
