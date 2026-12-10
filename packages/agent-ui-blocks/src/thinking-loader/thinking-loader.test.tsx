import { act } from "react";
import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ThinkingLoader } from ".";

it("rolls through the phases on the interval", () => {
  vi.useFakeTimers();
  render(<ThinkingLoader phases={["One", "Two", "Three"]} interval={1000} />);
  expect(screen.getByText("One")).toBeDefined();
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(screen.getByText("Two")).toBeDefined();
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(screen.getByText("Three")).toBeDefined();
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  // Without loop it stops at the last phase.
  expect(screen.getByText("Three")).toBeDefined();
  vi.useRealTimers();
});

it("wraps around with loop", () => {
  vi.useFakeTimers();
  render(<ThinkingLoader phases={["One", "Two"]} interval={500} loop />);
  act(() => {
    vi.advanceTimersByTime(500);
  });
  expect(screen.getByText("Two")).toBeDefined();
  act(() => {
    vi.advanceTimersByTime(500);
  });
  expect(screen.getByText("One")).toBeDefined();
  vi.useRealTimers();
});

it("respects a controlled phase and skips the timer", () => {
  render(<ThinkingLoader phases={["One", "Two", "Three"]} phase={1} />);
  expect(screen.getByText("Two")).toBeDefined();
});

it("settles on the done label and swaps the spinner for a check", () => {
  render(
    <ThinkingLoader phases={["One"]} done doneLabel={(seconds) => `Thought for ${seconds}s`} />,
  );
  const pill = screen.getByRole("status");
  expect(pill.getAttribute("data-done")).toBe("true");
  expect(screen.getByText(/Thought for \d+s/)).toBeDefined();
  expect(pill.querySelector(".ui-tlc__label--shine")).toBeNull();
});

it("accepts a string done label and the small size", () => {
  render(<ThinkingLoader done doneLabel="All done" size="sm" />);
  expect(screen.getByText("All done")).toBeDefined();
  expect(screen.getByRole("status").getAttribute("data-size")).toBe("sm");
});
