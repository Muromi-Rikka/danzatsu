import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgentQueue, type QueueJob, type QueueWorker } from "./agent-queue";

const T0 = 1_700_000_000_000;

const WORKERS: QueueWorker[] = [
  { id: "w1", name: "Sonnet 5.5" },
  { id: "w2", name: "GPT-6 Sol" },
];

const JOBS: QueueJob[] = [
  {
    id: "j1",
    name: "Summarize ticket #4821",
    kind: "llm",
    status: "running",
    worker: "w1",
    enqueuedAt: T0,
    startedAt: T0 + 1200,
    progress: 0.4,
  },
  { id: "j2", name: "Embed 240 docs", kind: "tool", status: "queued", enqueuedAt: T0 + 800 },
  {
    id: "j3",
    name: "Draft reply – Acme",
    kind: "llm",
    status: "queued",
    priority: "high",
    enqueuedAt: T0 + 2100,
  },
  {
    id: "j4",
    name: "Sync the CRM",
    kind: "tool",
    status: "failed",
    enqueuedAt: T0 - 9000,
    endedAt: T0 - 8000,
    error: "Token expired",
  },
];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<AgentQueue> {
  const fixture = TestBed.createComponent(AgentQueue);
  fixture.componentRef.setInput("jobs", JOBS);
  fixture.componentRef.setInput("workers", WORKERS);
  fixture.componentRef.setInput("now", T0 + 5000);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentQueue>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function textOf(fixture: ComponentFixture<AgentQueue>, className: string): string {
  return root(fixture).querySelector(`.${className}`)?.textContent ?? "";
}

function jobNames(fixture: ComponentFixture<AgentQueue>): string[] {
  return [...root(fixture).querySelectorAll(".ui-agqc__job")].map(
    (node) => node.getAttribute("aria-label") ?? "",
  );
}

function job(fixture: ComponentFixture<AgentQueue>, name: string): HTMLElement {
  const node = [...root(fixture).querySelectorAll<HTMLElement>(".ui-agqc__job")].find((entry) =>
    entry.getAttribute("aria-label")?.startsWith(name),
  );
  if (!node) throw new Error(`no job ${name}`);
  return node;
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("AgentQueue", () => {
  it("orders the line by priority and labels each job with its place", () => {
    const fixture = mount();
    const names = jobNames(fixture);
    expect(names[0]).toBe("Summarize ticket #4821, LLM call, running 3.8s, 40%");
    expect(names[1]).toBe("Embed 240 docs, Tool call, waiting 4.2s, position 2 of 2");
    expect(names[2]).toBe(
      "Draft reply – Acme, LLM call, waiting 2.9s, position 1 of 2, high priority",
    );
    expect(names[3]).toBe("Sync the CRM, Tool call, failed, Token expired");
    expect(textOf(fixture, "ui-agqc__stats")).toContain("Waiting2");
    expect(textOf(fixture, "ui-agqc__stats")).toContain("Running1/2");
    expect(textOf(fixture, "ui-agqc__col-head")).toContain("Queue2");
  });

  it("pins a job with Enter and closes it with Escape, returning focus", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    fixture.componentInstance.onPromote.subscribe(() => undefined);
    const running = job(fixture, "Summarize ticket #4821");
    running.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();

    expect(root(fixture).querySelector("[role='dialog']")).not.toBeNull();
    expect(
      root(fixture).querySelector<HTMLElement>("button[aria-label='Close the job card']"),
    ).toBe(document.activeElement);

    await user.keyboard("{Escape}");
    await Promise.resolve();
    fixture.detectChanges();
    expect(root(fixture).querySelector("[role='dialog']")).toBeNull();
    expect(document.activeElement).toBe(job(fixture, "Summarize ticket #4821"));
  });

  it("walks the flow with the arrow keys", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const running = job(fixture, "Summarize ticket #4821");
    running.focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(document.activeElement).toBe(job(fixture, "Draft reply – Acme"));

    await user.keyboard("{End}");
    fixture.detectChanges();
    expect(document.activeElement).toBe(job(fixture, "Embed 240 docs"));

    await user.keyboard("{Home}");
    fixture.detectChanges();
    expect(document.activeElement).toBe(job(fixture, "Summarize ticket #4821"));
  });

  it("pauses the queue and clamps the worker stepper", async () => {
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(AgentQueue);
    const pauses = vi.fn();
    const counts = vi.fn();
    fixture.componentInstance.onPausedChange.subscribe(pauses);
    fixture.componentInstance.onConcurrencyChange.subscribe(counts);
    fixture.componentRef.setInput("jobs", JOBS);
    fixture.componentRef.setInput("workers", WORKERS);
    fixture.componentRef.setInput("now", T0 + 5000);
    fixture.componentRef.setInput("paused", true);
    fixture.componentRef.setInput("maxConcurrency", 2);
    fixture.detectChanges();

    const resume = root(fixture).querySelector<HTMLElement>(
      "button[aria-label='Resume the queue']",
    )!;
    expect(resume).toHaveAttribute("aria-pressed", "true");
    expect(textOf(fixture, "ui-agqc__pill")).toContain("Paused");
    expect(root(fixture).querySelector(".ui-agqc__job[data-status='running']")).toHaveAttribute(
      "data-halted",
      "",
    );

    await user.click(resume);
    expect(pauses).toHaveBeenCalledWith(false);

    expect(
      root(fixture).querySelector<HTMLElement>("button[aria-label='One worker more']"),
    ).toBeDisabled();
    await user.click(
      root(fixture).querySelector<HTMLElement>("button[aria-label='One worker less']")!,
    );
    expect(counts).toHaveBeenCalledWith(1);
  });

  it("opens the job card and promotes a waiting job", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const promoted = vi.fn();
    fixture.componentInstance.onPromote.subscribe(promoted);
    fixture.detectChanges();

    await user.click(job(fixture, "Embed 240 docs"));
    fixture.detectChanges();
    const dialog = root(fixture).querySelector("[role='dialog']")!;
    expect(dialog.textContent).toContain("Tool call");
    expect(dialog.textContent).toContain("Queued");

    await user.click(
      dialog.querySelector<HTMLElement>("button .ui-agqc__btn-text")!.closest("button")!,
    );
    fixture.detectChanges();
    expect(promoted).toHaveBeenCalledWith(expect.objectContaining({ id: "j2" }));
    expect(root(fixture).querySelector("[role='dialog']")).toBeNull();
  });

  it("marks a rate limit and holds the running bars", () => {
    const fixture = mount({
      rateLimits: [{ from: T0, until: T0 + 24_000, label: "Anthropic" }],
    });

    expect(root(fixture).querySelector(".ui-agqc")).toHaveAttribute("data-state", "limited");
    expect(textOf(fixture, "ui-agqc__pill")).toContain("Rate limited");
    expect(root(fixture).querySelector(".ui-agqc__pill")).toHaveAttribute("role", "status");
    expect(root(fixture).querySelector('.ui-agqc__job[data-status="running"]')).toHaveAttribute(
      "data-halted",
      "",
    );
  });

  it("lifts the rate limit when the clock passes its end", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(T0);
      const fixture = TestBed.createComponent(AgentQueue);
      fixture.componentRef.setInput("jobs", JOBS);
      fixture.componentRef.setInput("workers", WORKERS);
      fixture.componentRef.setInput("rateLimits", [
        { from: T0, until: T0 + 3000, label: "Anthropic" },
      ]);
      fixture.detectChanges();
      expect(root(fixture).querySelector(".ui-agqc")).toHaveAttribute("data-state", "limited");
      expect(textOf(fixture, "ui-agqc__pill")).toContain("Rate limited · 3s");

      vi.advanceTimersByTime(3100);
      fixture.detectChanges();
      expect(root(fixture).querySelector(".ui-agqc")).toHaveAttribute("data-state", "live");
      expect(textOf(fixture, "ui-agqc__pill")).toContain("Live");
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows a job that just landed as a square, and older ones as gone", () => {
    const landed: QueueJob[] = [
      {
        id: "landed",
        name: "Index the wiki",
        kind: "tool",
        status: "done",
        enqueuedAt: T0 - 2000,
        startedAt: T0 - 1500,
        endedAt: T0 - 200,
      },
      {
        id: "old",
        name: "Sweep stale branches",
        kind: "agent",
        status: "done",
        enqueuedAt: T0 - 40_000,
        startedAt: T0 - 39_000,
        endedAt: T0 - 30_000,
      },
    ];
    const fixture = mount({ jobs: landed, now: T0 });

    expect(jobNames(fixture)).toEqual(["Index the wiki, Tool call"]);
    expect(root(fixture).querySelector(".ui-agqc__job")).toHaveAttribute("data-shape", "square");
  });

  it("puts the roving tab stop on the first worker slot and walks the bars in slot order", async () => {
    const user = userEvent.setup();
    const twoBars: QueueJob[] = [
      {
        id: "second",
        name: "Update roadmap page",
        kind: "tool",
        status: "running",
        worker: "w2",
        enqueuedAt: T0,
        startedAt: T0 + 400,
      },
      {
        id: "first",
        name: "Summarize ticket #4821",
        kind: "llm",
        status: "running",
        worker: "w1",
        enqueuedAt: T0,
        startedAt: T0 + 200,
      },
    ];
    const fixture = mount({ jobs: twoBars });
    const first = job(fixture, "Summarize ticket #4821");
    const second = job(fixture, "Update roadmap page");
    expect(first).toHaveAttribute("tabindex", "0");
    expect(second).toHaveAttribute("tabindex", "-1");

    first.focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(document.activeElement).toBe(second);
  });

  it("announces a retry when a job comes back with a higher attempt count", () => {
    const base: QueueJob[] = [
      { id: "retry", name: "Index the wiki", kind: "tool", status: "queued", enqueuedAt: T0 },
    ];
    const fixture = mount({ jobs: base });
    fixture.componentRef.setInput("jobs", [{ ...base[0]!, attempt: 2 }]);
    fixture.detectChanges();

    expect(textOf(fixture, "ui-agqc__sr")).toContain("Index the wiki retrying, attempt 2");
  });

  it("says the queue is clear when nothing is waiting", () => {
    const onlyRunning = JOBS.filter((job) => job.status === "running");
    const fixture = mount({ jobs: onlyRunning });

    const well = root(fixture).querySelector(".ui-agqc__well")!;
    expect(well).toHaveAttribute("data-empty", "");
    expect(well).toHaveAttribute("aria-hidden", "true");
    expect(well.textContent).toBe("");
    expect(textOf(fixture, "ui-agqc__empty").trim()).toBe("Nothing waiting");
  });

  it("summarises the depth chart for screen readers", () => {
    const fixture = mount({ backpressure: 2, window: 60_000 });

    expect(root(fixture).querySelector("[role='img']")).toHaveAttribute(
      "aria-label",
      expect.stringMatching(
        /Queue depth over the last 60s: 2 waiting now, peak 2.*backpressure line at 2/,
      ),
    );
  });
});
