import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AgentSteering, type SteerNote, type SteerStep } from "./agent-steering";

const steps: SteerStep[] = [
  { id: "s1", title: "Audit callsites", status: "done", duration: 4200 },
  { id: "s2", title: "Refactor handler", status: "active", startedAt: 0 },
  { id: "s3", title: "Run the suite", status: "pending" },
];
const queue: SteerNote[] = [
  { id: "n1", text: "Prefer the shared client" },
  { id: "n2", text: "Skip the legacy path" },
];

function create(overrides: Record<string, unknown> = {}): ComponentFixture<AgentSteering> {
  const fixture = TestBed.createComponent(AgentSteering);
  fixture.componentRef.setInput("steps", steps);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

function host(fixture: ComponentFixture<AgentSteering>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function field(fixture: ComponentFixture<AgentSteering>): HTMLTextAreaElement {
  return host(fixture).querySelector<HTMLTextAreaElement>(
    'textarea[aria-label="Steer the agent"]',
  )!;
}

describe("AgentSteering", () => {
  it("marks the active step and counts from the done steps", () => {
    const fixture = create({ title: "Migrate", agent: "Opus" });
    expect(host(fixture).querySelector('ol.ui-stc__plan[aria-label="Plan"]')).not.toBeNull();
    expect(host(fixture).querySelector(".ui-stc__count")?.textContent).toBe("Step 2 of 3");
    expect(
      host(fixture)
        .querySelector('.ui-stc__step[data-status="active"]')
        ?.getAttribute("aria-current"),
    ).toBe("step");
    expect(host(fixture).querySelector(".ui-stc__step-icon")?.getAttribute("data-status")).toBe(
      "done",
    );
    expect(host(fixture).querySelectorAll(".ui-stc__step-time")[0]?.textContent).toBe("4.2s");
  });

  it("queues a note on Enter and clears the field", async () => {
    const user = userEvent.setup();
    const onQueue = vi.fn();
    const fixture = create();
    fixture.componentInstance.onQueue.subscribe(onQueue);

    await user.type(field(fixture), "Move on to tests{Enter}");
    fixture.detectChanges();

    expect(onQueue).toHaveBeenCalledWith("Move on to tests");
    expect(field(fixture).value).toBe("");
    expect(host(fixture).querySelector(".ui-stc__sr")?.textContent).toBe(
      "Queued for the next step: Move on to tests",
    );
  });

  it("interrupts with Ctrl+Enter", async () => {
    const user = userEvent.setup();
    const onInterrupt = vi.fn();
    const fixture = create({ onInterrupt });

    await user.type(field(fixture), "Stop now");
    await user.keyboard("{Control>}{Enter}{/Control}");
    fixture.detectChanges();
    expect(onInterrupt).toHaveBeenCalledWith("Stop now");
    expect(field(fixture).value).toBe("");
    expect(host(fixture).querySelector(".ui-stc__sr")?.textContent).toBe("Interrupting: Stop now");
  });

  it("keeps a newline on Shift+Enter", async () => {
    const user = userEvent.setup();
    const onQueue = vi.fn();
    const fixture = create();
    fixture.componentInstance.onQueue.subscribe(onQueue);

    await user.type(field(fixture), "Line one{Shift>}{Enter}{/Shift}Line two");
    fixture.detectChanges();
    expect(onQueue).not.toHaveBeenCalled();
    expect(field(fixture).value).toBe("Line one\nLine two");
  });

  it("clears the field on Escape", async () => {
    const user = userEvent.setup();
    const fixture = create();

    await user.type(field(fixture), "never mind{Escape}");
    fixture.detectChanges();
    expect(field(fixture).value).toBe("");
  });

  it("sends the draft with the send button and disables it while empty", async () => {
    const user = userEvent.setup();
    const onQueue = vi.fn();
    const fixture = create();
    fixture.componentInstance.onQueue.subscribe(onQueue);

    const send = host(fixture).querySelector<HTMLButtonElement>(".ui-stc__send")!;
    expect(send.disabled).toBe(true);
    await user.type(field(fixture), "Tighten the retry loop");
    fixture.detectChanges();
    expect(send.disabled).toBe(false);
    await user.click(send);
    expect(onQueue).toHaveBeenCalledWith("Tighten the retry loop");
  });

  it("promotes and removes queued notes", async () => {
    const user = userEvent.setup();
    const onInterrupt = vi.fn();
    const onRemove = vi.fn();
    const fixture = create({ queue, onInterrupt, onRemove });

    expect(host(fixture).querySelector(".ui-stc__label")?.textContent).toContain(
      "Queued for the next step",
    );
    await user.click(
      host(fixture).querySelector<HTMLButtonElement>(
        'button[aria-label="Remove “Skip the legacy path”"]',
      )!,
    );
    expect(onRemove).toHaveBeenCalledWith("n2");

    const now = host(fixture).querySelectorAll<HTMLButtonElement>(".ui-stc__chip-btn")[0]!;
    await user.click(now);
    expect(onInterrupt).toHaveBeenCalledWith(queue[0]?.text, "n1");
    expect(host(fixture).querySelector(".ui-stc__sr")?.textContent).toBe("");
  });

  it("keeps tenths on the step span past ten seconds", () => {
    const fixture = create({
      status: "paused",
      steps: [{ id: "s1", title: "Long step", status: "done", duration: 12_000 }],
    });

    expect(host(fixture).querySelector(".ui-stc__step-time")?.textContent).toBe("12.0s");
  });

  it("shows only the buttons whose handlers exist", () => {
    const fixture = create();

    expect(host(fixture).querySelector(".ui-stc__icon-btn")).toBeNull();
    expect(host(fixture).querySelector('button[aria-label="Now"]')).toBeNull();
    expect(host(fixture).querySelector(".ui-stc__chip-btn")).toBeNull();
  });

  it("shows Resume and a frozen clock while paused", async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    const fixture = create({
      status: "paused",
      startedAt: Date.now() - 126_000,
      onResume,
      steps: steps.map((step, index) => (index === 1 ? { ...step, startedAt: undefined } : step)),
    });

    expect(host(fixture).querySelector(".ui-stc")?.getAttribute("data-status")).toBe("paused");
    expect(host(fixture).querySelector(".ui-stc__state")?.textContent?.trim()).toBe("Paused");
    expect(host(fixture).querySelectorAll(".ui-stc__step-time")[1]?.textContent).toBe("");

    await user.click(host(fixture).querySelector<HTMLButtonElement>(".ui-stc__icon-btn")!);
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it("closes the field, counts the whole plan and drops the shortcut hints when done", () => {
    const fixture = create({ status: "done", startedAt: Date.now() - 60_000 });

    expect(field(fixture).disabled).toBe(true);
    expect(field(fixture).placeholder).toBe("The run has finished");
    expect(host(fixture).querySelector<HTMLButtonElement>(".ui-stc__send")?.disabled).toBe(true);
    expect(host(fixture).querySelector(".ui-stc__compose")?.hasAttribute("data-disabled")).toBe(
      true,
    );
    expect(host(fixture).querySelector(".ui-stc__hint")?.textContent).toContain(
      "Notes still in the queue were not used",
    );
    expect(host(fixture).querySelector(".ui-stc__count")?.textContent).toBe("3 steps");
    expect(host(fixture).querySelector(".ui-stc__state")?.textContent).toContain("Done in 1m 00s");
    expect(host(fixture).querySelectorAll(".ui-stc__step[data-faded]")).toHaveLength(0);
    expect(host(fixture).querySelector('button[aria-label="Pause the run"]')).toBeNull();
  });

  it("fades every step outside the highlight prop", () => {
    const fixture = create({ highlight: ["s2"] });

    expect(host(fixture).querySelectorAll(".ui-stc__step[data-faded]")).toHaveLength(2);
    const titles = [...host(fixture).querySelectorAll(".ui-stc__step-title")];
    const last = titles.find((element) => element.textContent === "Run the suite")!;
    expect(last.closest(".ui-stc__step")?.hasAttribute("data-faded")).toBe(true);
  });

  it("hides the compose area when compose is false", () => {
    const fixture = create({ compose: false });

    expect(host(fixture).querySelector('textarea[aria-label="Steer the agent"]')).toBeNull();
  });

  it("renders the notes an agent picked up and announces them", async () => {
    const fixture = create({ agent: "Opus" });
    const picked: SteerStep[] = steps.map((step, index) =>
      index === 1
        ? {
            ...step,
            notes: [
              { id: "n1", text: "Prefer the shared client", picked: "next" },
              { id: "n2", text: "Skip the legacy path", picked: "now" },
            ],
          }
        : step,
    );

    fixture.componentRef.setInput("steps", picked);
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(host(fixture).querySelector(".ui-stc__sr")?.textContent).toBe(
          "Opus picked up: Skip the legacy path",
        );
      },
      { interval: 5 },
    );

    const note = [...host(fixture).querySelectorAll(".ui-stc__note")].find((element) =>
      element.textContent?.includes("Prefer the shared client"),
    )!;
    expect(note.getAttribute("data-picked")).toBe("next");
    expect(host(fixture).querySelector(".ui-stc__note-tag")?.textContent).toContain("Picked up");
    expect(
      [...host(fixture).querySelectorAll(".ui-stc__note-tag")].some((element) =>
        element.textContent?.includes("Interrupted"),
      ),
    ).toBe(true);
  });

  it("keeps the class override alongside the base class", () => {
    const fixture = create({ className: "mine" });
    expect(host(fixture).querySelector(".ui-stc")?.className).toContain("mine");
  });
});
