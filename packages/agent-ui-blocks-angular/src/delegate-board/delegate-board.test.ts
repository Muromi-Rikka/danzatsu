import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DelegateBoard, type DelegateAgent, type DelegateTask } from "./delegate-board";

const NOW = 1_700_000_000_000;

const AGENTS: DelegateAgent[] = [
  { id: "scout", name: "Scout", model: "Haiku", current: 6, rate: 0.02 },
  { id: "writer", name: "Writer", model: "Sonnet", current: 2, rate: 0.05 },
];

const TASKS: DelegateTask[] = [
  { id: "t1", title: "Write release notes", estimate: 12, tools: ["github"] },
  { id: "t2", title: "Audit dependencies", estimate: 20, agentId: "scout" },
  { id: "t3", title: "Draft the changelog", estimate: 8 },
];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<DelegateBoard> {
  const fixture = TestBed.createComponent(DelegateBoard);
  fixture.componentRef.setInput("agents", AGENTS);
  fixture.componentRef.setInput("tasks", TASKS);
  fixture.componentRef.setInput("now", NOW);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<DelegateBoard>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function queueOf(fixture: ComponentFixture<DelegateBoard>, agent: string): HTMLElement {
  return root(fixture).querySelector<HTMLElement>(`[data-agent="${agent}"] .ui-dbc__queue`)!;
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("DelegateBoard", () => {
  it("splits tasks into unassigned and per-agent queues", () => {
    const fixture = mount();

    expect(root(fixture).querySelector(".ui-dbc__pile")).toHaveAttribute(
      "aria-labelledby",
      root(fixture).querySelector(".ui-dbc__head")!.id,
    );
    expect(queueOf(fixture, "scout").textContent).toContain("Audit dependencies");
    expect(queueOf(fixture, "writer").querySelector("li")).toBeNull();
    expect(root(fixture).querySelector("[role='switch']")).toHaveAttribute("aria-checked", "false");
    expect(root(fixture).querySelector(".ui-dbc__count")!.textContent!.trim()).toBe("2");
  });

  it("hands a task to an agent with its number", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    (root(fixture).querySelector('[data-task-id="t1"]') as HTMLElement).focus();
    await user.keyboard("2");
    fixture.detectChanges();

    expect(queueOf(fixture, "writer").textContent).toContain("Write release notes");
  });

  it("reports hand-offs instead of owning them when onAssign is given", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const spy = vi.fn();
    fixture.componentInstance.onAssign.subscribe(spy);
    (root(fixture).querySelector('[data-task-id="t1"]') as HTMLElement).focus();
    await user.keyboard("2");
    fixture.detectChanges();

    expect(spy).toHaveBeenCalledWith({ taskId: "t1", agentId: "writer" });
    expect(queueOf(fixture, "writer").querySelector("li")).toBeNull();
  });

  it("picks a task up with Enter and places it with Enter after arrowing", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const spy = vi.fn();
    fixture.componentInstance.onAssign.subscribe(spy);
    const task = root(fixture).querySelector('[data-task-id="t3"]') as HTMLElement;
    task.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(task).toHaveAttribute("data-picked", "");

    await user.keyboard("{ArrowDown}");
    fixture.detectChanges();
    expect(task).toHaveAttribute("data-picked", "");

    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(spy).toHaveBeenCalledWith({ taskId: "t3", agentId: "writer" });
  });

  it("puts a picked-up task back with Escape", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const spy = vi.fn();
    fixture.componentInstance.onAssign.subscribe(spy);
    const task = root(fixture).querySelector('[data-task-id="t3"]') as HTMLElement;
    task.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(task).toHaveAttribute("data-picked", "");

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(task).not.toHaveAttribute("data-picked");
    expect(spy).not.toHaveBeenCalled();
  });

  it("auto hands unassigned tasks to the least busy agent", async () => {
    vi.useFakeTimers();
    try {
      const fixture = mount({ defaultMode: "auto" });
      const spy = vi.fn();
      fixture.componentInstance.onAssign.subscribe(spy);
      await vi.advanceTimersByTimeAsync(1100);
      fixture.detectChanges();
      expect(spy).toHaveBeenCalledWith({ taskId: "t1", agentId: "writer" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("previews the suggested hand-off on the agent", () => {
    const fixture = mount({ suggestion: { taskId: "t3", agentId: "scout" } });

    const tag = root(fixture).querySelector<HTMLElement>('.ui-dbc__tag[data-kind="preview"]')!;
    expect(tag.textContent!.trim()).toMatch(/^\+8m until/);
    expect(tag.closest("li")).toHaveAttribute("data-target", "");
    expect(root(fixture).querySelector(".ui-dbc__price")!.textContent).toContain("+$0.16");
  });

  it("folds queues past three into a tooltip chip", () => {
    const many: DelegateTask[] = [
      { id: "a", title: "One", estimate: 5, agentId: "scout" },
      { id: "b", title: "Two", estimate: 6, agentId: "scout" },
      { id: "c", title: "Three", estimate: 7, agentId: "scout" },
      { id: "d", title: "Four", estimate: 8, agentId: "scout" },
      { id: "e", title: "Five", estimate: 9, agentId: "scout" },
    ];
    const fixture = mount({ tasks: many });

    const queue = queueOf(fixture, "scout");
    const more = queue.querySelector<HTMLElement>(".ui-dbc__chip--more")!;
    expect(more.textContent!.trim()).toBe("+2");
    expect(queue.querySelector("[role='tooltip']")!.textContent).toContain("Four");
    expect(queue.querySelector("[role='tooltip']")!.textContent).toContain("Five");
    expect(queue.querySelectorAll("button")).toHaveLength(4);
  });

  it("shows the empty state when nothing waits", () => {
    const fixture = mount({ agents: [{ id: "scout", name: "Scout", rate: 0.02 }], tasks: [] });

    expect(root(fixture).textContent).toContain("Everything is handed out");
    expect(root(fixture).querySelector(".ui-dbc__tag")!.textContent!.trim()).toBe("Free");
  });

  it("marks a long pile so it scrolls", () => {
    const many: DelegateTask[] = Array.from({ length: 13 }, (_, index) => ({
      id: `long-${index}`,
      title: `Task ${index + 1}`,
      estimate: 5,
    }));
    const fixture = mount({ tasks: many });

    expect(root(fixture).querySelector(".ui-dbc__tasks")).toHaveAttribute("data-long", "");
  });

  it("lifts a ghost card while a task is dragged", () => {
    const fixture = mount();
    const task = root(fixture).querySelector('[data-task-id="t1"]') as HTMLElement;
    task.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        clientX: 10,
        clientY: 10,
        pointerId: 1,
      }),
    );
    window.dispatchEvent(
      new PointerEvent("pointermove", { bubbles: true, clientX: 60, clientY: 40, pointerId: 1 }),
    );
    fixture.detectChanges();

    const board = root(fixture).querySelector(".ui-dbc")!;
    expect(board).toHaveAttribute("data-dragging", "");
    const ghost = root(fixture).querySelector(".ui-dbc__ghost");
    expect(ghost).not.toBeNull();
    expect(ghost!.textContent).toContain("Write release notes");

    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 }));
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-dbc__ghost")).toBeNull();
    expect(board).not.toHaveAttribute("data-dragging");
  });

  it("shows a spend that rounds below a cent", () => {
    const cheap: DelegateAgent[] = [{ id: "scout", name: "Scout", rate: 0.001 }];
    const tasks: DelegateTask[] = [{ id: "tiny", title: "Tiny", estimate: 1, agentId: "scout" }];
    const fixture = mount({ agents: cheap, tasks });

    expect(root(fixture).querySelector(".ui-dbc__spend")).toHaveTextContent("$0.00 in queues");
  });
});
