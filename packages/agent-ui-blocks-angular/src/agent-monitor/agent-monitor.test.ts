import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  AgentMonitor,
  type AgentRunStep,
  type AgentRunState,
  type AgentMonitorProps,
} from "./agent-monitor";

const steps: AgentRunStep[] = [
  { id: "a", label: "Collected 14 issues", state: "done", took: 1700 },
  { id: "b", label: "Drafting the release notes", state: "running", since: 1000 },
  { id: "c", label: "Build the preview", state: "queued" },
];

function mount(
  inputs: Partial<AgentMonitorProps> = {},
  wire: (component: AgentMonitor) => void = () => {},
): ComponentFixture<AgentMonitor> {
  const fixture = TestBed.createComponent(AgentMonitor);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  wire(fixture.componentInstance);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentMonitor>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function textOf(element: Element | null): string {
  return element?.textContent?.replace(/\s+/g, " ").trim() ?? "";
}

function hasText(element: HTMLElement, text: string): boolean {
  return [...element.querySelectorAll("*")].some((node) => textOf(node) === text);
}

function click(element: Element | null): void {
  if (!element) throw new Error("element not found");
  element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

describe("AgentMonitor", () => {
  it("renders the card with the agent, its step, the bill and the position", () => {
    const fixture = mount({
      state: "running",
      agent: { name: "Claude Opus 5.5", role: "Release agent" },
      since: 0,
      until: 19_000,
      cost: 0.42,
      steps,
    });
    const element = root(fixture);
    expect(element.querySelector(".ui-agmc__card")).not.toBeNull();
    expect(hasText(element, "Claude Opus 5.5")).toBe(true);
    expect(
      [...element.querySelectorAll("*")].filter(
        (node) => textOf(node) === "Drafting the release notes",
      ).length,
    ).toBeGreaterThan(0);
    expect(hasText(element, "$0.420")).toBe(true);
    expect(hasText(element, "2/3")).toBe(true);
    expect(element.querySelector("[role='img']")?.getAttribute("aria-label")).toBe(
      "Collected 14 issues, 1.7s; Drafting the release notes, 18s",
    );
  });

  it("opens a finished step's info card and returns focus to the row on Escape", async () => {
    const user = userEvent.setup();
    const fixture = mount({
      steps: [
        { id: "a", label: "Collected 14 issues", state: "done", took: 1700, detail: "Via Linear" },
      ],
    });
    const column = root(fixture);
    const row = column.querySelector<HTMLButtonElement>(".ui-agmc__step-hit");
    if (!row) throw new Error("row not found");
    await user.click(row);
    fixture.detectChanges();
    expect(row.getAttribute("aria-expanded")).toBe("true");
    expect(column.querySelector("[role='dialog']")?.getAttribute("aria-label")).toBe(
      "Collected 14 issues",
    );
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(row.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(row);
  });

  it("shows when a step started, how long it took, its share of the run and its state", async () => {
    const user = userEvent.setup();
    const fixture = mount({
      since: 0,
      until: 10_000,
      steps: [
        { id: "a", label: "Collect", state: "done", since: 0, took: 3000 },
        { id: "b", label: "Draft", state: "done", since: 3000, took: 2000 },
      ],
    });
    const actions = [...root(fixture).querySelectorAll<HTMLButtonElement>(".ui-agmc__step-hit")];
    const draft = actions.find((action) => action.getAttribute("aria-label")?.includes("Draft"));
    if (!draft) throw new Error("draft row not found");
    await user.click(draft);
    fixture.detectChanges();
    const facts = root(fixture).querySelector("[role='dialog'] .ui-agmc__info-facts")?.textContent;
    expect(facts?.replace(/\s+/g, "")).toBe("Started+0:03Took2.0sShare40%StateDone");
  });

  it("closes the info card from its own close button", async () => {
    const user = userEvent.setup();
    const fixture = mount({ steps: [{ id: "a", label: "Tests", state: "done", took: 900 }] });
    const column = root(fixture);
    await user.click(column.querySelector(".ui-agmc__step-hit")!);
    fixture.detectChanges();
    await user.click(column.querySelector(".ui-agmc__info-close")!);
    fixture.detectChanges();
    expect(column.querySelector("[role='dialog']")).toBeNull();
  });

  it("allows with Enter and declines with Escape while waiting", async () => {
    const onAllow = vi.fn();
    const onDecline = vi.fn();
    const user = userEvent.setup();
    const fixture = mount(
      {
        state: "waiting",
        ask: { title: "Ready to ship", command: "gh release create v3.2.0" },
      },
      (component) => {
        component.onAllow.subscribe(onAllow);
        component.onDecline.subscribe(onDecline);
      },
    );
    const column = root(fixture);
    const card = column.querySelector<HTMLElement>(".ui-agmc__card");
    expect(card).not.toBeNull();
    expect(column.querySelector(".ui-agmc__code")?.textContent?.trim()).toBe(
      "gh release create v3.2.0",
    );
    card?.focus();
    await user.keyboard("{Enter}");
    expect(onAllow).toHaveBeenCalledOnce();
    await user.keyboard("{Escape}");
    expect(onDecline).toHaveBeenCalledOnce();
  });

  it("folds into a bar and moves focus to the fold control when reopened", async () => {
    const user = userEvent.setup();
    const fixture = mount({ agent: { name: "Sonnet" }, defaultFolded: true });
    const column = root(fixture);
    const folded = column.querySelector<HTMLButtonElement>(".ui-agmc__icon");
    expect(folded?.getAttribute("aria-label")).toBe("Sonnet: Idle – open");
    await user.click(folded!);
    fixture.detectChanges();
    const fold = column.querySelector<HTMLButtonElement>(".ui-agmc__fold");
    expect(fold?.getAttribute("aria-label")).toBe("Fold away");
    expect(document.activeElement).toBe(fold);
  });

  it("flags a failed run and offers a retry", async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    const fixture = mount({ state: "failed", error: "Deploy refused" }, (component) =>
      component.onRetry.subscribe(onRetry),
    );
    const column = root(fixture);
    expect(column.querySelector(".ui-agmc__flag")).not.toBeNull();
    expect(hasText(column, "Deploy refused")).toBe(true);
    await user.click(column.querySelector(".ui-agmc__btn--go")!);
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("scrolls the step list with the arrow keys", () => {
    const many: AgentRunStep[] = Array.from({ length: 5 }, (_, index) => ({
      id: `s${index}`,
      label: `Step ${index}`,
      state: "done",
      took: 400,
    }));
    const fixture = mount({ steps: many });
    const list = root(fixture).querySelector<HTMLElement>(".ui-agmc__steps");
    expect(list?.getAttribute("tabindex")).toBe("0");
    const scrollBy = vi.fn();
    if (list) list.scrollBy = scrollBy;
    if (!list) throw new Error("list not found");
    list.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    list.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    expect(scrollBy.mock.calls.map((call) => call[0].top)).toEqual([26, -26]);
  });

  it("points at the segment under the pointer", () => {
    const fixture = mount({
      steps: [{ id: "a", label: "First pass", state: "done", took: 1200 }],
    });
    const column = root(fixture);
    const seg = column.querySelector<HTMLElement>(".ui-agmc__seg");
    if (!seg) throw new Error("segment not found");
    seg.dispatchEvent(new MouseEvent("mouseenter", { bubbles: false }));
    fixture.detectChanges();
    expect(column.querySelector(".ui-agmc")?.getAttribute("data-pointing")).toBe("");
    expect(seg.getAttribute("data-hot")).toBe("");
    seg.dispatchEvent(new MouseEvent("mouseleave", { bubbles: false }));
    fixture.detectChanges();
    expect(seg.getAttribute("data-hot")).toBeNull();
  });

  it("closes the info card before declining while waiting", async () => {
    const onDecline = vi.fn();
    const user = userEvent.setup();
    const fixture = mount(
      { state: "waiting", steps: [{ id: "a", label: "Tests", state: "done", took: 900 }] },
      (component) => component.onDecline.subscribe(onDecline),
    );
    const column = root(fixture);
    const row = column.querySelector<HTMLButtonElement>(".ui-agmc__step-hit");
    if (!row) throw new Error("row not found");
    await user.click(row);
    fixture.detectChanges();
    const card = column.querySelector<HTMLElement>(".ui-agmc__card");
    card?.focus();
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(column.querySelector("[role='dialog']")).toBeNull();
    expect(onDecline).not.toHaveBeenCalled();
  });

  it("falls back to No task yet when a running run has no step", () => {
    const fixture = mount({ state: "running" });
    expect(hasText(root(fixture), "No task yet")).toBe(true);
  });
});
