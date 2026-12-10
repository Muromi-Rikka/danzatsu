import { expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { ThinkingState, type ThinkingEntry, type ThinkingStateProps } from ".";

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

function mount(overrides: Partial<ThinkingStateProps> = {}) {
  const result = render(() => <ThinkingState steps={steps} stepMs={1000} {...overrides} />);
  flush();
  return result;
}

it("reveals steps one by one and marks the active one", () => {
  vi.useFakeTimers();
  mount();
  expect(screen.getByText("Searching")).toBeDefined();
  expect(screen.getByRole("button", { name: /Thinking/ }).getAttribute("aria-expanded")).toBe(
    "true",
  );
  vi.advanceTimersByTime(1800); // search steps wait pace + per-source stagger
  flush();
  expect(screen.getByText("Reading 7 sources about the trip")).toBeDefined();
  // The past step falls back to its inactive label.
  expect(screen.getByText("Searched")).toBeDefined();
  expect(screen.queryByText("Searching")).toBeNull();
  vi.advanceTimersByTime(1000);
  flush();
  expect(screen.getByText("Comparing flights and hotels")).toBeDefined();
  vi.useRealTimers();
});

it("finishes with the done label and reports the seconds", () => {
  const onDone = vi.fn();
  vi.useFakeTimers();
  mount({ onDone });
  vi.advanceTimersByTime(5000);
  flush();
  expect(screen.getByText("Finished thinking")).toBeDefined();
  expect(screen.getByText(/Worked for \d+s/)).toBeDefined();
  expect(onDone).toHaveBeenCalled();
  vi.useRealTimers();
});

it("folds the list away with collapseOnDone", () => {
  vi.useFakeTimers();
  mount({ collapseOnDone: true });
  vi.advanceTimersByTime(5000);
  flush();
  expect(screen.getByRole("button", { name: /Worked for/ }).getAttribute("aria-expanded")).toBe(
    "false",
  );
  vi.useRealTimers();
});

it("toggles the fold from the header", async () => {
  const user = userEvent.setup();
  mount();
  const head = screen.getByRole("button", { name: /Thinking/ });
  await user.click(head);
  flush();
  expect(head.getAttribute("aria-expanded")).toBe("false");
  await user.click(head);
  flush();
  expect(head.getAttribute("aria-expanded")).toBe("true");
});

it("unfolds and refolds the extra sources", async () => {
  const user = userEvent.setup();
  mount();
  const more = screen.getByRole("button", { name: "+2 more" });
  await user.click(more);
  flush();
  expect(screen.getByText("Google Flights – LIS")).toBeDefined();
  expect(screen.getByRole("button", { name: "Show less" })).toBeDefined();
  await user.click(screen.getByRole("button", { name: "Show less" }));
  flush();
  expect(screen.queryByText("Google Flights – LIS")).toBeNull();
});
