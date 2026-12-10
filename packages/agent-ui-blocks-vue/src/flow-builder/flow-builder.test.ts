import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { nextTick } from "vue";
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
    render(FlowBuilder, {
      props: {
        name: "Triage",
        steps,
        templates,
        status: { a1: "running" },
        onRun: () => undefined,
      },
    });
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
    render(FlowBuilder, { props: { steps, templates, onSelect } });
    const card = screen.getByTitle("Draft reply");
    await user.click(card);
    expect(card.getAttribute("aria-pressed")).toBe("true");
    expect(onSelect).toHaveBeenCalledWith("a1");
    expect(screen.getByRole("button", { name: "Remove Draft reply" })).toBeInTheDocument();
  });

  it("adds a step from the + menu", async () => {
    const onStepsChange = vi.fn<(steps: FlowStep[]) => void>();
    const user = userEvent.setup();
    render(FlowBuilder, { props: { steps, templates, onStepsChange } });
    await user.click(screen.getByRole("button", { name: "Add a step after Draft reply" }));
    await user.click(screen.getByRole("menuitem", { name: /If \/ else/ }));
    const next = onStepsChange.mock.calls[0]?.[0];
    expect(next).toHaveLength(3);
    expect(next?.[2]?.paths?.map((path) => path.title)).toEqual(["Yes", "No"]);
  });

  it("removes the selected step", async () => {
    const onStepsChange = vi.fn<(steps: FlowStep[]) => void>();
    const user = userEvent.setup();
    render(FlowBuilder, { props: { steps, templates, onStepsChange } });
    await user.click(screen.getByTitle("Draft reply"));
    await user.click(screen.getByRole("button", { name: "Remove Draft reply" }));
    const next = onStepsChange.mock.calls.at(-1)?.[0];
    expect(next?.map((step) => step.id)).toEqual(["t1"]);
  });

  it("asks for a trigger when the flow is empty", async () => {
    const user = userEvent.setup();
    render(FlowBuilder, {
      props: { defaultSteps: [], triggers: [{ kind: "trigger", title: "Webhook" }] },
    });
    await user.click(screen.getByRole("button", { name: /Add a trigger/ }));
    await user.click(screen.getByRole("menuitem", { name: /Webhook/ }));
    expect(screen.getAllByText("Webhook").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /Add a trigger/ })).toBeNull();
  });

  it("keeps the flow read-only while it runs", () => {
    render(FlowBuilder, {
      props: { name: "Triage", steps, templates, status: { a1: "running" } },
    });
    expect(screen.getByRole("button", { name: "Add a step after Draft reply" })).toBeDisabled();
  });

  it("names the step that is running in the status line", () => {
    render(FlowBuilder, { props: { steps, status: { t1: "done", a1: "running" } } });
    expect(screen.getByText("Running", { selector: ".ui-flbc__pill" })).toHaveAttribute(
      "data-tone",
      "info",
    );
    expect(
      screen.getByText("Draft reply", { selector: ".ui-flbc__note-text" }),
    ).toBeInTheDocument();
  });

  it("counts the steps that ran once the flow passes", () => {
    render(FlowBuilder, { props: { steps, status: { t1: "done", a1: "done" } } });
    const pill = screen.getByText("Passed", { selector: ".ui-flbc__pill" });
    expect(pill).toHaveAttribute("data-tone", "ok");
    expect(
      screen.getByText("2 steps ran", { selector: ".ui-flbc__note-text" }),
    ).toBeInTheDocument();
  });

  it("names the step that failed in the status line", () => {
    render(FlowBuilder, { props: { steps, status: { t1: "done", a1: "failed" } } });
    expect(screen.getByText("Failed", { selector: ".ui-flbc__pill" })).toHaveAttribute(
      "data-tone",
      "alert",
    );
    expect(
      screen.getByText("at Draft reply", { selector: ".ui-flbc__note-text" }),
    ).toBeInTheDocument();
  });

  it("offers Undo while the removal note is up, then lets it go", async () => {
    const onStepsChange = vi.fn<(next: FlowStep[]) => void>();
    render(FlowBuilder, { props: { steps, templates, onStepsChange } });
    await fireEvent.click(screen.getByTitle("Draft reply"));
    const remove = screen.getByRole("button", { name: "Remove Draft reply" });
    vi.useFakeTimers();
    await fireEvent.click(remove);
    expect(screen.getByText("Removed", { selector: ".ui-flbc__note" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Undo/ })).toBeInTheDocument();
    vi.advanceTimersByTime(6000);
    await nextTick();
    expect(screen.queryByRole("button", { name: /Undo/ })).toBeNull();
    expect(screen.getByText(/Add steps with the \+ on each line/)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("shows Run test, not Stop, before the flow starts", () => {
    render(FlowBuilder, {
      props: {
        steps,
        templates,
        onRun: () => undefined,
        onStop: () => undefined,
      },
    });
    const run = screen.getByRole("button", { name: /Run test/ });
    expect(run).toHaveTextContent("Run test");
    expect(run).toHaveAttribute("data-solid");
    expect(screen.queryByRole("button", { name: /Stop/ })).toBeNull();
  });

  it("shows Stop only while the flow runs", () => {
    render(FlowBuilder, {
      props: {
        steps,
        templates,
        status: { a1: "running" },
        onRun: () => undefined,
        onStop: () => undefined,
      },
    });
    const stop = screen.getByRole("button", { name: /Stop/ });
    expect(stop).toHaveTextContent("Stop");
    expect(stop).not.toHaveAttribute("data-solid");
  });

  it("keeps a controlled selection on the given step", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(FlowBuilder, { props: { steps, selected: "a1", onSelect } });
    expect(screen.getByTitle("Draft reply").getAttribute("aria-pressed")).toBe("true");
    const trigger = screen.getByTitle("New form – Every submission");
    await user.click(trigger);
    expect(onSelect).toHaveBeenCalledWith("t1");
    expect(trigger.getAttribute("aria-pressed")).toBe("false");
  });

  it("deletes a card from the keyboard", async () => {
    const onStepsChange = vi.fn<(next: FlowStep[]) => void>();
    render(FlowBuilder, { props: { steps, onStepsChange } });
    await fireEvent.keyDown(screen.getByTitle("Draft reply"), { key: "Delete" });
    const next = onStepsChange.mock.calls.at(-1)?.[0];
    expect(next?.map((step) => step.id)).toEqual(["t1"]);
  });

  it("closes the add menu on Escape", async () => {
    const user = userEvent.setup();
    render(FlowBuilder, { props: { steps, templates } });
    await user.click(screen.getByRole("button", { name: "Add a step after Draft reply" }));
    await nextTick();
    const menu = screen.getByRole("menu");
    await fireEvent.keyDown(menu, { key: "Escape" });
    await nextTick();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("focuses the first menu item and walks the list with the keyboard", async () => {
    const user = userEvent.setup();
    render(FlowBuilder, { props: { steps, templates } });
    await user.click(screen.getByRole("button", { name: "Add a step after Draft reply" }));
    await nextTick();
    const menu = screen.getByRole("menu");
    const items = Array.from(menu.querySelectorAll<HTMLElement>(".ui-flbc__item-btn"));
    expect(items).toHaveLength(2);
    expect(document.activeElement).toBe(items[0]);
    await fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement).toBe(items[1]);
    await fireEvent.keyDown(menu, { key: "Home" });
    expect(document.activeElement).toBe(items[0]);
  });
});
