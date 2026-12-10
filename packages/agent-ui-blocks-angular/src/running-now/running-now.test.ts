import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RunningNow, type RunningTask } from "./running-now";

const tasks: RunningTask[] = [
  {
    id: "a",
    title: "Refactor auth",
    step: "Rewriting middleware",
    done: 3,
    total: 8,
    state: "running",
  },
  {
    id: "b",
    title: "Migrate schema",
    step: "Waiting on review",
    done: 4,
    total: 4,
    state: "needs-you",
  },
  { id: "c", title: "Update docs", step: "Paused", done: 1, total: 3, state: "paused" },
];

function create(overrides: Record<string, unknown> = {}): ComponentFixture<RunningNow> {
  const fixture = TestBed.createComponent(RunningNow);
  fixture.componentRef.setInput("tasks", tasks);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<RunningNow>): HTMLElement {
  return (fixture.nativeElement as HTMLElement).querySelector(".ui-rnc") as HTMLElement;
}

function trigger(fixture: ComponentFixture<RunningNow>): HTMLButtonElement {
  return root(fixture).querySelector(".ui-rnc__trigger") as HTMLButtonElement;
}

function row(fixture: ComponentFixture<RunningNow>, name: string): HTMLButtonElement {
  return root(fixture).querySelector(`button[aria-label^="${name} – "]`) as HTMLButtonElement;
}

function panel(fixture: ComponentFixture<RunningNow>): HTMLElement | null {
  return root(fixture).querySelector(".ui-rnc__panel");
}

async function opened(
  fixture: ComponentFixture<RunningNow>,
  act: () => Promise<unknown>,
): Promise<void> {
  trigger(fixture).focus();
  await act();
  await vi.waitFor(
    () => {
      fixture.detectChanges();
      expect(panel(fixture)).not.toBeNull();
      expect(panel(fixture)?.hasAttribute("hidden")).toBe(false);
    },
    { interval: 5 },
  );
  // The open path focuses through a rAF; let it settle before the test drives the keyboard.
  await new Promise((resolve) => setTimeout(resolve, 40));
  fixture.detectChanges();
}

