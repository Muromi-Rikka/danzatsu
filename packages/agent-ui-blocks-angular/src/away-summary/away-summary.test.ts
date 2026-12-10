import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AwaySummary, type AwayItem } from "./away-summary";

const NOW = 1_700_000_000_000;

const items: [AwayItem, AwayItem, AwayItem] = [
  { id: "1", title: "Approve the migration", kind: "needs-you", detail: "blocked 12m" },
  { id: "2", title: "Lint pass", kind: "failed", detail: "2 errors" },
  { id: "3", title: "Docs sweep", kind: "done" },
];

const live: ComponentFixture<AwaySummary>[] = [];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<AwaySummary> {
  const fixture = TestBed.createComponent(AwaySummary);
  fixture.componentRef.setInput("since", NOW - 134 * 60_000);
  fixture.componentRef.setInput("now", NOW);
  fixture.componentRef.setInput("items", items);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  live.push(fixture);
  return fixture;
}

function host(fixture: ComponentFixture<AwaySummary>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function button(fixture: ComponentFixture<AwaySummary>, label: string | RegExp): HTMLButtonElement {
  const found = Array.from(host(fixture).querySelectorAll<HTMLButtonElement>("button")).find(
    (entry) => {
      const name = (entry.getAttribute("aria-label") ?? entry.textContent ?? "").trim();
      return label instanceof RegExp ? label.test(name) : name === label;
    },
  );
  if (!found) throw new Error(`button ${String(label)} is missing`);
  return found;
}

function folds(fixture: ComponentFixture<AwaySummary>): NodeListOf<HTMLElement> {
  return host(fixture).querySelectorAll<HTMLElement>(".ui-awc__fold");
}

function state(fixture: ComponentFixture<AwaySummary>): void {
  fixture.detectChanges();
  fixture.detectChanges();
}

afterEach(() => {
  while (live.length) {
    const fixture = live.pop();
    fixture?.destroy();
  }
  document.body.replaceChildren();
});

describe("AwaySummary", () => {
  it("names the region and counts items by kind", () => {
    const fixture = mount();

    expect(host(fixture).querySelector("section[aria-label='While you were away']")).not.toBeNull();
    expect(
      host(fixture).querySelector("[aria-label='1 needs you, 1 failed, 1 done']"),
    ).not.toBeNull();
    expect(host(fixture).textContent).toContain("2h 14m");
  });

  it("orders what needs you first, then failed, then done", () => {
    const fixture = mount({ items: [items[2], items[1], items[0]] });

    const rows = host(fixture).querySelectorAll<HTMLElement>(".ui-awc__rows .ui-awc__row");
    expect(rows[0]?.dataset.kind).toBe("needs-you");
    expect(rows[1]?.dataset.kind).toBe("failed");
    expect(rows[2]?.dataset.kind).toBe("done");
  });

  it("pages through the rows and moves focus to the first revealed action", async () => {
    const user = userEvent.setup();
    const fixture = mount({ limit: 2 });

    const extra = host(fixture).querySelector<HTMLElement>(".ui-awc__extra");
    expect(extra?.hasAttribute("data-open")).toBe(false);
    expect(host(fixture).querySelector(".ui-awc__extra-in")?.hasAttribute("inert")).toBe(true);

    await user.click(button(fixture, "Show 1 more"));
    state(fixture);

    expect(extra?.hasAttribute("data-open")).toBe(true);
    expect(host(fixture).querySelector(".ui-awc__extra-in")?.hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(button(fixture, "Open: Docs sweep"));
    expect(button(fixture, "Show less").getAttribute("aria-expanded")).toBe("true");
  });

  it("dispatches the item action and reports it working until it settles", async () => {
    const user = userEvent.setup();
    const gate = Promise.withResolvers<void>();
    const onAction = vi.fn(() => gate.promise);
    const fixture = mount({ onAction });

    const decide = button(fixture, "Decide: Approve the migration");
    await user.click(decide);
    state(fixture);

    expect(onAction).toHaveBeenCalledWith("1", items[0]);
    expect(decide.getAttribute("aria-busy")).toBe("true");
    expect(decide.getAttribute("aria-disabled")).toBe("true");
    expect(decide.querySelector(".ui-awc__spin")).not.toBeNull();

    gate.resolve();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(decide.hasAttribute("aria-busy")).toBe(false);
    });
  });

  it("leaves a row without a button when its action is false", () => {
    const fixture = mount({
      items: [{ id: "x", title: "Quiet row", kind: "done", action: false }],
    });

    expect(host(fixture).textContent).toContain("Quiet row");
    expect(
      Array.from(host(fixture).querySelectorAll("button")).some((entry) =>
        (entry.getAttribute("aria-label") ?? "").includes("Quiet row"),
      ),
    ).toBe(false);
  });

  it("folds to the divider on Got it and opens from the divider", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onDismiss.subscribe(onDismiss);

    await user.click(button(fixture, "Got it"));
    state(fixture);
    expect(onDismiss).toHaveBeenCalledTimes(1);

    const [dividerFold, cardFold] = Array.from(folds(fixture));
    expect(dividerFold?.hasAttribute("data-open")).toBe(true);
    expect(cardFold?.hasAttribute("data-open")).toBe(false);
    expect(dividerFold?.querySelector(".ui-awc__fold-in")?.hasAttribute("inert")).toBe(false);
    expect(cardFold?.querySelector(".ui-awc__fold-in")?.hasAttribute("inert")).toBe(true);
    expect(button(fixture, /You were away 2h 14m · 3 updates/)).toHaveFocus();

    await user.click(button(fixture, /You were away/));
    state(fixture);
    expect(cardFold?.hasAttribute("data-open")).toBe(true);
    expect(button(fixture, "Decide: Approve the migration")).toHaveFocus();
  });

  it("folds on Escape and returns focus to the action it came from", async () => {
    const user = userEvent.setup();
    const fixture = mount();

    const decide = button(fixture, "Decide: Approve the migration");
    decide.focus();
    await user.keyboard("{Escape}");
    state(fixture);

    expect(folds(fixture)[1]?.hasAttribute("data-open")).toBe(false);
    expect(button(fixture, /You were away/)).toHaveFocus();

    await user.keyboard("{Enter}");
    state(fixture);
    expect(decide).toHaveFocus();
  });

  it("folds from outside and takes focus off the card", () => {
    const fixture = mount();
    const decide = button(fixture, "Decide: Approve the migration");
    decide.focus();

    fixture.componentRef.setInput("collapsed", true);
    state(fixture);

    expect(folds(fixture)[1]?.hasAttribute("data-open")).toBe(false);
    expect(button(fixture, /You were away/)).toHaveFocus();
  });

  it("opens from a default folded state", () => {
    const fixture = mount({ defaultCollapsed: true });

    expect(folds(fixture)[0]?.hasAttribute("data-open")).toBe(true);
    expect(folds(fixture)[1]?.hasAttribute("data-open")).toBe(false);
  });

  it("says nothing happened when there are no items", () => {
    const fixture = mount({ items: [] });

    expect(host(fixture).querySelector(".ui-awc__empty")).not.toBeNull();
  });

  it("announces a changed item in the live region", () => {
    const fixture = mount();

    fixture.componentRef.setInput("items", [
      { ...items[0], kind: "done", detail: "Answered: Kafka" },
      items[1],
      items[2],
    ]);
    state(fixture);

    expect(host(fixture).querySelector("[role='status']")?.textContent).toContain(
      "Approve the migration: done. Nothing needs you",
    );
  });

  it("announces a newly added item alongside its kind", () => {
    const fixture = mount();

    fixture.componentRef.setInput("items", [
      ...items,
      { id: "4", title: "Nightly build", kind: "failed" },
    ]);
    state(fixture);

    expect(host(fixture).querySelector("[role='status']")?.textContent).toContain(
      "Nightly build: failed. 1 needs you",
    );
  });

  it("does not mark a synchronous action as working", async () => {
    const user = userEvent.setup();
    const fixture = mount({ onAction: () => {} });

    const retry = button(fixture, "Retry: Lint pass");
    await user.click(retry);
    state(fixture);

    expect(retry.hasAttribute("aria-busy")).toBe(false);
  });

  it("uses the clock style and the custom action labels it is given", () => {
    const fixture = mount({
      timeStyle: "clock",
      locale: "en-US",
      now: new Date(NOW),
      labels: { action: { "needs-you": "Answer" } },
    });

    const clock = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(
      NOW - 134 * 60_000,
    );
    expect(host(fixture).querySelector(".ui-awc__when")?.textContent).toContain(`since ${clock}`);
    expect(button(fixture, "Answer: Approve the migration")).toBeDefined();
  });
});
