import { Component, TemplateRef, signal, viewChild } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { PlanVsActual, type PlanStep } from "./plan-vs-actual";

const seconds = (ms: number) => `${ms / 1000}s`;

const steps: PlanStep[] = [
  { id: "brief", title: "Read the brief", plan: 20000, start: 0, end: 16000 },
  { id: "layout", title: "Build the layout", plan: 60000, deps: ["brief"], start: 17000 },
  { id: "stripe", title: "Wire up Stripe", plan: 45000, deps: ["layout"] },
];

function mount(plan: PlanStep[], overrides: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(PlanVsActual);
  fixture.componentRef.setInput("steps", plan);
  fixture.componentRef.setInput("renderTime", seconds);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

const rowsOf = (fixture: { nativeElement: HTMLElement }) =>
  [...fixture.nativeElement.querySelectorAll("[role='listitem']")] as HTMLElement[];

const all = (fixture: { nativeElement: HTMLElement }, selector: string) =>
  [...fixture.nativeElement.querySelectorAll(selector)] as HTMLElement[];

const one = <T extends Element>(fixture: { nativeElement: HTMLElement }, selector: string) =>
  fixture.nativeElement.querySelector(selector) as T | null;

const textOf = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement.textContent ?? "";

let appended: HTMLElement | null = null;

@Component({
  selector: "dz-plan-icon-test",
  imports: [PlanVsActual],
  template: `
    <ng-template #icon><svg data-testid="icon"></svg></ng-template>
    <dz-plan-vs-actual [steps]="steps()" [now]="now()" />
  `,
})
class IconHost {
  readonly icon = viewChild<TemplateRef<unknown>>("icon");
  readonly steps = signal<PlanStep[]>([]);
  readonly now = signal(30000);
}

afterEach(() => {
  appended?.remove();
  appended = null;
});

describe("PlanVsActual", () => {
  it("puts every step on one axis against its planned ghost", () => {
    const fixture = mount(steps, { now: 85000, task: "Ship pricing" });
    const rows = rowsOf(fixture);
    expect(rows).toHaveLength(3);
    expect(textOf(fixture)).toContain("Plan 125s");
    expect(textOf(fixture)).toContain("ETA 130s");
    expect(textOf(fixture)).toContain("+5s behind");
    for (const row of rows) expect(row.querySelectorAll(".ui-pvac__ghost")).toHaveLength(1);
    expect(one<HTMLElement>(fixture, ".ui-pvac")?.getAttribute("style")).toContain(
      "--ui-pvac-rows: 3",
    );
  });

  it("reads how each step is doing against its plan", () => {
    const fixture = mount(steps, { now: 85000 });
    const [brief, layout, stripe] = rowsOf(fixture);
    if (!brief || !layout || !stripe) throw new Error("rows not found");
    expect(brief.getAttribute("aria-label")).toBe("Read the brief: took 16s, planned 20s");
    expect(layout.getAttribute("aria-label")).toBe(
      "Build the layout: running for 68s of 60s planned",
    );
    expect(stripe.getAttribute("aria-label")).toBe("Wire up Stripe: starts in about 0s");
  });

  it("draws a step's links while it is hovered", async () => {
    const user = userEvent.setup();
    const fixture = mount(steps, { now: 85000 });
    const rows = rowsOf(fixture);
    expect(all(fixture, ".ui-pvac__link")).toHaveLength(0);
    await user.hover(rows[1]!);
    fixture.detectChanges();
    expect(all(fixture, ".ui-pvac__link")).toHaveLength(2);
    expect(rows[1]!.getAttribute("data-focus")).toBe("");
    expect(rows[0]!.getAttribute("data-lit")).toBe("");
    expect(rows[2]!.getAttribute("data-lit")).toBe("");
    expect(one<HTMLElement>(fixture, ".ui-pvac__body")?.getAttribute("data-focus")).toBe("");
  });

  it("tabs through the steps and shows what each one waits for", async () => {
    const user = userEvent.setup();
    const fixture = mount(steps, { now: 85000 });
    const host = fixture.nativeElement as HTMLElement;
    appended = host;
    document.body.appendChild(host);
    const rows = rowsOf(fixture);
    await user.tab();
    fixture.detectChanges();
    expect(rows[0]!).toHaveFocus();
    expect(rows[0]!.getAttribute("data-focus")).toBe("");
    expect(all(fixture, ".ui-pvac__link")).toHaveLength(1);
    await user.tab();
    fixture.detectChanges();
    expect(rows[1]!).toHaveFocus();
    expect(rows[0]!.getAttribute("data-focus")).toBeNull();
    expect(all(fixture, ".ui-pvac__link")).toHaveLength(2);
  });

  it("says early in words too, and tints the gap to the planned finish", () => {
    const fixture = mount(
      [
        { id: "a", title: "Draft", plan: 30000, start: 0, end: 20000 },
        { id: "b", title: "Review", plan: 10000, deps: ["a"], start: 21000, end: 29000 },
      ],
      { now: 30000 },
    );
    expect(textOf(fixture)).toContain("11s early");
    expect(textOf(fixture)).toContain("Done 29s");
    const diff = one<HTMLElement>(fixture, ".ui-pvac__diff");
    expect(diff?.getAttribute("data-late")).toBeNull();
    expect(one<HTMLElement>(fixture, ".ui-pvac__gap")?.getAttribute("data-state")).toBe("early");
  });

  it("turns the growing part of an overrunning step amber", () => {
    const fixture = mount(
      [
        { id: "a", title: "Draft", plan: 20000, start: 0 },
        { id: "b", title: "Review", plan: 10000, deps: ["a"] },
      ],
      { now: 30000 },
    );
    const over = one<HTMLElement>(fixture, ".ui-pvac__bar[data-kind='over']");
    expect(over).not.toBeNull();
    expect(over?.getAttribute("data-status")).toBe("running");
    expect(
      one<HTMLElement>(fixture, ".ui-pvac__bar[data-kind='actual']")?.hasAttribute("data-over"),
    ).toBe(true);
    expect(textOf(fixture)).toContain("+10s behind");
  });

  it("shows a step's icon, and its spend once the row is focused", async () => {
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(IconHost);
    fixture.detectChanges();
    const icon = fixture.componentInstance.icon();
    fixture.componentInstance.steps.set([
      {
        id: "a",
        title: "Draft",
        plan: 20000,
        planCost: 1.03,
        start: 0,
        end: 26000,
        cost: 0.5,
        icon: icon ?? undefined,
      },
    ]);
    fixture.componentInstance.now.set(30000);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector("[data-testid='icon']")?.closest(".ui-pvac__icon")).not.toBeNull();
    expect(
      host.querySelector(".ui-pvac__stats .ui-pvac__stat:nth-of-type(2) .ui-pvac__live")
        ?.textContent,
    ).toBe("$0.50");
    expect(host.textContent).toContain("/ $1.03");
    expect(host.querySelector(".ui-pvac__diff")?.getAttribute("data-late")).toBe("");
    await user.hover(host.querySelector("[role='listitem']") as HTMLElement);
    fixture.detectChanges();
    expect(host.querySelector(".ui-pvac__cost")?.textContent).toBe("$0.50");
  });

  it("masks the expected finish line when the run is on plan", () => {
    const fixture = mount([{ id: "a", title: "Draft", plan: 20000, start: 0, end: 20000 }], {
      now: 20000,
    });
    const eta = one<HTMLElement>(fixture, ".ui-pvac__finish[data-kind='eta']");
    expect(eta?.hasAttribute("data-hidden")).toBe(true);
    expect(textOf(fixture)).toContain("On plan");
  });
});
