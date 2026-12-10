import { expect, it, vi } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { nextTick } from "vue";
import { ThinkingState, type ThinkingEntry } from ".";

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

function mount(overrides: Record<string, unknown> = {}) {
  return render(ThinkingState, { props: { steps, stepMs: 1000, ...overrides } });
}

it("reveals steps one by one and marks the active one", async () => {
  vi.useFakeTimers();
  mount();
  await nextTick();
  expect(screen.getByText("Searching")).toBeDefined();
  expect(screen.getByRole("button", { name: /Thinking/ }).getAttribute("aria-expanded")).toBe(
    "true",
  );
  vi.advanceTimersByTime(1800); // search steps wait pace + per-source stagger
  await nextTick();
  expect(screen.getByText("Reading 7 sources about the trip")).toBeDefined();
  // The past step falls back to its inactive label.
  expect(screen.getByText("Searched")).toBeDefined();
  expect(screen.queryByText("Searching")).toBeNull();
  vi.advanceTimersByTime(1000);
  await nextTick();
  expect(screen.getByText("Comparing flights and hotels")).toBeDefined();
  vi.useRealTimers();
});

it("finishes with the done label and reports the seconds", async () => {
  const onDone = vi.fn();
  vi.useFakeTimers();
  mount({ onDone });
  await nextTick();
  vi.advanceTimersByTime(5000);
  await nextTick();
  expect(screen.getByText("Finished thinking")).toBeDefined();
  expect(screen.getByText(/Worked for \d+s/)).toBeDefined();
  expect(onDone).toHaveBeenCalled();
  vi.useRealTimers();
});

it("folds the list away with collapseOnDone", async () => {
  vi.useFakeTimers();
  mount({ collapseOnDone: true });
  await nextTick();
  vi.advanceTimersByTime(5000);
  await nextTick();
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
  await nextTick();
  expect(head.getAttribute("aria-expanded")).toBe("false");
  await user.click(head);
  await nextTick();
  expect(head.getAttribute("aria-expanded")).toBe("true");
});

it("unfolds and refolds the extra sources", async () => {
  const user = userEvent.setup();
  mount();
  const more = screen.getByRole("button", { name: "+2 more" });
  await user.click(more);
  await nextTick();
  expect(screen.getByText("Google Flights – LIS")).toBeDefined();
  expect(screen.getByRole("button", { name: "Show less" })).toBeDefined();
  await user.click(screen.getByRole("button", { name: "Show less" }));
  await nextTick();
  expect(screen.queryByText("Google Flights – LIS")).toBeNull();
});
