import { expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import { ThinkingLoader } from ".";

it("rolls through the phases on the interval", async () => {
  vi.useFakeTimers();
  render(ThinkingLoader, { props: { phases: ["One", "Two", "Three"], interval: 1000 } });
  expect(screen.getByText("One")).toBeDefined();
  vi.advanceTimersByTime(1000);
  await nextTick();
  expect(screen.getByText("Two")).toBeDefined();
  vi.advanceTimersByTime(1000);
  await nextTick();
  expect(screen.getByText("Three")).toBeDefined();
  vi.advanceTimersByTime(1000);
  await nextTick();
  // Without loop it stops at the last phase.
  expect(screen.getByText("Three")).toBeDefined();
  vi.useRealTimers();
});

it("wraps around with loop", async () => {
  vi.useFakeTimers();
  render(ThinkingLoader, { props: { phases: ["One", "Two"], interval: 500, loop: true } });
  vi.advanceTimersByTime(500);
  await nextTick();
  expect(screen.getByText("Two")).toBeDefined();
  vi.advanceTimersByTime(500);
  await nextTick();
  expect(screen.getByText("One")).toBeDefined();
  vi.useRealTimers();
});

it("respects a controlled phase and skips the timer", () => {
  render(ThinkingLoader, { props: { phases: ["One", "Two", "Three"], phase: 1 } });
  expect(screen.getByText("Two")).toBeDefined();
});

it("settles on the done label and swaps the spinner for a check", () => {
  render(ThinkingLoader, {
    props: {
      phases: ["One"],
      done: true,
      doneLabel: (seconds: number) => `Thought for ${seconds}s`,
    },
  });
  const pill = screen.getByRole("status");
  expect(pill.getAttribute("data-done")).toBe("true");
  expect(screen.getByText(/Thought for \d+s/)).toBeDefined();
  expect(pill.querySelector(".ui-tlc__label--shine")).toBeNull();
});

it("accepts a string done label and the small size", () => {
  render(ThinkingLoader, { props: { done: true, doneLabel: "All done", size: "sm" } });
  expect(screen.getByText("All done")).toBeDefined();
  expect(screen.getByRole("status").getAttribute("data-size")).toBe("sm");
});
