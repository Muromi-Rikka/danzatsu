import { Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import {
  AgentTiming,
  type TimingParticipant,
  type TimingRelay,
  type TimingSegment,
} from "./agent-timing";

@Component({
  selector: "dz-agent-timing-test",
  imports: [AgentTiming],
  template: `
    <dz-agent-timing
      [title]="title()"
      [participants]="participants()"
      [segments]="segments()"
      [relays]="relays()"
      [now]="now()"
      [duration]="duration()"
    />
  `,
})
class Host {
  readonly title = input("Run");
  readonly participants = input<TimingParticipant[]>([]);
  readonly segments = input<TimingSegment[]>([]);
  readonly relays = input<TimingRelay[]>([]);
  readonly now = input<number>();
  readonly duration = input<number>();
}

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

let release: (() => void) | null = null;

/** The bars only exist once the plot has been measured; jsdom reports a width of zero. */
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

function styles(width: number) {
  release = pinWidth(width);
}

afterEach(() => {
  release?.();
  release = null;
  TestBed.resetTestingModule();
});

function render(inputs: {
  title?: string;
  participants?: TimingParticipant[];
  segments?: TimingSegment[];
  relays?: TimingRelay[];
  now?: number;
  duration?: number;
}) {
  TestBed.configureTestingModule({ imports: [Host] });
  const fixture = TestBed.createComponent(Host);
  fixture.componentRef.setInput("title", inputs.title ?? "Run");
  fixture.componentRef.setInput("participants", inputs.participants ?? []);
  fixture.componentRef.setInput("segments", inputs.segments ?? []);
  fixture.componentRef.setInput("relays", inputs.relays ?? []);
  if (inputs.now !== undefined) fixture.componentRef.setInput("now", inputs.now);
  if (inputs.duration !== undefined) fixture.componentRef.setInput("duration", inputs.duration);
  fixture.detectChanges();
  return fixture;
}

const stops = (element: HTMLElement) =>
  [...element.querySelectorAll<HTMLElement>(".ui-atgc__step, .ui-atgc__hand")].filter(
    (node) => node.tabIndex === 0,
  );

const items = (element: HTMLElement, name: string | RegExp) =>
  [...element.querySelectorAll<HTMLElement>(".ui-atgc__step, .ui-atgc__hand")].filter((node) => {
    const label = node.getAttribute("aria-label") ?? "";
    return typeof name === "string" ? label === name : name.test(label);
  });

describe("AgentTiming", () => {
  it("names every step with who, what, when and for how long", () => {
    styles(566);
    const fixture = render({
      title: "Fix the cart total",
      participants,
      segments,
      relays: [...relays, { from: "coder", to: "lead", at: 10, label: "Hand back" }],
      now: 14,
    });
    const element = fixture.nativeElement as HTMLElement;
    const region = element.querySelector("section.ui-atgc");
    expect(region?.getAttribute("aria-labelledby")).toBeTruthy();
    expect(
      element.querySelector(`#${region?.getAttribute("aria-labelledby")}`)?.textContent?.trim(),
    ).toBe("Fix the cart total");
    expect(items(element, "Lead, thinking, Planning the fix, from 0:01 for 3.5s").length).toBe(1);
    expect(items(element, "Coder, waiting on you, from 0:02 for 1s").length).toBe(1);
    expect(items(element, "Coder, tool call, edit_file, from 0:09, still running").length).toBe(1);
    expect(items(element, "Lead handed “Fix rounding” to Coder at 0:09").length).toBe(1);
    expect(items(element, "Coder handed “Hand back” to Lead at 0:10").length).toBe(1);
    // A hand-off that runs upward ends its wire at the top, so the dot sits at 4px.
    expect(element.querySelectorAll(".ui-atgc__hand-dot")[1]?.getAttribute("cy")).toBe("4");
  });

  it("reads the run clock and the running steps in the header", () => {
    styles(566);
    const fixture = render({ participants, segments, now: 14 });
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-atgc__sum-time")?.textContent?.trim()).toBe("0:14");
    expect(element.querySelector(".ui-atgc__sum b")?.textContent).toBe("1");
    expect(element.querySelector(".ui-atgc__sum")?.textContent).toContain("1 tool call");
    expect(
      [...element.querySelectorAll(".ui-atgc__status")].map((node) => [
        node.textContent?.trim(),
        node.getAttribute("data-tone"),
      ]),
    ).toEqual([
      ["", null],
      ["Idle", "idle"],
      ["edit_file", "tool"],
    ]);
    expect(element.querySelector(".ui-atgc__pulse")).toBeTruthy();
    expect(element.querySelector(".ui-atgc__dot")).toBeTruthy();
    expect(element.querySelector(".ui-atgc__now")).toBeTruthy();
  });

  it("hands the floor to the person when an agent waits on them", () => {
    styles(566);
    const fixture = render({
      participants,
      segments: [{ who: "coder", state: "waiting", start: 2, label: "Approve the fix?" }],
      now: 3,
    });
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-atgc__sum-wait")?.textContent?.trim()).toBe("Waiting on you");
    const wait = [...element.querySelectorAll(".ui-atgc__status")].find(
      (node) => node.textContent?.trim() === "Your turn",
    );
    expect(wait?.getAttribute("data-tone")).toBe("wait");
    expect(
      element.querySelector(".ui-atgc__seg .ui-atgc__line") &&
        element.querySelector('.ui-atgc__seg[data-state="waiting"]'),
    ).toBeTruthy();
  });

  it("reports finished work as busy time when the run has stopped", () => {
    styles(566);
    const fixture = render({
      participants,
      segments: [{ who: "coder", state: "tool", start: 1, end: 6, label: "read_file" }],
    });
    const element = fixture.nativeElement as HTMLElement;
    const busy = [...element.querySelectorAll(".ui-atgc__status")].find(
      (node) => node.textContent?.trim() === "5s busy",
    );
    expect(busy?.getAttribute("data-tone")).toBe("idle");
    expect(element.querySelector(".ui-atgc__sum-time")?.textContent?.trim()).toBe("0:06");
    expect(element.querySelector(".ui-atgc__now")).toBeNull();
  });

  it("shows the step card on hover and hides it again", async () => {
    styles(566);
    const user = userEvent.setup();
    const fixture = render({ participants, segments, now: 14 });
    const element = fixture.nativeElement as HTMLElement;
    const step = items(element, /Lead, tool call, search_code/)[0]!;
    await user.hover(step);
    fixture.detectChanges();
    const tip = element.querySelector('[role="tooltip"]');
    expect(tip?.textContent).toContain("search_code");
    expect(tip?.textContent).toContain("Tool call");
    expect(step.getAttribute("data-dim")).toBeNull();
    await user.unhover(step);
    fixture.detectChanges();
    expect(element.querySelector('[role="tooltip"]')).toBeNull();
  });

  it("walks steps with the arrow keys and jumps rows", async () => {
    styles(566);
    const user = userEvent.setup();
    const fixture = render({ participants, segments, now: 14 });
    const element = fixture.nativeElement as HTMLElement;
    const thinking = items(element, /Lead, thinking/)[0]!;
    expect(thinking.getAttribute("tabindex")).toBe("0");
    thinking.focus();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(items(element, /Lead, tool call, search_code/)[0]);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(items(element, /Coder, waiting on you/)[0]);
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(items(element, /Coder, tool call, edit_file/)[0]);
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(items(element, /Coder, waiting on you/)[0]);
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(items(element, /Coder, tool call, edit_file/)[0]);
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(items(element, /Lead, tool call, search_code/)[0]);
  });

  it("keeps a single tab stop and moves it with the arrows", async () => {
    styles(566);
    const user = userEvent.setup();
    const fixture = render({ participants, segments, now: 14 });
    const element = fixture.nativeElement as HTMLElement;
    expect(stops(element).length).toBe(1);
    expect(stops(element)[0]?.getAttribute("aria-label")).toContain("Lead, thinking");
    stops(element)[0]?.focus();
    await user.keyboard("{ArrowRight}");
    expect(stops(element).length).toBe(1);
    expect(stops(element)[0]?.getAttribute("aria-label")).toContain("Lead, tool call");
  });

  it("walks the palette after the default blue and leaves colored rows out of it", () => {
    styles(566);
    const fixture = render({
      participants: [
        { id: "you", name: "You", kind: "person" },
        { id: "lead", name: "Lead" },
        { id: "coder", name: "Coder" },
        { id: "tester", name: "Tester" },
        { id: "reviewer", name: "Reviewer", color: "rgb(1, 2, 3)" },
        { id: "docs", name: "Docs" },
      ],
      segments: [],
    });
    const element = fixture.nativeElement as HTMLElement;
    const tints = [...element.querySelectorAll<HTMLElement>(".ui-atgc__who")].map((node) =>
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

  it("says so when there is nothing to draw", () => {
    styles(566);
    let fixture = render({ participants: [], segments: [] });
    let element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-atgc__empty")?.textContent?.trim()).toBe(
      "No participants yet",
    );
    fixture.destroy();
    TestBed.resetTestingModule();
    fixture = render({ participants, segments: [] });
    element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-atgc__empty")?.textContent?.trim()).toBe(
      "Nothing happened yet",
    );
  });

  it("draws the time axis from the run span", () => {
    styles(566);
    const fixture = render({ participants, segments, now: 14 });
    const element = fixture.nativeElement as HTMLElement;
    const ticks = [...element.querySelectorAll(".ui-atgc__tick")].map((tick) =>
      tick.textContent?.trim(),
    );
    expect(ticks[0]).toBe("0:00");
    expect(ticks).toContain("0:10");
    expect(element.querySelector('.ui-atgc__tick[data-edge="start"]')).toBeTruthy();
  });

  it("keeps the Consumer's className on the root and the rows count in a custom property", () => {
    styles(566);
    const fixture = render({ participants, segments, now: 14 });
    const element = fixture.nativeElement as HTMLElement;
    const root = element.querySelector("section");
    expect(root?.className).toBe("ui-atgc");
    expect(root?.style.getPropertyValue("--ui-atgc-rows")).toBe("3");
  });
});
