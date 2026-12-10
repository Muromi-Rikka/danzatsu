import { useCallback, useEffect, useRef, useState } from "react";
import { AgentInbox, type AgentTask } from "@danzatsu/agent-ui-blocks/agent-inbox";

const MINUTE = 60_000;

function makeTasks(): AgentTask[] {
  const now = Date.now();
  return [
    {
      id: "migrate",
      title: "Migrate users table",
      description:
        "Split users into accounts and profiles on Postgres 17. The dry run on staging passed.",
      agent: "Claude Opus 5.5",
      status: "waiting",
      startedAt: now - 6 * MINUTE - 12_000,
      tools: 14,
      sources: 9,
      steps: [
        { label: "Read schema and 14 migrations", time: "6m ago" },
        { label: "Wrote migration 0042_split_users", time: "4m ago" },
        { label: "Dry run on staging – no errors", time: "2m ago" },
        { label: "Wants to run it on production", time: "1m ago" },
      ],
    },
    {
      id: "crm",
      title: "Clean up CRM contacts",
      description: "Matched 1,312 likely duplicates, then the merge hit the API rate limit.",
      agent: "Llama 5 8B",
      status: "failed",
      elapsed: 161_000,
      tools: 6,
      sources: 2,
      steps: [
        { label: "Loaded 18,240 contacts", time: "9m ago" },
        { label: "Matched 1,312 likely duplicates", time: "8m ago" },
        { label: "Merge stopped – API rate limit (429)", time: "7m ago" },
      ],
    },
    {
      id: "review",
      title: "Review PR #482",
      description: "Billing webhooks: reading the diff and the test run, writing comments.",
      agent: "DeepSeek V4",
      status: "running",
      startedAt: now - 3 * MINUTE - 40_000,
      tools: 21,
      sources: 12,
      steps: [
        { label: "Read 12 changed files", time: "2m ago" },
        { label: "Ran the test suite – 214 passed", time: "1m ago" },
        { label: "Writing review comments", time: "now" },
      ],
    },
    {
      id: "notes",
      title: "Release notes v2.4",
      description: "Grouping 23 merged pull requests into features and fixes.",
      agent: "DeepSeek V4",
      status: "running",
      startedAt: now - MINUTE - 18_000,
      tools: 5,
      sources: 23,
      steps: [
        { label: "Collected 23 merged pull requests", time: "1m ago" },
        { label: "Drafting the highlights", time: "now" },
      ],
    },
    {
      id: "digest",
      title: "Weekly metrics digest",
      description: "Pulled numbers from three dashboards and posted the summary to #metrics.",
      agent: "Llama 5 8B",
      status: "done",
      elapsed: 252_000,
      tools: 8,
      sources: 3,
      steps: [
        { label: "Pulled numbers from 3 dashboards", time: "22m ago" },
        { label: "Posted to #metrics", time: "18m ago" },
      ],
    },
  ];
}

export default function Page() {
  const [round, setRound] = useState(0);
  const [tasks, setTasks] = useState<AgentTask[]>(makeTasks);
  const host = useRef<HTMLDivElement>(null);
  const stopped = useRef(false);
  const timers = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
  }, []);

  function later(run: () => void, ms: number) {
    timers.current.push(window.setTimeout(run, ms));
  }

  function update(id: string, patch: Partial<AgentTask>, step?: string) {
    setTasks((current) =>
      current.map((task) =>
        task.id === id
          ? {
              ...task,
              ...patch,
              steps: step ? [...(task.steps ?? []), { label: step, time: "now" }] : task.steps,
            }
          : task,
      ),
    );
  }

  function approve(task: AgentTask) {
    update(
      task.id,
      { status: "running", startedAt: Date.now() - 6 * MINUTE, elapsed: undefined },
      "Approved by you – running on production",
    );
    later(
      () =>
        update(task.id, { status: "done", elapsed: 408_000, tools: 17 }, "Migrated 48,210 rows"),
      4200,
    );
  }

  function reject(task: AgentTask) {
    update(task.id, { status: "failed", elapsed: 6 * MINUTE }, "Rejected by you");
  }

  function retry(task: AgentTask) {
    update(
      task.id,
      { status: "running", startedAt: Date.now(), elapsed: undefined },
      "Retrying with a slower pace",
    );
    later(
      () => update(task.id, { status: "done", elapsed: 4200 }, "Merged 1,312 duplicates"),
      4200,
    );
  }

  useEffect(() => clearTimers, [clearTimers]);

  // The loop reschedules itself; `clearTimers` is stable and only cancels the story's timers.
  useEffect(() => {
    if (stopped.current || new URLSearchParams(location.search).get("bare") === "1") return;
    let pending = 0;
    let step = 0;
    const click = (selector: string) => () =>
      host.current?.querySelector<HTMLElement>(selector)?.click();
    const actions: Array<[number, () => void]> = [
      [700, click(".ui-aic__card[data-status='waiting'] .ui-aic__card-main")],
      [2600, click(".ui-aic__card[data-open] .ui-aic__btn--primary")],
      [1400, click(".ui-aic__card[data-open] .ui-aic__card-main")],
      [
        7000,
        () => {
          clearTimers();
          setTasks(makeTasks());
          setRound((value) => value + 1);
        },
      ],
    ];
    const next = () => {
      if (stopped.current || step >= actions.length) return;
      const [delay, action] = actions[step]!;
      pending = window.setTimeout(() => {
        if (stopped.current) return;
        action();
        step += 1;
        next();
      }, delay);
    };
    next();
    return () => window.clearTimeout(pending);
    // eslint-disable-next-line react/exhaustive-effect-dependencies
  }, [round, clearTimers]);

  const stop = () => {
    stopped.current = true;
  };

  return (
    <div
      ref={host}
      onPointerEnter={stop}
      onPointerDownCapture={stop}
      onKeyDownCapture={stop}
      onFocusCapture={stop}
    >
      <AgentInbox
        tasks={tasks}
        onApprove={approve}
        onReject={reject}
        onRetry={retry}
        onOpen={() => {}}
      />
    </div>
  );
}
