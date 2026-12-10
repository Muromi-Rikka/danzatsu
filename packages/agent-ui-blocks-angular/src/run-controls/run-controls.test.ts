import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RunControls, type RunControlsProps } from "./run-controls";

const answer = "Three days in Kyoto fits. Day one is the eastern temples walk.";

const live: ComponentFixture<RunControls>[] = [];

function mount(overrides: Partial<RunControlsProps> = {}): ComponentFixture<RunControls> {
  const fixture = TestBed.createComponent(RunControls);
  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined) fixture.componentRef.setInput(key, value);
  }
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  fixture.detectChanges();
  live.push(fixture);
  return fixture;
}

function host(fixture: ComponentFixture<RunControls>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function state(fixture: ComponentFixture<RunControls>): void {
  fixture.detectChanges();
  fixture.detectChanges();
}

async function flush(fixture: ComponentFixture<RunControls>): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
  fixture.detectChanges();
}

function field(
  fixture: ComponentFixture<RunControls>,
  name: "Message" | "Steer or queue a message",
) {
  return host(fixture).querySelector<HTMLTextAreaElement>(`textarea[aria-label="${name}"]`)!;
}

function button(fixture: ComponentFixture<RunControls>, name: string | RegExp): HTMLButtonElement {
  const found = [...host(fixture).querySelectorAll<HTMLButtonElement>("button")].find((entry) => {
    const label = (entry.getAttribute("aria-label") ?? entry.textContent ?? "")
      .replace(/\s+/g, " ")
      .trim();
    return typeof name === "string" ? label === name : name.test(label);
  });
  if (!found) throw new Error(`button ${String(name)} is missing`);
  return found;
}

function radio(fixture: ComponentFixture<RunControls>, name: "Chat" | "Act"): HTMLButtonElement {
  return host(fixture).querySelector<HTMLButtonElement>(`[data-mode="${name.toLowerCase()}"]`)!;
}

afterEach(() => {
  while (live.length) live.pop()?.destroy();
  document.body.replaceChildren();
  TestBed.resetTestingModule();
});

