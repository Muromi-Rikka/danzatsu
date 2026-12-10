import type { Type } from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import FailedExample from "../examples/response-stream/failed-with-what-went-wrong";
import SteerExample from "../examples/response-stream/a-steer-and-a-queued-message";
import LostExample from "../examples/run-controls/lost-connection";
import DemoPage from "../pages/response-stream";

/**
 * The examples stream by scheduling one timer per batch and letting the next
 * effect run read the fresh word count. An effect that only tracks `status`
 * stops after a single batch, so the answer never reaches its end. These tests
 * pin the full run of each example under a frozen clock.
 */

const live: ComponentFixture<unknown>[] = [];

/** The examples stream on timers; jsdom's `performance` has to stay real for the menus. */
function freezeClock(): void {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
}

function mount<T>(component: Type<T>): ComponentFixture<T> {
  const fixture = TestBed.createComponent(component);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  fixture.detectChanges();
  live.push(fixture as ComponentFixture<unknown>);
  return fixture;
}

function statusOf(fixture: ComponentFixture<unknown>): string | null {
  return (
    (fixture.nativeElement as HTMLElement)
      .querySelector("[data-status]")
      ?.getAttribute("data-status") ?? null
  );
}

/** The rendered answer, whitespace-collapsed. */
function answerOf(fixture: ComponentFixture<unknown>): string {
  const paragraphs = [
    ...(fixture.nativeElement as HTMLElement).querySelectorAll(".ui-rstrc__p, .ui-rclc__part"),
  ].map((node) => node.textContent ?? "");
  return paragraphs.join(" ").replace(/\s+/g, " ").trim();
}

/** The answer the demo streams towards, as the DOM spells it. */
function streamBatches(fixture: ComponentFixture<unknown>, batches: number): void {
  for (let step = 0; step < batches; step += 1) {
    vi.advanceTimersByTime(80);
    fixture.detectChanges();
    fixture.detectChanges();
  }
}

function runToDone(fixture: ComponentFixture<unknown>, cap = 400): void {
  for (let step = 0; step < cap && statusOf(fixture) !== "done"; step += 1) {
    vi.advanceTimersByTime(80);
    fixture.detectChanges();
    fixture.detectChanges();
  }
}

function press(fixture: ComponentFixture<unknown>, label: RegExp): void {
  const found = [...(fixture.nativeElement as HTMLElement).querySelectorAll("button")].find(
    (entry) => label.test((entry.getAttribute("aria-label") ?? entry.textContent ?? "").trim()),
  );
  if (!found) throw new Error(`button ${String(label)} is missing`);
  found.click();
  fixture.detectChanges();
  fixture.detectChanges();
}

afterEach(() => {
  while (live.length > 0) live.pop()?.destroy();
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("example timelines", () => {
  it("keeps the steering example streaming well past its first batch", () => {
    freezeClock();
    const fixture = mount(SteerExample);
    expect(statusOf(fixture)).toBe("streaming");
    expect(answerOf(fixture).length).toBeLessThan(40);

    streamBatches(fixture, 10);

    expect(statusOf(fixture)).toBe("streaming");
    expect(answerOf(fixture).length).toBeGreaterThan(100);
  });

  it("streams the steering example to done with the whole answer", () => {
    freezeClock();
    const fixture = mount(SteerExample);
    runToDone(fixture);

    expect(statusOf(fixture)).toBe("done");
    expect(answerOf(fixture)).toContain("Roll the new billing page out in three steps.");
    expect(answerOf(fixture)).toContain("once conversion holds for a full week");
    expect(answerOf(fixture).length).toBe(385);
  });

  it("resumes the failed example from Retry and reaches the end of the answer", () => {
    freezeClock();
    const fixture = mount(FailedExample);
    expect(statusOf(fixture)).toBe("failed");

    press(fixture, /Retry/);
    expect(statusOf(fixture)).toBe("streaming");

    streamBatches(fixture, 10);
    expect(answerOf(fixture).length).toBeGreaterThan(120);

    runToDone(fixture);

    expect(statusOf(fixture)).toBe("done");
    expect(answerOf(fixture)).toContain("I'll draft the rollout checklist next");
    expect(answerOf(fixture).length).toBe(312);
  });

  it("resumes the lost-connection example from Resume and reaches the end of the answer", () => {
    freezeClock();
    const fixture = mount(LostExample);
    expect(statusOf(fixture)).toBe("error");

    press(fixture, /Resume/);
    expect(statusOf(fixture)).toBe("running");

    streamBatches(fixture, 10);
    expect(answerOf(fixture).length).toBeGreaterThan(120);

    runToDone(fixture);

    expect(statusOf(fixture)).toBe("done");
    expect(answerOf(fixture)).toContain("Cais do Sodré");
  });

  it("streams the main demo through its stop, failure and done beats", () => {
    freezeClock();
    const fixture = mount(DemoPage);

    const beats: string[] = [];
    for (let step = 0; step < 800 && statusOf(fixture) !== "done"; step += 1) {
      const beat = statusOf(fixture) ?? "";
      if (beats[beats.length - 1] !== beat) beats.push(beat);
      vi.advanceTimersByTime(100);
      fixture.detectChanges();
      fixture.detectChanges();
    }

    expect(beats).toContain("stopped");
    expect(beats).toContain("failed");
    expect(statusOf(fixture)).toBe("done");
    expect(answerOf(fixture)).toContain("I'll draft the rollout checklist next");
  });
});
