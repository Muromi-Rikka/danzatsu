import {
  ChangeDetectionStrategy,
  Component,
  computed,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgentRecap, type RecapEvent } from "./agent-recap";

const SINCE = Date.UTC(2026, 4, 12, 8);
const AT = (minutes: number) => SINCE + minutes * 60_000;

const EVENTS: RecapEvent[] = [
  {
    id: "e1",
    at: AT(20),
    kind: "needs",
    title: "Approve the pricing migration",
    detail: "Three files changed, one test fails.",
    action: "Approve",
    doneLabel: "Approved",
  },
  {
    id: "e2",
    at: AT(42),
    kind: "failed",
    title: "Crawl the docs site",
    detail: "Blocked by a 403 after 214 pages.",
  },
  { id: "e3", at: AT(60), kind: "done", title: "Rebuilt the search index" },
  { id: "e4", at: AT(90), kind: "done", title: "Shipped 4 pull requests" },
  { id: "e5", at: AT(65), kind: "done", title: "Wrote the release notes" },
  { id: "e6", at: AT(75), kind: "done", title: "Answered 12 support threads" },
];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<AgentRecap> {
  const fixture = TestBed.createComponent(AgentRecap);
  fixture.componentRef.setInput("events", EVENTS);
  fixture.componentRef.setInput("since", SINCE);
  fixture.componentRef.setInput("until", AT(120));
  fixture.componentRef.setInput("replay", 0);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentRecap>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function card(fixture: ComponentFixture<AgentRecap>, id: string): HTMLElement {
  const node = root(fixture).querySelector<HTMLElement>(`[data-card-id="${id}"]`);
  if (!node) throw new Error(`no card ${id}`);
  return node;
}

function button(fixture: ComponentFixture<AgentRecap>, name: string): HTMLElement {
  const node = root(fixture).querySelector<HTMLElement>(`button[aria-label="${name}"]`);
  if (!node) throw new Error(`no button ${name}`);
  return node;
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("AgentRecap", () => {
  it("renders lanes with full counts and the limited cards", () => {
    const fixture = mount({ limit: 2 });

    const section = root(fixture).querySelector(".ui-rcp")!;
    expect(section).toHaveAttribute("aria-label", "While you were away");
    expect(section.getAttribute("style")).toContain("--ui-rcp-limit");

    const laneN = (kind: string) =>
      root(fixture)
        .querySelector(`.ui-rcp__lane[data-kind="${kind}"] .ui-rcp__lane-n`)!
        .textContent!.trim();
    expect(laneN("needs")).toBe("1");
    expect(laneN("failed")).toBe("1");
    expect(laneN("done")).toBe("4");

    expect(root(fixture).querySelectorAll(".ui-rcp__card")).toHaveLength(4);
    expect(root(fixture).querySelector(".ui-rcp__lane[data-kind='needs']")).not.toBeNull();
    expect(root(fixture).querySelector(".ui-rcp__lane[data-kind='failed']")).not.toBeNull();
    expect(root(fixture).querySelector(".ui-rcp__lane[data-kind='done']")).not.toBeNull();

    const summary = root(fixture).querySelector("ul[aria-label='Summary']")!;
    expect(summary.textContent).toContain("4");
    expect(summary.textContent).toContain("done");
    expect(summary.textContent).toContain("need you");
    expect(summary.textContent).toContain("failed");
  });

  it("marks revealed dots and seen cards once the replay has run", () => {
    const fixture = mount();

    expect(root(fixture).querySelectorAll(".ui-rcp__dot")).toHaveLength(6);
    expect(root(fixture).querySelectorAll(".ui-rcp__dot[data-on='true']")).toHaveLength(6);
    expect(root(fixture).querySelectorAll(".ui-rcp__card[data-seen='true']")).toHaveLength(5);
    expect(root(fixture).querySelector(".ui-rcp__line")).not.toBeNull();
    expect(root(fixture).querySelector(".ui-rcp__area")).not.toBeNull();
  });

  it("moves through Review and the main action with the keyboard, then focuses Undo", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn(() => Promise.resolve());
    const fixture = mount({ onAction, onUndo: vi.fn() });
    const review = button(fixture, "Review: Approve the pricing migration");
    const main = button(fixture, "Approve: Approve the pricing migration");

    review.focus();
    await user.tab();
    expect(document.activeElement).toBe(main);

    await user.keyboard("{Enter}");
    await Promise.resolve();
    fixture.detectChanges();
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: "e1" }), "primary");
    const undo = root(fixture).querySelector<HTMLElement>("[data-focus='undo']");
    expect(undo).not.toBeNull();
    expect(document.activeElement).toBe(undo);
    expect(root(fixture).textContent).toContain("Approved: Approve the pricing migration");
    expect(card(fixture, "e1")).toHaveAttribute("data-state", "resolved");
  });

  it("runs the main action with Space as well", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const fixture = mount({ onAction });

    button(fixture, "Retry: Crawl the docs site").focus();
    await user.keyboard(" ");

    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: "e2" }), "primary");
  });

  it("puts a rejected action back with the original buttons", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn(() => Promise.reject(new Error("nope")));
    const fixture = mount({ onAction });

    await user.click(button(fixture, "Retry: Crawl the docs site"));
    await Promise.resolve();
    fixture.detectChanges();

    expect(root(fixture).textContent).toContain("Crawl the docs site did not go through.");
    expect(button(fixture, "Retry: Crawl the docs site")).not.toBeDisabled();
    expect(card(fixture, "e2")).toHaveAttribute("data-state", "open");
  });

  it("offers Review as a second action for needs-you cards", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const fixture = mount({ onAction });

    await user.click(button(fixture, "Review: Approve the pricing migration"));
    fixture.detectChanges();

    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: "e1" }), "review");
    expect(card(fixture, "e1")).toHaveAttribute("data-state", "resolved");
  });

  it("undoes and redoes through the supplied handlers", async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const fixture = mount({
      events: [{ id: "d1", at: AT(30), kind: "done", title: "Indexed the handbook" }],
      onUndo,
      onRedo,
    });

    expect(root(fixture).textContent).toContain("Nothing needs you.");
    expect(root(fixture).textContent).toContain("Nothing failed.");

    await user.click(button(fixture, "Undo: Indexed the handbook"));
    fixture.detectChanges();
    expect(onUndo).toHaveBeenCalledWith(expect.objectContaining({ id: "d1" }));
    expect(card(fixture, "d1")).toHaveAttribute("data-state", "undone");
    const redo = button(fixture, "Redo: Indexed the handbook");
    expect(document.activeElement).toBe(redo);

    await user.click(redo);
    fixture.detectChanges();
    expect(onRedo).toHaveBeenCalledWith(expect.objectContaining({ id: "d1" }));
    expect(card(fixture, "d1")).toHaveAttribute("data-state", "resolved");
    expect(button(fixture, "Undo: Indexed the handbook")).not.toBeNull();
  });

  it("shows the busy state until the action settles", async () => {
    const user = userEvent.setup();
    let settle: (() => void) | undefined;
    const onAction = vi.fn(() => {
      const gate = Promise.withResolvers<void>();
      settle = gate.resolve;
      return gate.promise;
    });
    const fixture = mount({ onAction, onUndo: vi.fn() });

    await user.click(button(fixture, "Approve: Approve the pricing migration"));
    fixture.detectChanges();
    const main = root(fixture).querySelector<HTMLElement>(
      "button[aria-label='Approve: Approve the pricing migration']",
    )!;
    expect(main).toBeDisabled();
    expect(main).toHaveAttribute("aria-busy", "true");
    expect(main.querySelector(".ui-rcp__spin")).not.toBeNull();

    settle?.();
    await Promise.resolve();
    fixture.detectChanges();
    expect(root(fixture).querySelector("[data-focus='undo']")).not.toBeNull();
  });

  it("lights a dot and shows its tip when a card is pointed at", () => {
    const fixture = mount();

    card(fixture, "e1").dispatchEvent(new Event("pointerenter"));
    fixture.detectChanges();

    expect(root(fixture).querySelectorAll(".ui-rcp__dot[data-hot='true']")).toHaveLength(1);
    expect(card(fixture, "e1")).toHaveAttribute("data-hot", "true");
  });

  it("renders a logo mark per event and a count tag only where one exists", () => {
    @Component({
      selector: "dz-recap-test",
      imports: [AgentRecap],
      template: `
        <dz-agent-recap [events]="events()" [since]="since" [until]="until" [replay]="0" />
        <ng-template #logo><svg data-testid="logo" /></ng-template>
      `,
      changeDetection: ChangeDetectionStrategy.OnPush,
    })
    class TestHost {
      readonly logo = viewChild.required<TemplateRef<unknown>>("logo");
      readonly since = SINCE;
      readonly until = AT(120);
      readonly events = computed<RecapEvent[]>(() =>
        EVENTS.map((event, index) =>
          index === 2 ? { ...event, logo: this.logo(), count: 38 } : event,
        ),
      );
    }

    TestBed.resetTestingModule();
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelectorAll("[data-testid='logo']")).toHaveLength(1);
    expect(host.querySelector("[data-card-id='e3'] .ui-rcp__tag")!.textContent).toContain("38");
    expect(host.querySelector("[data-card-id='e1'] .ui-rcp__tag")).toBeNull();
  });
});