describe("RunControls", () => {
  it("sends with Enter when idle and clears the field", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onSend.subscribe(onSend);

    await user.type(field(fixture, "Message"), "Plan a trip{Enter}");
    state(fixture);

    expect(onSend).toHaveBeenCalledWith("Plan a trip");
    expect(field(fixture, "Message").value).toBe("");
  });

  it("keeps a new line on Shift+Enter instead of sending", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onSend.subscribe(onSend);

    await user.type(field(fixture, "Message"), "Plan a trip{Shift>}{Enter}{/Shift}then a list");
    state(fixture);

    expect(onSend).not.toHaveBeenCalled();
    expect(field(fixture, "Message").value).toBe("Plan a trip\nthen a list");
  });

  it("steers with Enter and queues with Alt+Enter while running", async () => {
    const user = userEvent.setup();
    const onSteer = vi.fn();
    const onQueue = vi.fn();
    const fixture = mount({ status: "running", answer });
    fixture.componentInstance.onSteer.subscribe(onSteer);
    fixture.componentInstance.onQueue.subscribe(onQueue);

    await user.type(field(fixture, "Steer or queue a message"), "Keep it to three days{Enter}");
    await user.type(
      field(fixture, "Steer or queue a message"),
      "Add a packing list{Alt>}{Enter}{/Alt}",
    );
    state(fixture);

    expect(onSteer).toHaveBeenCalledWith("Keep it to three days");
    expect(onQueue).toHaveBeenCalledWith("Add a packing list");
  });

  it("offers Queue and Steer once there is text while running", async () => {
    const user = userEvent.setup();
    const onSteer = vi.fn();
    const onQueue = vi.fn();
    const fixture = mount({ status: "running", answer });
    fixture.componentInstance.onSteer.subscribe(onSteer);
    fixture.componentInstance.onQueue.subscribe(onQueue);

    expect(
      [...host(fixture).querySelectorAll<HTMLButtonElement>("button")].some(
        (entry) => (entry.getAttribute("aria-label") ?? entry.textContent ?? "").trim() === "Steer",
      ),
    ).toBe(false);
    await user.type(field(fixture, "Steer or queue a message"), "Slow down");
    state(fixture);
    expect(host(fixture).querySelectorAll(".ui-rclc__btn").length).toBeGreaterThanOrEqual(2);

    await user.click(button(fixture, "Queue"));
    expect(onQueue).toHaveBeenCalledWith("Slow down");

    await user.type(field(fixture, "Steer or queue a message"), "Go left");
    state(fixture);
    await user.click(button(fixture, "Steer"));
    expect(onSteer).toHaveBeenCalledWith("Go left");
  });

  it("stops on Escape and on the Stop button", async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    const fixture = mount({ status: "running", answer });
    fixture.componentInstance.onStop.subscribe(onStop);

    await user.click(field(fixture, "Steer or queue a message"));
    await user.keyboard("{Escape}");
    expect(onStop).toHaveBeenCalledTimes(1);

    await user.click(button(fixture, "Stop the run (Esc)"));
    expect(onStop).toHaveBeenCalledTimes(2);
  });

  it("switches Chat and Act by click and by arrow key", async () => {
    const user = userEvent.setup();
    const onModeChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onModeChange.subscribe(onModeChange);

    await user.click(radio(fixture, "Chat"));
    state(fixture);
    expect(onModeChange).toHaveBeenLastCalledWith("chat");
    expect(radio(fixture, "Chat").getAttribute("aria-checked")).toBe("true");
    expect(radio(fixture, "Chat").getAttribute("tabindex")).toBe("0");
    expect(radio(fixture, "Act").getAttribute("tabindex")).toBe("-1");

    radio(fixture, "Chat").focus();
    await user.keyboard("{ArrowRight}");
    state(fixture);
    expect(onModeChange).toHaveBeenLastCalledWith("act");
    expect(document.activeElement).toBe(radio(fixture, "Act"));
  });

  it("picks a permission from the menu", async () => {
    const user = userEvent.setup();
    const onPermissionChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onPermissionChange.subscribe(onPermissionChange);

    const trigger = button(fixture, "Permissions: Ask first");
    await user.click(trigger);
    await flush(fixture);

    expect(host(fixture).querySelector('[role="menu"]')).toHaveAttribute(
      "aria-label",
      "What the agent may do",
    );
    const options = [...host(fixture).querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    const ask = options.find((item) => item.textContent?.includes("Ask first"))!;
    const full = options.find((item) => item.textContent?.includes("Full access"))!;
    expect(ask).toHaveAttribute("aria-checked", "true");

    await user.click(full);
    await flush(fixture);
    expect(onPermissionChange).toHaveBeenCalledWith("full");
    expect(host(fixture).querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("closes the permission menu on Escape before stopping the run", async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    const fixture = mount({ status: "running", answer });
    fixture.componentInstance.onStop.subscribe(onStop);

    await user.click(button(fixture, "Permissions: Ask first"));
    await flush(fixture);
    await user.keyboard("{Escape}");
    await flush(fixture);
    expect(host(fixture).querySelector('[role="menu"]')).toBeNull();
    expect(onStop).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("disables permissions in Chat mode and shows Full access in red", async () => {
    const user = userEvent.setup();
    const fixture = mount({ defaultPermission: "full" });

    expect(button(fixture, "Permissions: Full access")).toHaveAttribute("data-tone", "alert");

    await user.click(radio(fixture, "Chat"));
    state(fixture);
    expect(button(fixture, "Permissions: Full access")).toBeDisabled();
  });

  it("removes a queued message and counts the rest", async () => {
    const user = userEvent.setup();
    const onUnqueue = vi.fn();
    const fixture = mount({
      status: "running",
      answer,
      queue: [
        { id: "q1", text: "Add a packing list" },
        { id: "q2", text: "Book a table" },
      ],
    });
    fixture.componentInstance.onUnqueue.subscribe(onUnqueue);

    const list = host(fixture).querySelector('[aria-label="Queued messages"]')!;
    expect(list.querySelectorAll(".ui-rclc__queued")).toHaveLength(2);
    expect(list).toHaveTextContent("Next");
    expect(list).toHaveTextContent("#2");
    expect(list).not.toHaveAttribute("data-more");

    await user.click(button(fixture, "Remove “Add a packing list” from the queue"));
    expect(onUnqueue).toHaveBeenCalledWith("q1");
  });

  it("marks a queue longer than four as scrollable", () => {
    const fixture = mount({
      status: "running",
      answer,
      queue: Array.from({ length: 5 }, (_, index) => ({
        id: `q${index}`,
        text: `Message ${index}`,
      })),
    });

    expect(host(fixture).querySelector('[aria-label="Queued messages"]')).toHaveAttribute(
      "data-more",
    );
  });

  it("shows the stop point, the actions and the word count after a stop", async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    const onRetry = vi.fn();
    const onDismiss = vi.fn();
    const fixture = mount({ prompt: "Plan a trip", status: "stopped", answer });
    fixture.componentInstance.onResume.subscribe(onResume);
    fixture.componentInstance.onRetry.subscribe(onRetry);
    fixture.componentInstance.onDismiss.subscribe(onDismiss);

    expect(host(fixture).textContent).toContain("Stopped at 12 words");
    expect(host(fixture).querySelector(".ui-rclc__cut")).not.toBeNull();
    expect(host(fixture).querySelector(".ui-rclc__state")).toHaveTextContent("Stopped");
    expect(host(fixture).querySelector(".ui-rclc__act[data-main]")).toHaveTextContent("Resume");

    await user.click(button(fixture, "Resume"));
    await user.click(button(fixture, "Retry"));
    await user.click(button(fixture, "Dismiss"));

    expect(onResume).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("marks an error in red and offers Resume as the main action", () => {
    const fixture = mount({ prompt: "Plan a trip", status: "error", answer });

    expect(host(fixture).querySelector(".ui-rclc__state")).toHaveAttribute("data-tone", "alert");
    expect(host(fixture).querySelector(".ui-rclc__cut")).toHaveAttribute("data-tone", "alert");
    expect(host(fixture).querySelector(".ui-rclc__act[data-main]")).toHaveTextContent("Resume");
    expect(host(fixture).querySelector('[role="status"]')).toHaveTextContent(
      "Agent: Connection lost",
    );
    expect(host(fixture).textContent).toContain("Stopped mid-answer");
  });

  it("shows the time it took when done, and the caret while writing", () => {
    const fixture = mount({
      agent: { id: "travel", name: "Trip planner" },
      prompt: "Plan a trip",
      status: "done",
      answer,
      took: 14,
    });

    expect(host(fixture).textContent).toContain("Done in 0:14");
    expect(host(fixture).querySelector('[role="status"]')).toHaveTextContent("Trip planner: Done");
    expect(host(fixture).querySelector(".ui-rclc__act")).toHaveTextContent("Retry");

    const writing = mount({ prompt: "Plan a trip", status: "running", answer });
    expect(host(writing).querySelector(".ui-rclc__caret")).not.toBeNull();
    expect(host(writing).querySelector(".ui-rclc__mark")).toHaveAttribute("data-busy");
    expect(host(writing).querySelector('[role="status"]')).toHaveTextContent("Agent: Writing");
  });

  it("paints the waiting dots, the empty start and the step", () => {
    const fixture = mount({
      agent: { id: "travel", name: "Trip planner" },
      prompt: "Plan Lisbon",
      status: "running",
    });

    expect(host(fixture).querySelector(".ui-rclc__dots")).not.toBeNull();
    expect(host(fixture).querySelector(".ui-rclc__answer")).toHaveAttribute("data-empty");
    expect(host(fixture).querySelector('[role="status"]')).toHaveTextContent(
      "Trip planner: Thinking",
    );

    const empty = mount();
    expect(host(empty).querySelector(".ui-rclc__empty")).not.toBeNull();
    expect(host(empty).querySelector('[role="status"]')?.textContent).toBe("");
  });

  it("draws a steering note into the answer where it landed", () => {
    const fixture = mount({
      prompt: "Plan a trip",
      status: "running",
      answer: "Three days in Kyoto fits.",
      steers: [{ at: 6, text: "Keep it to three days" }],
    });

    const notes = host(fixture).querySelectorAll(".ui-rclc__steer");
    expect(notes).toHaveLength(1);
    expect(notes[0]).toHaveTextContent("Keep it to three days");
    expect(host(fixture).querySelector(".ui-rclc__state")).toHaveTextContent("Writing · steered");
  });

  it("warns once the context is 80 percent full and marks the field keys", () => {
    const fixture = mount({ context: 0.86 });

    const ctx = host(fixture).querySelector(".ui-rclc__ctx")!;
    expect(ctx).toHaveAttribute("data-high");
    expect(ctx).toHaveAttribute("title", "86% of the context window in use");

    const described = field(fixture, "Message").getAttribute("aria-describedby");
    expect(document.getElementById(described ?? "")).toHaveTextContent(
      "Enter sends, Shift Enter adds a line",
    );
  });
});
