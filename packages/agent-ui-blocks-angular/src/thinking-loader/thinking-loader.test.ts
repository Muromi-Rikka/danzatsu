import { ComponentFixture, TestBed } from "@angular/core/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThinkingLoader } from "./thinking-loader";

function settle(fixture: ComponentFixture<ThinkingLoader>): void {
  fixture.detectChanges();
  fixture.detectChanges();
}

function labelText(fixture: ComponentFixture<ThinkingLoader>): string {
  const labels = [...fixture.nativeElement.querySelectorAll(".ui-tlc__label")] as HTMLElement[];
  return (
    labels.find((label) => !label.classList.contains("ui-tlc__label--out"))?.textContent.trim() ??
    ""
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe("ThinkingLoader", () => {
  it("rolls through the phases on the interval", () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(ThinkingLoader);
    fixture.componentRef.setInput("phases", ["One", "Two", "Three"]);
    fixture.componentRef.setInput("interval", 1000);
    settle(fixture);
    expect(labelText(fixture)).toBe("One");
    vi.advanceTimersByTime(1000);
    settle(fixture);
    expect(labelText(fixture)).toBe("Two");
    vi.advanceTimersByTime(1000);
    settle(fixture);
    expect(labelText(fixture)).toBe("Three");
    vi.advanceTimersByTime(1000);
    settle(fixture);
    // Without loop it stops at the last phase.
    expect(labelText(fixture)).toBe("Three");
  });

  it("wraps around with loop", () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(ThinkingLoader);
    fixture.componentRef.setInput("phases", ["One", "Two"]);
    fixture.componentRef.setInput("interval", 500);
    fixture.componentRef.setInput("loop", true);
    settle(fixture);
    vi.advanceTimersByTime(500);
    settle(fixture);
    expect(labelText(fixture)).toBe("Two");
    vi.advanceTimersByTime(500);
    settle(fixture);
    expect(labelText(fixture)).toBe("One");
  });

  it("respects a controlled phase and skips the timer", () => {
    const fixture = TestBed.createComponent(ThinkingLoader);
    fixture.componentRef.setInput("phases", ["One", "Two", "Three"]);
    fixture.componentRef.setInput("phase", 1);
    settle(fixture);
    expect(labelText(fixture)).toBe("Two");
  });

  it("settles on the done label and swaps the spinner for a check", () => {
    const fixture = TestBed.createComponent(ThinkingLoader);
    fixture.componentRef.setInput("phases", ["One"]);
    fixture.componentRef.setInput("done", true);
    fixture.componentRef.setInput("doneLabel", (seconds: number) => `Thought for ${seconds}s`);
    settle(fixture);
    const pill = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect(pill.getAttribute("data-done")).toBe("true");
    expect(pill.querySelector(".ui-tlc__check")).not.toBeNull();
    expect(labelText(fixture)).toMatch(/Thought for \d+s/);
    expect(pill.querySelector(".ui-tlc__shine")).toBeNull();
  });

  it("accepts a string done label and the small size", () => {
    const fixture = TestBed.createComponent(ThinkingLoader);
    fixture.componentRef.setInput("done", true);
    fixture.componentRef.setInput("doneLabel", "All done");
    fixture.componentRef.setInput("size", "sm");
    settle(fixture);
    expect(labelText(fixture)).toBe("All done");
    expect(
      (fixture.nativeElement.querySelector('[role="status"]') as HTMLElement).getAttribute(
        "data-size",
      ),
    ).toBe("sm");
  });
});
