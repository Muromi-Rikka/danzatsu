import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { nextTick } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import {
  AgentTiming,
  type TimingRelay,
  type TimingParticipant,
  type TimingSegment,
} from "./agent-timing";

const participants: TimingParticipant[] = [
  { id: "you", name: "You", kind: "person" },
  { id: "lead", name: "Lead" },
  { id: "coder", name: "Coder" },
];

const segments: TimingSegment[] = [
  { who: "lead", state: "thinking", start: 0.5, end: 4, label: "Planning the fix" },
  { who: "lead", state: "tool", start: 4, end: 8, label: "search_code" },
  { who: "coder", state: "waiting", start: 2, end: 3 },
  { who: "coder", state: "tool", start: 9, label: "edit_file" },
];

const relays: TimingRelay[] = [{ from: "lead", to: "coder", at: 8.6, label: "Fix rounding" }];

const stops = () =>
  [...document.querySelectorAll<HTMLElement>(".ui-atgc__step, .ui-atgc__hand")].filter(
    (element) => element.tabIndex === 0,
  );

/**
 * The bars only exist once the plot has been measured; jsdom reports a width of zero, so every
 * test pins one.
 */
function pinWidth(width: number) {
  const original = Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth");
  Object.defineProperty(Element.prototype, "clientWidth", {
    configurable: true,
    get: () => width,
  });
  return () => {
    if (original) Object.defineProperty(Element.prototype, "clientWidth", original);
    else Reflect.deleteProperty(Element.prototype, "clientWidth");
  };
}

let release: (() => void) | null = null;

afterEach(() => {
  release?.();
  release = null;
});

function styles(length: number) {
  release = pinWidth(length);
}

