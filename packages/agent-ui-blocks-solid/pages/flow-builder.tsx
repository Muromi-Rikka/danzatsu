import { createEffect, createSignal, onSettled } from "solid-js";
import {
  FlowBuilder,
  type FlowKind,
  type FlowStatus,
  type FlowStep,
} from "@danzatsu/agent-ui-blocks-solid/flow-builder";

const STEPS: FlowStep[] = [
  {
    id: "signup",
    kind: "trigger",
    icon: "form",
    title: "New signup",
    detail: "Signup form",
    note: "Someone signs up on the website",
  },
  {
    id: "research",
    kind: "agent",
    title: "Research the company",
    detail: "Claude · web search",
    note: "Reads their site, finds size and industry",
  },
  {
    id: "size",
    kind: "branch",
    title: "Company size",
    detail: "employees > 200",
    paths: [
      {
        id: "enterprise",
        title: "Enterprise",
        steps: [
          {
            id: "ping",
            kind: "action",
            icon: "slack",
            title: "Tell sales",
            detail: "Slack · #new-accounts",
            note: "Posts the company brief for sales",
          },
          {
            id: "deal",
            kind: "action",
            icon: "database",
            title: "Create deal",
            detail: "CRM · Inbound pipeline",
            note: "Adds a deal with the research attached",
          },
        ],
      },
      {
        id: "self-serve",
        title: "Self-serve",
        steps: [
          {
            id: "welcome",
            kind: "action",
            icon: "mail",
            title: "Send welcome email",
            detail: "Gmail · from Flo",
            note: "A personal welcome, written from the research",
          },
          {
            id: "wait",
            kind: "wait",
            title: "Wait",
            detail: "2 days",
            note: "Gives them time to look around",
          },
        ],
      },
    ],
  },
  {
    id: "tips",
    kind: "action",
    icon: "mail",
    title: "Send tips email",
    detail: "Gmail · 3 quick wins",
    note: "Three things worth trying first",
  },
];

const STEP_MS: Record<FlowKind, number> = {
  trigger: 650,
  action: 650,
  agent: 1700,
  branch: 650,
  wait: 1000,
};

const LEAD_IN = 300;
const GAP = 120;
const AUTO_RUN = 1200;
const LOOP_GAP = 2500;

interface Beat {
  id: string;
  ms: number;
  skip: string[];
}

function idsOf(steps: FlowStep[]): string[] {
  const ids: string[] = [];
  for (const step of steps) {
    ids.push(step.id);
    for (const path of step.paths ?? []) idsOf(path.steps).forEach((id) => ids.push(id));
  }
  return ids;
}

function beatsOf(steps: FlowStep[]): Beat[] {
  const beats: Beat[] = [];
  for (const step of steps) {
    const paths = step.paths ?? [];
    const chosen = paths[Math.min(1, paths.length - 1)];
    const skip: string[] = [];
    for (const path of paths) {
      if (path === chosen) continue;
      skip.push(path.id);
      for (const id of idsOf(path.steps)) skip.push(id);
    }
    beats.push({ id: step.id, ms: STEP_MS[step.kind], skip });
    if (chosen) beats.push(...beatsOf(chosen.steps));
  }
  return beats;
}

function reducedStatus(steps: FlowStep[]): Record<string, FlowStatus> {
  const next: Record<string, FlowStatus> = {};
  for (const id of idsOf(steps)) next[id] = "done";
  for (const path of steps.flatMap((step) => step.paths ?? []).slice(0, 1)) {
    next[path.id] = "skipped";
    for (const id of idsOf(path.steps)) next[id] = "skipped";
  }
  return next;
}

export default function Page() {
  const bare = new URLSearchParams(location.search).get("bare") === "1";
  const [steps, setSteps] = createSignal<FlowStep[]>(STEPS);
  const [status, setStatus] = createSignal<Record<string, FlowStatus>>({});
  const [cycle, setCycle] = createSignal(0);
  let stopped = false;

  const start = (): void => {
    stopped = false;
    setStatus({});
    setCycle((value) => value + 1);
  };

  const stop = (): void => {
    setStatus({});
    setCycle(0);
  };

  onSettled(() => {
    if (stopped || bare) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStatus(reducedStatus(STEPS));
      return;
    }
    const timer = window.setTimeout(() => {
      if (!stopped) setCycle((value) => value + 1);
    }, AUTO_RUN);
    return () => window.clearTimeout(timer);
  });

  createEffect(
    () => [cycle(), steps()] as const,
    ([cycleValue, stepValue]) => {
      if (cycleValue === 0 || stopped || bare) return;
      const beats = beatsOf(stepValue);
      let at = LEAD_IN;
      const pending: number[] = [];
      for (const beat of beats) {
        pending.push(
          window.setTimeout(
            () => setStatus((current) => ({ ...current, [beat.id]: "running" })),
            at,
          ),
        );
        at += beat.ms;
        pending.push(
          window.setTimeout(() => {
            const landed: Record<string, FlowStatus> = { [beat.id]: "done" };
            for (const id of beat.skip) landed[id] = "skipped";
            setStatus((current) => ({ ...current, ...landed }));
          }, at),
        );
        at += GAP;
      }
      pending.push(
        window.setTimeout(() => {
          if (!stopped) setCycle((value) => value + 1);
        }, at + LOOP_GAP),
      );
      return () => {
        for (const id of pending) window.clearTimeout(id);
      };
    },
  );

  const freeze = (): void => {
    stopped = true;
    setCycle(0);
  };

  return (
    <div class="gallery-stack" onPointerDown={freeze} onPointerCancel={freeze} onKeyDown={freeze}>
      <FlowBuilder
        name="Onboard new signups"
        steps={steps()}
        status={status()}
        onStepsChange={(next) => {
          setSteps(next);
          setCycle(0);
          setStatus({});
        }}
        onRun={start}
        onStop={stop}
        onSelect={() => undefined}
      />
    </div>
  );
}
