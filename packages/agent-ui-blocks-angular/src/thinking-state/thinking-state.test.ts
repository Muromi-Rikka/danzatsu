import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThinkingState, type ThinkingEntry } from "./thinking-state";

const steps: ThinkingEntry[] = [
  {
    kind: "search",
    label: "Searched",
    activeLabel: "Searching",
    sources: [
      { label: "Slack – #team-offsite" },
      { label: "X – @lisbonguide" },
      { label: "Notion – Offsite plan" },
      { label: "Wikipedia – Lisbon" },
    ],
    moreSources: [{ label: "Google Flights – LIS" }, { label: "Booking.com – Lisbon" }],
  },
  { label: "Reading 7 sources about the trip" },
  { label: "Comparing flights and hotels" },
];

function settle(fixture: ComponentFixture<ThinkingState>): void {
  fixture.detectChanges();
  fixture.detectChanges();
}

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<ThinkingState> {
  const fixture = TestBed.createComponent(ThinkingState);
  fixture.componentRef.setInput("steps", steps);
  fixture.componentRef.setInput("stepMs", 1000);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  settle(fixture);
  return fixture;
}

function hasText(fixture: ComponentFixture<ThinkingState>, text: string): boolean {
  return (fixture.nativeElement as HTMLElement).textContent.includes(text);
}

function buttonWith(fixture: ComponentFixture<ThinkingState>, text: string): HTMLButtonElement {
  return [...fixture.nativeElement.querySelectorAll("button")].find((button: HTMLElement) =>
    button.textContent.includes(text),
  ) as HTMLButtonElement;
}

function header(fixture: ComponentFixture<ThinkingState>): HTMLButtonElement {
  return fixture.nativeElement.querySelector(".ui-thinkc__head") as HTMLButtonElement;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("ThinkingState", () => {
  it("reveals steps one by one and marks the active one", () => {
    vi.useFakeTimers();
    const fixture = mount();
    expect(hasText(fixture, "Searching")).toBe(true);
    expect(header(fixture).getAttribute("aria-expanded")).toBe("true");
    vi.advanceTimersByTime(1800); // search steps wait pace + per-source stagger
    settle(fixture);
    expect(hasText(fixture, "Reading 7 sources about the trip")).toBe(true);
    // The past step falls back to its inactive label.
    expect(hasText(fixture, "Searched")).toBe(true);
    expect(hasText(fixture, "Searching")).toBe(false);
    vi.advanceTimersByTime(1000);
    settle(fixture);
    expect(hasText(fixture, "Comparing flights and hotels")).toBe(true);
  });

  it("finishes with the done label and reports the seconds", () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const fixture = TestBed.createComponent(ThinkingState);
    fixture.componentRef.setInput("steps", steps);
    fixture.componentRef.setInput("stepMs", 1000);
    fixture.componentInstance.onDone.subscribe(onDone);
    settle(fixture);
    vi.advanceTimersByTime(5000);
    settle(fixture);
    expect(hasText(fixture, "Finished thinking")).toBe(true);
    expect(fixture.nativeElement.textContent as string).toMatch(/Worked for \d+s/);
    expect(onDone).toHaveBeenCalled();
  });

  it("folds the list away with collapseOnDone", () => {
    vi.useFakeTimers();
    const fixture = mount({ collapseOnDone: true });
    vi.advanceTimersByTime(5000);
    settle(fixture);
    expect(header(fixture).getAttribute("aria-expanded")).toBe("false");
  });

  it("toggles the fold from the header", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const head = header(fixture);
    await user.click(head);
    settle(fixture);
    expect(header(fixture).getAttribute("aria-expanded")).toBe("false");
    await user.click(header(fixture));
    settle(fixture);
    expect(header(fixture).getAttribute("aria-expanded")).toBe("true");
    fixture.destroy();
  });

  it("unfolds and refolds the extra sources", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    await user.click(buttonWith(fixture, "+2 more"));
    settle(fixture);
    expect(hasText(fixture, "Google Flights – LIS")).toBe(true);
    expect(buttonWith(fixture, "Show less")).not.toBeUndefined();
    await user.click(buttonWith(fixture, "Show less"));
    settle(fixture);
    expect(hasText(fixture, "Google Flights – LIS")).toBe(false);
    fixture.destroy();
  });
});