describe("RunningNow", () => {
  it("summarises counts on the trigger and lists tasks when opened", async () => {
    const user = userEvent.setup();
    const fixture = create();
    expect(trigger(fixture).getAttribute("aria-expanded")).toBe("false");
    expect(trigger(fixture).getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger(fixture).getAttribute("aria-label")).toContain("1 running");
    expect(trigger(fixture).getAttribute("aria-label")).toContain("needs you");
    expect(trigger(fixture).getAttribute("aria-label")).toContain("1 paused");

    await opened(fixture, () => user.click(trigger(fixture)));
    expect(trigger(fixture).getAttribute("aria-expanded")).toBe("true");
    expect(trigger(fixture).getAttribute("aria-controls")).toBe(panel(fixture)?.id);
    expect(panel(fixture)?.getAttribute("aria-label")).toBe("Background tasks");
    expect(root(fixture).querySelectorAll("li.ui-rnc__row")).toHaveLength(3);
    expect(row(fixture, "Refactor auth").getAttribute("aria-label")).toContain("3 of 8 steps");
    expect(row(fixture, "Migrate schema").getAttribute("aria-label")).toContain("Needs you");
  });

  it("opens from the trigger with Enter and lands on the first task", async () => {
    const user = userEvent.setup();
    const fixture = create();
    trigger(fixture).focus();
    await user.keyboard("{Enter}");
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root(fixture).querySelector("[role='dialog']")).not.toBeNull();
    });
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(document.activeElement).toBe(row(fixture, "Refactor auth"));
      },
      { interval: 10, timeout: 10_000 },
    );
  });

  it("opens with ArrowDown on the first task and ArrowUp on the last", async () => {
    const user = userEvent.setup();
    const fixture = create();
    await opened(fixture, () => user.keyboard("{ArrowDown}"));
    await vi.waitFor(() => expect(document.activeElement).toBe(row(fixture, "Refactor auth")));

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(panel(fixture)?.hasAttribute("hidden")).toBe(true);
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger(fixture)));

    await user.keyboard("{ArrowUp}");
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(document.activeElement).toBe(row(fixture, "Update docs"));
      },
      { interval: 10, timeout: 10_000 },
    );
  });

  it("moves between tasks with the arrow keys, Home and End", async () => {
    const user = userEvent.setup();
    const fixture = create();
    await opened(fixture, () => user.keyboard("{ArrowDown}"));
    await vi.waitFor(() => expect(document.activeElement).toBe(row(fixture, "Refactor auth")));

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(row(fixture, "Migrate schema"));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(row(fixture, "Update docs"));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(row(fixture, "Refactor auth"));
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(row(fixture, "Update docs"));
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(row(fixture, "Refactor auth"));
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(row(fixture, "Update docs"));
  });

  it("tabs from a task to its own action and on to the next task", async () => {
    const user = userEvent.setup();
    const fixture = create();
    await opened(fixture, () => user.keyboard("{ArrowDown}"));
    await vi.waitFor(() => expect(document.activeElement).toBe(row(fixture, "Refactor auth")));

    await user.tab();
    expect(document.activeElement).toBe(
      root(fixture).querySelector('button[aria-label="Pause Refactor auth"]'),
    );
    await user.tab();
    expect(document.activeElement).toBe(row(fixture, "Migrate schema"));
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    const fixture = create();
    await opened(fixture, () => user.keyboard("{ArrowDown}"));

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(panel(fixture)?.hasAttribute("hidden")).toBe(true);
    expect(trigger(fixture).getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger(fixture));
  });

  it("closes when the pointer goes down outside", async () => {
    const user = userEvent.setup();
    const fixture = create();
    await opened(fixture, () => user.click(trigger(fixture)));

    await user.click(document.body);
    fixture.detectChanges();
    expect(panel(fixture)?.hasAttribute("hidden")).toBe(true);
  });

  it("targets tasks from the row controls and keeps focus on them", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const onPause = vi.fn();
    const onResume = vi.fn();
    const onOpen = vi.fn();
    fixture.componentInstance.onPause.subscribe(onPause);
    fixture.componentInstance.onResume.subscribe(onResume);
    fixture.componentInstance.onOpen.subscribe(onOpen);

    await opened(fixture, () => user.click(trigger(fixture)));
    const pause = root(fixture).querySelector<HTMLButtonElement>(
      'button[aria-label="Pause Refactor auth"]',
    )!;
    await user.click(pause);
    expect(onPause).toHaveBeenCalledWith("a");
    expect(document.activeElement).toBe(pause);

    const resume = root(fixture).querySelector<HTMLButtonElement>(
      'button[aria-label="Resume Update docs"]',
    )!;
    await user.click(resume);
    expect(onResume).toHaveBeenCalledWith("c");
    expect(document.activeElement).toBe(resume);

    await user.click(
      root(fixture).querySelector<HTMLButtonElement>('button[aria-label^="Open Migrate schema"]')!,
    );
    expect(onOpen).toHaveBeenCalledWith("b");

    await user.click(row(fixture, "Refactor auth"));
    expect(onOpen).toHaveBeenLastCalledWith("a");
  });

  it("opens every task from the footer", async () => {
    const user = userEvent.setup();
    const onOpenAll = vi.fn();
    const fixture = create({ onOpenAll });
    await opened(fixture, () => user.click(trigger(fixture)));

    await user.click(root(fixture).querySelector<HTMLButtonElement>("button.ui-rnc__all")!);

    expect(onOpenAll).toHaveBeenCalledTimes(1);
  });

  it("renders the empty message and the idle summary when nothing is running", async () => {
    const user = userEvent.setup();
    const fixture = create({ tasks: [] });

    expect(trigger(fixture).getAttribute("aria-label")).toContain("No tasks running");
    await opened(fixture, () => user.click(trigger(fixture)));
    expect(root(fixture).querySelector(".ui-rnc__empty")?.textContent).toBe("No background tasks");
    expect(root(fixture).querySelector(".ui-rnc__list")).toBeNull();
  });

  it("marks a paused-only trigger and the data variants", () => {
    const fixture = create({
      tasks: [{ id: "p", title: "Docs", step: "Paused", done: 1, total: 3, state: "paused" }],
    });

    expect(trigger(fixture).getAttribute("aria-label")).toContain("1 paused");
    expect(root(fixture).hasAttribute("data-both")).toBe(false);

    fixture.componentRef.setInput("tasks", tasks);
    fixture.componentRef.setInput("align", "start");
    fixture.detectChanges();
    expect(root(fixture).hasAttribute("data-both")).toBe(true);
    expect(root(fixture).getAttribute("data-align")).toBe("start");

    fixture.componentRef.setInput("tasks", [
      { id: "big", title: "Crawl", step: "Crawling", done: 1200, total: 2000, state: "running" },
    ]);
    fixture.detectChanges();
    expect(root(fixture).hasAttribute("data-long")).toBe(true);
  });

  it("draws a finished task as a full blue ring without an action button", async () => {
    const user = userEvent.setup();
    const fixture = create({
      tasks: [{ id: "d", title: "Indexed", step: "Done", done: 4, total: 4, state: "done" }],
    });

    const rowEl = root(fixture).querySelector(".ui-rnc__row")!;
    expect(rowEl.querySelector(".ui-rnc__pie")?.getAttribute("style")).toContain(
      "stroke-dasharray: 12.56637, 12.56637;",
    );
    expect(rowEl.querySelector(".ui-rnc__mark")?.getAttribute("style")).toContain(
      "color: var(--ui-rnc-blue)",
    );
    expect(rowEl.querySelectorAll("button")).toHaveLength(1);

    await opened(fixture, () => user.click(trigger(fixture)));
    expect(
      root(fixture).querySelector('button[aria-label^="Pause"], button[aria-label^="Resume"]'),
    ).toBeNull();
  });

  it("announces a task that starts needing you or finishes", async () => {
    const fixture = create();
    const live = root(fixture).querySelector(".ui-rnc__sr") as HTMLElement;

    fixture.componentRef.setInput("tasks", [tasks[0]!, { ...tasks[2]!, state: "done" }, tasks[1]!]);
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(live.textContent).toContain("Update docs done");
      },
      { interval: 10, timeout: 10_000 },
    );
  });

  it("drops the ui classes when unstyled", () => {
    const fixture = create({ unstyled: true, className: "mine" });
    const el = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(".mine")!;
    expect(el.className).toBe("mine");
    expect(el.getAttribute("data-open")).toBeNull();
  });
});
