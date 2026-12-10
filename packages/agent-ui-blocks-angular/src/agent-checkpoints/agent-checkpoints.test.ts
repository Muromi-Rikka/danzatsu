import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgentCheckpoints, lanesOf, pathTo, type Checkpoint } from "./agent-checkpoints";

const checkpoints: Checkpoint[] = [
  { id: "c1", title: "Read the brief", at: 9_000 },
  { id: "c2", parent: "c1", title: "Built the pricing table", files: 3, at: 64_000 },
  { id: "c3", parent: "c2", title: "Tests failing – 4 of 12", status: "failed", at: 131_000 },
  { id: "c4", parent: "c2", title: "Switched to Stripe Elements", status: "running", at: 169_000 },
];

function mount(
  overrides: Record<string, unknown> = {},
  rewind?: (checkpoint: Checkpoint) => void,
): ComponentFixture<AgentCheckpoints> {
  const fixture = TestBed.createComponent(AgentCheckpoints);
  fixture.componentRef.setInput("checkpoints", checkpoints);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  if (rewind) fixture.componentInstance.onRewind.subscribe(rewind);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentCheckpoints>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function rows(fixture: ComponentFixture<AgentCheckpoints>): HTMLElement[] {
  return [...root(fixture).querySelectorAll<HTMLElement>(".ui-ackc__row")];
}

function row(fixture: ComponentFixture<AgentCheckpoints>, label: string): HTMLElement {
  const found = rows(fixture).find((item) => item.getAttribute("aria-label") === label);
  if (!found) throw new Error(`no row labelled ${label}`);
  return found;
}

function rowLike(fixture: ComponentFixture<AgentCheckpoints>, pattern: RegExp): HTMLElement {
  const found = rows(fixture).find((item) => pattern.test(item.getAttribute("aria-label") ?? ""));
  if (!found) throw new Error(`no row matching ${pattern}`);
  return found;
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("AgentCheckpoints", () => {
  it("lays the run out as lanes and marks the head", () => {
    const fixture = mount({ head: "c4", task: "Checkout rebuild" });

    const list = root(fixture).querySelector(".ui-ackc__list")!;
    const title = root(fixture).querySelector(".ui-ackc__title") as HTMLElement;
    expect(title).toHaveTextContent("Checkpoints");
    expect(list).toHaveAttribute("aria-labelledby", title.id);
    expect(
      row(fixture, "Switched to Stripe Elements, attempt 2, running, current"),
    ).toHaveAttribute("aria-current", "step");
    expect(row(fixture, "Built the pricing table")).toBeInTheDocument();
    expect(rowLike(fixture, /Tests failing – 4 of 12, failed, left behind/)).toBeInTheDocument();
    expect(root(fixture).textContent).toContain("4 checkpoints · 2 attempts");
    expect(root(fixture).textContent).toContain("Attempt 2");
    expect(lanesOf(checkpoints).laneCount).toBe(2);
    expect(pathTo("c4", checkpoints)).toEqual(["c4", "c2", "c1"]);
  });

  it("gives the run one tab stop, on the head", () => {
    const fixture = mount({ head: "c4" });

    expect(rowLike(fixture, /Read the brief/)).toHaveAttribute("tabindex", "-1");
    expect(rowLike(fixture, /Switched to Stripe Elements/)).toHaveAttribute("tabindex", "0");
  });

  it("rewinds with Enter and with Space", async () => {
    const user = userEvent.setup();
    const onRewind = vi.fn();
    const fixture = mount({ head: "c4" }, onRewind);

    rowLike(fixture, /Built the pricing table/).focus();
    await user.keyboard("{Enter}");
    expect(onRewind).toHaveBeenCalledWith(expect.objectContaining({ id: "c2" }));

    rowLike(fixture, /Read the brief/).focus();
    await user.keyboard(" ");
    expect(onRewind).toHaveBeenLastCalledWith(expect.objectContaining({ id: "c1" }));
  });

  it("does not rewind from the current checkpoint", async () => {
    const user = userEvent.setup();
    const onRewind = vi.fn();
    const fixture = mount({ head: "c4" }, onRewind);

    const current = rowLike(fixture, /Switched to Stripe Elements/);
    expect(current.textContent).not.toContain("Rewind");
    current.focus();
    await user.keyboard("{Enter}");
    expect(onRewind).not.toHaveBeenCalled();
  });

  it("rewinds from the pointer shortcut", async () => {
    const user = userEvent.setup();
    const onRewind = vi.fn();
    const fixture = mount({ head: "c4" }, onRewind);

    const target = rowLike(fixture, /Read the brief/);
    const shortcut = target.querySelector<HTMLElement>(".ui-ackc__rewind");
    if (!shortcut) throw new Error("no rewind shortcut");
    await user.click(shortcut);
    expect(onRewind).toHaveBeenCalledWith(expect.objectContaining({ id: "c1" }));
  });

  it("moves between checkpoints with the arrow keys and Home/End", async () => {
    const user = userEvent.setup();
    const fixture = mount({ head: "c4" });

    rowLike(fixture, /Read the brief/).focus();
    await user.keyboard("{End}");
    const last = rowLike(fixture, /Switched to Stripe Elements/);
    fixture.detectChanges();
    expect(last).toHaveFocus();
    expect(last).toHaveAttribute("tabindex", "0");
    await user.keyboard("{Home}");
    fixture.detectChanges();
    expect(rowLike(fixture, /Read the brief/)).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    fixture.detectChanges();
    expect(rowLike(fixture, /Built the pricing table/)).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    fixture.detectChanges();
    expect(rowLike(fixture, /Read the brief/)).toHaveFocus();
  });

  it("names the totals politely and formats cost", () => {
    const fixture = TestBed.createComponent(AgentCheckpoints);
    fixture.componentRef.setInput("checkpoints", [
      { id: "a", title: "Plan", cost: 0.12 },
      { id: "b", parent: "a", title: "Build", cost: 0.3, status: "stopped" },
    ]);
    fixture.componentRef.setInput("renderCost", (amount: number) => `${amount.toFixed(2)} USD`);
    fixture.detectChanges();

    expect(root(fixture).textContent).toContain("2 checkpoints · 0.42 USD");
    expect(row(fixture, "Build, stopped, current")).toBeInTheDocument();
    expect(root(fixture).textContent).toContain("Stopped");
  });

  it("badges a failed checkpoint", () => {
    const fixture = mount({ head: "c2" });

    expect(root(fixture).querySelector(".ui-ackc__badge")).toHaveTextContent("Failed");
  });

  it("scrolls at fourteen checkpoints and keeps the head in view", () => {
    const many: Checkpoint[] = Array.from({ length: 16 }, (_, index) => ({
      id: `c${index + 1}`,
      parent: index === 0 ? undefined : `c${index}`,
      title: `Step ${index + 1}`,
    }));
    const fixture = TestBed.createComponent(AgentCheckpoints);
    fixture.componentRef.setInput("checkpoints", many.slice(0, 13));
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-ackc__list")).not.toHaveAttribute("data-scrolls");

    fixture.componentRef.setInput("checkpoints", many);
    fixture.componentRef.setInput("head", "c16");
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-ackc__list")).toHaveAttribute("data-scrolls");
    expect(rowLike(fixture, /Step 16/)).toHaveAttribute("aria-current", "step");
  });

  it("says so when there is nothing to rewind to", () => {
    const fixture = TestBed.createComponent(AgentCheckpoints);
    fixture.detectChanges();

    expect(root(fixture).querySelector(".ui-ackc__empty")).toHaveTextContent("No checkpoints yet");
    expect(root(fixture).querySelector(".ui-ackc__list")).toBeNull();
  });
});
