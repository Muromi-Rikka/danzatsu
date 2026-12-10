import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FlowBuilder, type FlowStep, type FlowTemplate } from "./flow-builder";

const templates: FlowTemplate[] = [
  { kind: "action", title: "Send email", icon: "mail" },
  { kind: "branch", title: "If / else", paths: ["Yes", "No"] },
];

const steps: FlowStep[] = [
  { id: "t1", kind: "trigger", title: "New form", detail: "Every submission" },
  { id: "a1", kind: "action", title: "Draft reply" },
];

function make(): ReturnType<typeof TestBed.createComponent<FlowBuilder>> {
  const fixture = TestBed.createComponent(FlowBuilder);
  fixture.detectChanges();
  return fixture;
}

function find(fixture: ReturnType<typeof make>, selector: string): HTMLElement | null {
  return fixture.nativeElement.querySelector(selector);
}

describe("FlowBuilder", () => {
  it("draws the chain, the tags and the run state", () => {
    const fixture = make();
    fixture.componentRef.setInput("name", "Triage");
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("templates", templates);
    fixture.componentRef.setInput("status", { a1: "running" });
    fixture.componentInstance.onRun.subscribe(() => undefined);
    fixture.detectChanges();

    expect(find(fixture, '.ui-flbc[aria-label="Triage"]')).not.toBeNull();
    const trigger = find(fixture, '[title="New form – Every submission"]') as HTMLElement;
    expect(trigger.getAttribute("aria-pressed")).toBe("false");
    expect(trigger.textContent).toContain("Trigger");
    const action = find(fixture, '[title="Draft reply"]') as HTMLElement;
    expect(action.textContent).toContain("Running");
    const run = find(fixture, ".ui-flbc__run") as HTMLButtonElement;
    expect(run.textContent?.trim()).toContain("Running…");
    expect(run.disabled).toBe(true);
  });

  it("selects a step and reports it", async () => {
    const fixture = make();
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("templates", templates);
    const onSelect = vi.fn();
    fixture.componentInstance.onSelect.subscribe(onSelect);
    fixture.detectChanges();

    const user = userEvent.setup();
    const card = find(fixture, '[title="Draft reply"]') as HTMLElement;
    await user.click(card);
    fixture.detectChanges();

    expect(card.getAttribute("aria-pressed")).toBe("true");
    expect(onSelect).toHaveBeenCalledWith("a1");
    expect(find(fixture, 'button[aria-label="Remove Draft reply"]')).not.toBeNull();
  });

  it("adds a step from the + menu", async () => {
    const fixture = make();
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("templates", templates);
    const onStepsChange = vi.fn<(next: FlowStep[]) => void>();
    fixture.componentInstance.onStepsChange.subscribe(onStepsChange);
    fixture.detectChanges();

    const user = userEvent.setup();
    await user.click(
      find(fixture, 'button[aria-label="Add a step after Draft reply"]') as HTMLElement,
    );
    fixture.detectChanges();
    await user.click(find(fixture, '[role="menuitem"]:last-child') as HTMLElement);
    fixture.detectChanges();

    const next = onStepsChange.mock.calls[0]?.[0];
    expect(next).toHaveLength(3);
    expect(next?.[2]?.paths?.map((path) => path.title)).toEqual(["Yes", "No"]);
  });

  it("removes the selected step", async () => {
    const fixture = make();
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("templates", templates);
    const onStepsChange = vi.fn<(next: FlowStep[]) => void>();
    fixture.componentInstance.onStepsChange.subscribe(onStepsChange);
    fixture.detectChanges();

    const user = userEvent.setup();
    await user.click(find(fixture, '[title="Draft reply"]') as HTMLElement);
    fixture.detectChanges();
    await user.click(find(fixture, 'button[aria-label="Remove Draft reply"]') as HTMLElement);
    fixture.detectChanges();

    const next = onStepsChange.mock.calls.at(-1)?.[0];
    expect(next?.map((step) => step.id)).toEqual(["t1"]);
  });

  it("asks for a trigger when the flow is empty", async () => {
    const fixture = make();
    fixture.componentRef.setInput("defaultSteps", []);
    fixture.componentRef.setInput("triggers", [{ kind: "trigger", title: "Webhook" }]);
    fixture.detectChanges();

    const user = userEvent.setup();
    await user.click(find(fixture, ".ui-flbc__start") as HTMLElement);
    fixture.detectChanges();
    await user.click(find(fixture, '[role="menuitem"]') as HTMLElement);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain("Webhook");
    expect(find(fixture, ".ui-flbc__start")).toBeNull();
  });

  it("keeps the flow read-only while it runs", () => {
    const fixture = make();
    fixture.componentRef.setInput("name", "Triage");
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("templates", templates);
    fixture.componentRef.setInput("status", { a1: "running" });
    fixture.detectChanges();

    const plus = find(
      fixture,
      'button[aria-label="Add a step after Draft reply"]',
    ) as HTMLButtonElement;
    expect(plus.disabled).toBe(true);
  });

  it("shows Run test, not Stop, before the flow starts", () => {
    const fixture = make();
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("templates", templates);
    fixture.componentInstance.onRun.subscribe(() => undefined);
    fixture.componentInstance.onStop.subscribe(() => undefined);
    fixture.detectChanges();

    const run = find(fixture, ".ui-flbc__run") as HTMLButtonElement;
    expect(run.textContent?.trim()).toBe("Run test");
    expect(run.hasAttribute("data-solid")).toBe(true);
  });

  it("shows Stop only while the flow runs", () => {
    const fixture = make();
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("templates", templates);
    fixture.componentRef.setInput("status", { a1: "running" });
    fixture.componentInstance.onRun.subscribe(() => undefined);
    fixture.componentInstance.onStop.subscribe(() => undefined);
    fixture.detectChanges();

    const run = find(fixture, ".ui-flbc__run") as HTMLButtonElement;
    expect(run.textContent?.trim()).toBe("Stop");
    expect(run.hasAttribute("data-solid")).toBe(false);
  });

  it("names the step that is running in the status line", () => {
    const fixture = make();
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("status", { t1: "done", a1: "running" });
    fixture.detectChanges();

    const pill = find(fixture, ".ui-flbc__pill") as HTMLElement;
    expect(pill.textContent?.trim()).toBe("Running");
    expect(pill.getAttribute("data-tone")).toBe("info");
    expect((find(fixture, ".ui-flbc__note-text") as HTMLElement).textContent).toContain(
      "Draft reply",
    );
  });

  it("counts the steps that ran once the flow passes", () => {
    const fixture = make();
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("status", { t1: "done", a1: "done" });
    fixture.detectChanges();

    const pill = find(fixture, ".ui-flbc__pill") as HTMLElement;
    expect(pill.getAttribute("data-tone")).toBe("ok");
    expect((find(fixture, ".ui-flbc__note-text") as HTMLElement).textContent).toContain(
      "2 steps ran",
    );
  });

  it("names the step that failed in the status line", () => {
    const fixture = make();
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("status", { t1: "done", a1: "failed" });
    fixture.detectChanges();

    const pill = find(fixture, ".ui-flbc__pill") as HTMLElement;
    expect(pill.getAttribute("data-tone")).toBe("alert");
    expect((find(fixture, ".ui-flbc__note-text") as HTMLElement).textContent).toBe(
      "at Draft reply",
    );
  });

  it("offers Undo while the removal note is up, then lets it go", () => {
    const fixture = make();
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("templates", templates);
    const onStepsChange = vi.fn<(next: FlowStep[]) => void>();
    fixture.componentInstance.onStepsChange.subscribe(onStepsChange);
    fixture.detectChanges();

    (find(fixture, '[title="Draft reply"]') as HTMLElement).click();
    fixture.detectChanges();
    vi.useFakeTimers();
    (find(fixture, 'button[aria-label="Remove Draft reply"]') as HTMLElement).click();
    fixture.detectChanges();

    expect(find(fixture, ".ui-flbc__note")?.textContent).toContain("Removed");
    expect(find(fixture, ".ui-flbc__undo")).not.toBeNull();
    vi.advanceTimersByTime(6000);
    fixture.detectChanges();
    expect(find(fixture, ".ui-flbc__undo")).toBeNull();
    expect(fixture.nativeElement.textContent).toContain("Add steps with the + on each line");
    vi.useRealTimers();
  });

  it("keeps a controlled selection on the given step", () => {
    const fixture = make();
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("selected", "a1");
    const onSelect = vi.fn();
    fixture.componentInstance.onSelect.subscribe(onSelect);
    fixture.detectChanges();

    expect(find(fixture, '[title="Draft reply"]')?.getAttribute("aria-pressed")).toBe("true");
    const trigger = find(fixture, '[title="New form – Every submission"]') as HTMLElement;
    trigger.click();
    fixture.detectChanges();
    expect(onSelect).toHaveBeenCalledWith("t1");
    expect(trigger.getAttribute("aria-pressed")).toBe("false");
  });

  it("deletes a card from the keyboard", () => {
    const fixture = make();
    fixture.componentRef.setInput("steps", steps);
    const onStepsChange = vi.fn<(next: FlowStep[]) => void>();
    fixture.componentInstance.onStepsChange.subscribe(onStepsChange);
    fixture.detectChanges();

    const action = find(fixture, '[title="Draft reply"]') as HTMLElement;
    action.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
    fixture.detectChanges();
    expect(onStepsChange.mock.calls.at(-1)?.[0]?.map((step) => step.id)).toEqual(["t1"]);
  });

  it("closes the add menu on Escape", async () => {
    const fixture = make();
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("templates", templates);
    fixture.detectChanges();

    const user = userEvent.setup();
    await user.click(
      find(fixture, 'button[aria-label="Add a step after Draft reply"]') as HTMLElement,
    );
    fixture.detectChanges();
    expect(find(fixture, '[role="menu"]')).not.toBeNull();
    const menu = find(fixture, '[role="menu"]') as HTMLElement;
    menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    fixture.detectChanges();
    expect(find(fixture, '[role="menu"]')).toBeNull();
  });

  it("focuses the first menu item and walks the list with the keyboard", async () => {
    const fixture = make();
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("templates", templates);
    fixture.detectChanges();

    const user = userEvent.setup();
    await user.click(
      find(fixture, 'button[aria-label="Add a step after Draft reply"]') as HTMLElement,
    );
    fixture.detectChanges();
    const menu = find(fixture, '[role="menu"]') as HTMLElement;
    const items = menu.querySelectorAll<HTMLElement>(".ui-flbc__item-btn");
    expect(items).toHaveLength(2);
    expect(document.activeElement).toBe(items[0]);
    menu.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    expect(document.activeElement).toBe(items[1]);
    menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
    expect(document.activeElement).toBe(items[0]);
  });
});
