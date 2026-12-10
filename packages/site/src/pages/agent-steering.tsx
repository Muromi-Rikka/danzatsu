import { useEffect, useRef, useState } from "react";
import {
  AgentSteering,
  type SteerNote,
  type SteerStatus,
  type SteerStep,
} from "@danzatsu/agent-ui-blocks/agent-steering";

const PLAN: SteerStep[] = [
  { id: "read", title: "Read schema and 14 migrations" },
  { id: "draft", title: "Plan the split into accounts and profiles" },
  { id: "write", title: "Write migration 0042_split_users" },
  { id: "dry", title: "Dry run on staging" },
  { id: "pr", title: "Open a pull request for review" },
];

const DURATION: Record<string, number> = {
  read: 1400,
  draft: 4600,
  write: 5200,
  dry: 2600,
  pr: 1800,
};

/** The step is renamed the moment the queued note lands in it. */
const TITLE_AFTER: Record<string, string> = {
  write: "Write migration 0042 for Postgres 16",
};

const FIRST = "Use Postgres 16 syntax – prod isn't on 17 yet";
const SECOND = "Keep the old users view for a week";
const CLOCK_START = 126_000;

function baseSteps(): SteerStep[] {
  return PLAN.map((step, index) =>
    index === 0 ? Object.assign({}, step, { status: "done", duration: 1400 }) : step,
  );
}

function later(bag: { current: number[] }, run: () => void, ms: number) {
  bag.current.push(window.setTimeout(run, ms));
}

function clear(bag: { current: number[] }) {
  for (const timer of bag.current) window.clearTimeout(timer);
  bag.current.length = 0;
}

/** The storyboard reads the clock from timers only, never during render. */
function clockNow(): number {
  return Date.now();
}

export default function Page() {
  const [steps, setSteps] = useState<SteerStep[]>(baseSteps);
  const [queue, setQueue] = useState<SteerNote[]>([]);
  const [status, setStatus] = useState<SteerStatus>("running");
  const [draft, setDraft] = useState("");
  const [startedAt, setStartedAt] = useState(() => clockNow() - CLOCK_START);
  const [bare] = useState(() => new URLSearchParams(location.search).get("bare") === "1");

  const host = useRef<HTMLDivElement>(null);
  const auto = useRef(true);
  const stepTimers = useRef<number[]>([]);
  const typingTimers = useRef<number[]>([]);
  const counter = useRef(0);
  const stepsNow = useRef(steps);
  const queueNow = useRef(queue);
  const resetNow = useRef<() => void>(() => {});

  useEffect(() => {
    resetNow.current = reset;
  });

  useEffect(() => {
    stepsNow.current = steps;
  }, [steps]);

  useEffect(() => {
    queueNow.current = queue;
  }, [queue]);

  function click(selector: string) {
    host.current?.querySelector<HTMLElement>(selector)?.click();
  }

  function queueNote(text: string) {
    const id = `n${++counter.current}`;
    setQueue((current) => [...current, { id, text }]);
  }

  function advance(index: number) {
    const list = stepsNow.current;
    if (index >= list.length) {
      setStatus("done");
      // The demo parks the replay in the typing bag when autoplaying, so a real
      // interaction (which clears that bag) cancels the replay instead of resetting the page.
      later(auto.current ? typingTimers : stepTimers, reset, auto.current ? 3800 : 4200);
      return;
    }
    const id = list[index]?.id;
    const startedAtNow = clockNow();
    setSteps((current) =>
      current.map((step, i) =>
        i === index ? Object.assign({}, step, { status: "active", startedAt: startedAtNow }) : step,
      ),
    );
    later(
      stepTimers,
      () => {
        const picked = queueNow.current;
        const finishedAt = clockNow();
        setSteps((current) =>
          current.map((step, i) => {
            if (i === index) {
              return Object.assign({}, step, {
                status: "done",
                duration:
                  step.startedAt === undefined ? 0 : finishedAt - timestampOf(step.startedAt),
              });
            }
            if (i === index + 1 && picked.length > 0) {
              return Object.assign({}, step, {
                title: TITLE_AFTER[step.id] ?? step.title,
                notes: [
                  ...(step.notes ?? []),
                  ...picked.map((note) => Object.assign({}, note, { picked: "next" as const })),
                ],
              });
            }
            return step;
          }),
        );
        if (picked.length > 0) setQueue([]);
        advance(index + 1);
      },
      DURATION[id ?? ""] ?? 2000,
    );
  }

  function type(text: string, delay: number, after?: () => void) {
    for (let i = 0; i < text.length; i += 1) {
      later(typingTimers, () => setDraft(text.slice(0, i + 1)), delay + i * 38);
    }
    if (after) later(typingTimers, after, delay + text.length * 38 + 420);
  }

  function reset() {
    clear(stepTimers);
    clear(typingTimers);
    setSteps(baseSteps());
    setQueue([]);
    setDraft("");
    setStatus("running");
    setStartedAt(clockNow() - CLOCK_START);
    later(stepTimers, () => advance(1), 200);
    // The capture gate loads ?bare=1 right after network idle; keep the page quiescent.
    if (bare || !auto.current) return;

    type(FIRST, 900, () => click(".ui-stc__send"));
    const draftEnd = 200 + (DURATION.draft ?? 0);
    type(SECOND, draftEnd + 900, () => click(".ui-stc__send"));
    later(stepTimers, () => click(".ui-stc__chip-btn"), draftEnd + 900 + 1292 + 1400);
  }

  function interrupt(text: string, id?: string) {
    const list = stepsNow.current;
    const active = list.findIndex((step) => step.status === "active");
    if (active < 0) {
      queueNote(text);
      return;
    }
    const note: SteerNote = { id: id ?? `n${++counter.current}`, text, picked: "now" };
    if (id !== undefined) setQueue((current) => current.filter((item) => item.id !== id));
    clear(stepTimers);
    setSteps((current) =>
      current.map((step, i) =>
        i === active ? Object.assign({}, step, { notes: [...(step.notes ?? []), note] }) : step,
      ),
    );
    later(stepTimers, () => advance(active), 120);
  }

  function pause() {
    clear(stepTimers);
    setStatus("paused");
  }

  function resume() {
    setStatus("running");
    const active = stepsNow.current.findIndex((step) => step.status === "active");
    later(stepTimers, () => advance(Math.max(0, active)), 200);
  }

  useEffect(() => {
    resetNow.current();
    return () => {
      clear(stepTimers);
      clear(typingTimers);
    };
  }, []);

  function stopAutoplay(event: { nativeEvent: Event }) {
    if (!auto.current || !event.nativeEvent.isTrusted) return;
    auto.current = false;
    clear(typingTimers);
    setDraft("");
  }

  return (
    <div
      ref={host}
      className="steer-demo"
      onPointerDownCapture={stopAutoplay}
      onKeyDownCapture={stopAutoplay}
    >
      <AgentSteering
        title="Migrate users table"
        agent="Claude Opus 5.5"
        steps={steps}
        queue={queue}
        status={status}
        startedAt={startedAt}
        draft={draft}
        onDraftChange={setDraft}
        onQueue={queueNote}
        onInterrupt={interrupt}
        onRemove={(id) => setQueue((current) => current.filter((note) => note.id !== id))}
        onPause={pause}
        onResume={resume}
      />
    </div>
  );
}

function timestampOf(value: number | Date): number {
  return typeof value === "number" ? value : value.getTime();
}
