import { expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import { ThinkingLoader } from ".";

it("rolls through the phases on the interval", () => {
  vi.useFakeTimers();
  render(() => <ThinkingLoader phases={["One", "Two", "Three"]} interval={1000} />);
  flush();
  expect(screen.getByText("One")).toBeDefined();
  vi.advanceTimersByTime(1000);
  flush();
  expect(screen.getByText("Two")).toBeDefined();
  vi.advanceTimersByTime(1000);
  flush();
  expect(screen.getByText("Three")).toBeDefined();
  vi.advanceTimersByTime(1000);
  flush();
  // Without loop it stops at the last phase.
  expect(screen.getByText("Three")).toBeDefined();
  vi.useRealTimers();
});

it("wraps around with loop", () => {
  vi.useFakeTimers();
  render(() => <ThinkingLoader phases={["One", "Two"]} interval={500} loop />);
  flush();
  vi.advanceTimersByTime(500);
  flush();
  expect(screen.getByText("Two")).toBeDefined();
  vi.advanceTimersByTime(500);
  flush();
  expect(screen.getByText("One")).toBeDefined();
  vi.useRealTimers();
});

it("respects a controlled phase and skips the timer", () => {
  render(() => <ThinkingLoader phases={["One", "Two", "Three"]} phase={1} />);
  flush();
  expect(screen.getByText("Two")).toBeDefined();
});

it("settles on the done label and swaps the spinner for a check", () => {
  render(() => (
    <ThinkingLoader phases={["One"]} done doneLabel={(seconds) => `Thought for ${seconds}s`} />
  ));
  flush();
  const pill = screen.getByRole("status");
  expect(pill.getAttribute("data-done")).toBe("true");
  expect(screen.getByText(/Thought for \d+s/)).toBeDefined();
  expect(pill.querySelector(".ui-tlc__label--shine")).toBeNull();
});

it("accepts a string done label and the small size", () => {
  render(() => <ThinkingLoader done doneLabel="All done" size="sm" />);
  flush();
  expect(screen.getByText("All done")).toBeDefined();
  expect(screen.getByRole("status").getAttribute("data-size")).toBe("sm");
});
