import { describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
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

const textOf = (className: string) => document.querySelector(`.${className}`)?.textContent ?? "";
const jobNames = () =>
  [...document.querySelectorAll(".ui-agqc__job")].map(
    (node) => node.getAttribute("aria-label") ?? "",
  );

describe("AgentQueue", () => {
  it("orders the line by priority and labels each job with its place", () => {
    render(() => <AgentQueue jobs={JOBS} workers={WORKERS} now={T0 + 5000} />);
    flush();
    const names = jobNames();
    expect(names[0]).toBe("Summarize ticket #4821, LLM call, running 3.8s, 40%");
    expect(names[1]).toBe("Embed 240 docs, Tool call, waiting 4.2s, position 2 of 2");
    expect(names[2]).toBe(
      "Draft reply – Acme, LLM call, waiting 2.9s, position 1 of 2, high priority",
    );
    expect(names[3]).toBe("Sync the CRM, Tool call, failed, Token expired");
    expect(textOf("ui-agqc__stats")).toContain("Waiting2");
    expect(textOf("ui-agqc__stats")).toContain("Running1/2");
    expect(textOf("ui-agqc__col-head")).toContain("Queue2");
  });

  it("pins a job with Enter and closes it with Escape, returning focus", async () => {
    const user = userEvent.setup();
    render(() => (
      <AgentQueue jobs={JOBS} workers={WORKERS} now={T0 + 5000} onPromote={() => undefined} />
    ));
    flush();
    const running = screen.getByRole("button", { name: /Summarize ticket #4821/ });
    running.focus();
    await user.keyboard("{Enter}");
    flush();
    expect(screen.getByRole("dialog", { name: "Summarize ticket #4821" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close the job card" })).toHaveFocus();
    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(running).toHaveFocus();
  });

  it("walks the flow with the arrow keys", async () => {
    const user = userEvent.setup();
    render(() => <AgentQueue jobs={JOBS} workers={WORKERS} now={T0 + 5000} />);
    flush();
    const running = screen.getByRole("button", { name: /Summarize ticket #4821/ });
    running.focus();
    await user.keyboard("{ArrowRight}");
    flush();
    expect(screen.getByRole("button", { name: /Draft reply – Acme/ })).toHaveFocus();
    await user.keyboard("{End}");
    flush();
    expect(screen.getByRole("button", { name: /Embed 240 docs/ })).toHaveFocus();
    await user.keyboard("{Home}");
    flush();
    expect(running).toHaveFocus();
  });

  it("pauses the queue and clamps the worker stepper", async () => {
    const user = userEvent.setup();
    const onPausedChange = vi.fn<(paused: boolean) => void>();
    const onConcurrencyChange = vi.fn<(count: number) => void>();
    render(() => (
      <AgentQueue
        jobs={JOBS}
        workers={WORKERS}
        now={T0 + 5000}
        paused
        onPausedChange={onPausedChange}
        onConcurrencyChange={onConcurrencyChange}
        maxConcurrency={2}
      />
    ));
    flush();
    const resume = screen.getByRole("button", { name: "Resume the queue" });
    expect(resume).toHaveAttribute("aria-pressed", "true");
    expect(document.querySelector(".ui-agqc__pill")?.textContent).toContain("Paused");
    expect(document.querySelector(".ui-agqc__job")?.hasAttribute("data-halted")).toBe(true);
    await user.click(resume);
    flush();
    expect(onPausedChange).toHaveBeenCalledWith(false);
    expect(screen.getByRole("button", { name: "One worker more" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "One worker less" }));
    flush();
    expect(onConcurrencyChange).toHaveBeenCalledWith(1);
  });

  it("opens the job card and promotes a waiting job", async () => {
    const user = userEvent.setup();
    const onPromote = vi.fn<(job: QueueJob) => void>();
    render(() => (
      <AgentQueue jobs={JOBS} workers={WORKERS} now={T0 + 5000} onPromote={onPromote} />
    ));
    flush();
    await user.click(screen.getByRole("button", { name: /Embed 240 docs/ }));
    flush();
    const dialog = screen.getByRole("dialog", { name: "Embed 240 docs" });
    expect(dialog).toHaveTextContent("Tool call");
    expect(dialog).toHaveTextContent("Queued");
    await user.click(screen.getByRole("button", { name: "Move to front" }));
    flush();
    expect(onPromote).toHaveBeenCalledWith(expect.objectContaining({ id: "j2" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("marks a rate limit and holds the running bars", () => {
    render(() => (
      <AgentQueue
        jobs={JOBS}
        workers={WORKERS}
        now={T0 + 5000}
        rateLimits={[{ from: T0, until: T0 + 24_000, label: "Anthropic" }]}
      />
    ));
    flush();
    expect(document.querySelector(".ui-agqc")?.getAttribute("data-state")).toBe("limited");
    expect(document.querySelector(".ui-agqc__pill")?.textContent).toContain("Rate limited");
    expect(document.querySelector(".ui-agqc__pill")?.getAttribute("role")).toBe("status");
    expect(
      document.querySelector('.ui-agqc__job[data-status="running"]')?.hasAttribute("data-halted"),
    ).toBe(true);
  });

  it("lifts the rate limit when the clock passes its end", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(T0);
      render(() => (
        <AgentQueue
          jobs={JOBS}
          workers={WORKERS}
          rateLimits={[{ from: T0, until: T0 + 3_000, label: "Anthropic" }]}
        />
      ));
      flush();
      expect(document.querySelector(".ui-agqc")?.getAttribute("data-state")).toBe("limited");
      expect(document.querySelector(".ui-agqc__pill")?.textContent).toContain("Rate limited · 3s");
      vi.advanceTimersByTime(3_100);
      flush();
      expect(document.querySelector(".ui-agqc")?.getAttribute("data-state")).toBe("live");
      expect(document.querySelector(".ui-agqc__pill")?.textContent).toContain("Live");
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
    render(() => <AgentQueue jobs={landed} workers={WORKERS} now={T0} />);
    flush();
    expect(jobNames()).toEqual(["Index the wiki, Tool call"]);
    expect(document.querySelector(".ui-agqc__job")?.getAttribute("data-shape")).toBe("square");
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
    render(() => <AgentQueue jobs={twoBars} workers={WORKERS} now={T0 + 5000} />);
    flush();
    const first = screen.getByRole("button", { name: /Summarize ticket #4821/ });
    const second = screen.getByRole("button", { name: /Update roadmap page/ });
    expect(first).toHaveAttribute("tabindex", "0");
    expect(second).toHaveAttribute("tabindex", "-1");
    first.focus();
    await user.keyboard("{ArrowRight}");
    flush();
    expect(second).toHaveFocus();
  });

  it("announces a retry when a job comes back with a higher attempt count", () => {
    const base: QueueJob[] = [
      { id: "retry", name: "Index the wiki", kind: "tool", status: "queued", enqueuedAt: T0 },
    ];
    const [jobs, setJobs] = createSignal<QueueJob[]>(base);
    render(() => <AgentQueue jobs={jobs()} workers={WORKERS} now={T0 + 5000} />);
    flush();
    setJobs(() => [{ ...base[0]!, attempt: 2 }]);
    flush();
    expect(document.querySelector(".ui-agqc__sr")?.textContent).toContain(
      "Index the wiki retrying, attempt 2",
    );
  });

  it("says the queue is clear when nothing is waiting", () => {
    const onlyRunning = JOBS.filter((job) => job.status === "running");
    render(() => <AgentQueue jobs={onlyRunning} workers={WORKERS} now={T0 + 5000} />);
    flush();
    const well = document.querySelector(".ui-agqc__well");
    expect(well?.hasAttribute("data-empty")).toBe(true);
    expect(well?.getAttribute("aria-hidden")).toBe("true");
    expect(well?.textContent).toBe("");
    expect(document.querySelector(".ui-agqc__empty")?.textContent).toBe("Nothing waiting");
  });

  it("summarises the depth chart for screen readers", () => {
    render(() => (
      <AgentQueue jobs={JOBS} workers={WORKERS} now={T0 + 5000} backpressure={2} window={60_000} />
    ));
    flush();
    expect(screen.getByRole("img")).toHaveAccessibleName(
      /Queue depth over the last 60s: 2 waiting now, peak 2.*backpressure line at 2/,
    );
  });
});