describe("AgentTiming", () => {
  it("names every step with who, what, when and for how long", async () => {
    styles(566);
    render(AgentTiming, {
      props: {
        title: "Fix the cart total",
        participants,
        segments,
        relays,
        now: 14,
      },
    });
    await nextTick();
    expect(screen.getByRole("region", { name: "Fix the cart total" })).toBeTruthy();
    expect(
      screen.getByRole("listitem", {
        name: "Lead, thinking, Planning the fix, from 0:01 for 3.5s",
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("listitem", {
        name: "Coder, waiting on you, from 0:02 for 1s",
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("listitem", {
        name: "Coder, tool call, edit_file, from 0:09, still running",
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("listitem", { name: "Lead handed “Fix rounding” to Coder at 0:09" }),
    ).toBeTruthy();
  });

  it("reads the run clock and the running steps in the header", async () => {
    styles(566);
    render(AgentTiming, { props: { participants, segments, now: 14 } });
    await nextTick();
    expect(document.querySelector(".ui-atgc__sum-time")?.textContent).toBe("0:14");
    expect(screen.getByText("1").tagName).toBe("B");
    expect(screen.getByText(/tool call$/).textContent).toBe("1 tool call");
    expect(
      [...document.querySelectorAll(".ui-atgc__status")].map((node) => [
        node.textContent,
        node.getAttribute("data-tone"),
      ]),
    ).toEqual([
      ["", null],
      ["Idle", "idle"],
      ["edit_file", "tool"],
    ]);
    expect(document.querySelector(".ui-atgc__pulse")).toBeTruthy();
    expect(document.querySelector(".ui-atgc__dot")).toBeTruthy();
    expect(document.querySelector(".ui-atgc__now")).toBeTruthy();
  });

  it("lays the clock, ticks and step overlays out in pixels", async () => {
    styles(566);
    render(AgentTiming, { props: { participants, segments, now: 14 } });
    await nextTick();
    const now = document.querySelector<HTMLElement>(".ui-atgc__now");
    const pill = document.querySelector<HTMLElement>(".ui-atgc__now-pill");
    const tick = document.querySelector<HTMLElement>(".ui-atgc__tick");
    const step = document.querySelector<HTMLElement>(".ui-atgc__step");
    // Vue does not append `px` to inline style numbers, and CSSOM drops a bare number.
    expect(now?.style.left).toMatch(/\d+(\.\d+)?px/);
    expect(pill?.style.left).toMatch(/\d+(\.\d+)?px/);
    expect(tick?.style.left).toMatch(/\d+(\.\d+)?px/);
    expect(step?.style.left).toMatch(/\d+(\.\d+)?px/);
    expect(step?.style.width).toMatch(/\d+(\.\d+)?px/);
    expect(step?.style.top).toMatch(/\d+(\.\d+)?px/);
    expect(step?.style.height).toMatch(/\d+(\.\d+)?px/);
  });

  it("hands the floor to the person when an agent waits on them", async () => {
    styles(566);
    render(AgentTiming, {
      props: {
        participants,
        segments: [{ who: "coder", state: "waiting", start: 2, label: "Approve the fix?" }],
        now: 3,
      },
    });
    await nextTick();
    expect(screen.getByText("Waiting on you").className).toBe("ui-atgc__sum-wait");
    expect(screen.getByText("Your turn").getAttribute("data-tone")).toBe("wait");
    expect(screen.getByText("Waiting").getAttribute("data-tone")).toBe("wait");
    expect(document.querySelector('.ui-atgc__seg[data-state="waiting"]')).toBeTruthy();
  });

  it("reports finished work as busy time when the run has stopped", async () => {
    styles(566);
    render(AgentTiming, {
      props: {
        participants,
        segments: [{ who: "coder", state: "tool", start: 1, end: 6, label: "read_file" }],
      },
    });
    await nextTick();
    expect(screen.getByText("5s busy").getAttribute("data-tone")).toBe("idle");
    expect(document.querySelector(".ui-atgc__sum-time")?.textContent).toBe("0:06");
    expect(document.querySelector(".ui-atgc__now")).toBeNull();
  });

  it("shows the step card on hover and hides it again", async () => {
    styles(566);
    const user = userEvent.setup();
    render(AgentTiming, { props: { participants, segments, now: 14 } });
    await nextTick();
    const step = screen.getByRole("listitem", { name: /Lead, tool call, search_code/ });
    await user.hover(step);
    await nextTick();
    const tip = screen.getByRole("tooltip");
    expect(tip.textContent).toContain("search_code");
    expect(tip.textContent).toContain("Tool call");
    expect(step.getAttribute("data-dim")).toBeNull();
    await user.unhover(step);
    await nextTick();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("walks steps with the arrow keys and jumps rows", async () => {
    styles(566);
    const user = userEvent.setup();
    render(AgentTiming, { props: { participants, segments, now: 14 } });
    await nextTick();
    const thinking = screen.getByRole("listitem", { name: /Lead, thinking/ });
    expect(thinking.getAttribute("tabindex")).toBe("0");
    thinking.focus();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(
      screen.getByRole("listitem", { name: /Lead, tool call, search_code/ }),
    );
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(
      screen.getByRole("listitem", { name: /Coder, waiting on you/ }),
    );
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(
      screen.getByRole("listitem", { name: /Coder, tool call, edit_file/ }),
    );
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(
      screen.getByRole("listitem", { name: /Coder, waiting on you/ }),
    );
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(
      screen.getByRole("listitem", { name: /Coder, tool call, edit_file/ }),
    );
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(
      screen.getByRole("listitem", { name: /Lead, tool call, search_code/ }),
    );
  });

  it("keeps a single tab stop and moves it with the arrows", async () => {
    styles(566);
    const user = userEvent.setup();
    render(AgentTiming, { props: { participants, segments, now: 14 } });
    await nextTick();
    expect(stops().length).toBe(1);
    expect(stops()[0]?.getAttribute("aria-label")).toContain("Lead, thinking");
    stops()[0]?.focus();
    await user.keyboard("{ArrowRight}");
    expect(stops().length).toBe(1);
    expect(stops()[0]?.getAttribute("aria-label")).toContain("Lead, tool call");
  });

  it("walks the palette after the default blue and leaves colored rows out of it", async () => {
    styles(566);
    render(AgentTiming, {
      props: {
        participants: [
          { id: "you", name: "You", kind: "person" },
          { id: "lead", name: "Lead" },
          { id: "coder", name: "Coder" },
          { id: "tester", name: "Tester" },
          { id: "reviewer", name: "Reviewer", color: "rgb(1, 2, 3)" },
          { id: "docs", name: "Docs" },
        ],
        segments: [],
      },
    });
    await nextTick();
    const tints = [...document.querySelectorAll<HTMLElement>(".ui-atgc__who")].map((node) =>
      node.style.getPropertyValue("--ui-atgc-c"),
    );
    expect(tints).toEqual([
      "var(--ui-atgc-person)",
      "var(--ui-atgc-blue)",
      "rgba(166, 81, 240, 0.85)",
      "rgba(20, 179, 240, 0.85)",
      "rgb(1, 2, 3)",
      "rgba(95, 200, 138, 0.9)",
    ]);
  });

  it("says so when there is nothing to draw", async () => {
    styles(566);
    const mounted = render(AgentTiming, { props: { participants: [], segments: [] } });
    await nextTick();
    expect(screen.getByText("No participants yet")).toBeTruthy();
    mounted.unmount();
    render(AgentTiming, { props: { participants, segments: [] } });
    await nextTick();
    expect(screen.getByText("Nothing happened yet")).toBeTruthy();
  });

  it("draws the time axis from the run span", async () => {
    styles(566);
    render(AgentTiming, { props: { participants, segments, now: 14 } });
    await nextTick();
    const ticks = [...document.querySelectorAll(".ui-atgc__tick")].map((tick) => tick.textContent);
    expect(ticks[0]).toBe("0:00");
    expect(ticks).toContain("0:10");
    expect(document.querySelector('.ui-atgc__tick[data-edge="start"]')).toBeTruthy();
  });
});
