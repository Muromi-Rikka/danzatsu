import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import {
  FlowBuilder,
  type FlowKind,
  type FlowStatus,
  type FlowStep,
} from "@danzatsu/agent-ui-blocks-vue/flow-builder";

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

export default defineComponent({
  name: "DzPage",
  setup() {
    const steps = shallowRef<FlowStep[]>(STEPS);
    const status = shallowRef<Record<string, FlowStatus>>({});
    let cycle = 0;
    let stopped = false;
    const timers: number[] = [];

    const clearTimers = () => {
      for (const timer of timers) window.clearTimeout(timer);
      timers.length = 0;
    };

    const start = (): void => {
      stopped = false;
      window.clearTimeout(auto);
      status.value = {};
      cycle += 1;
      storyboard();
    };

    const stop = (): void => {
      status.value = {};
      cycle = 0;
      clearTimers();
    };

    const storyboard = (): void => {
      clearTimers();
      const beats = beatsOf(steps.value);
      let at = LEAD_IN;
      for (const beat of beats) {
        timers.push(
          window.setTimeout(() => {
            status.value = { ...status.value, [beat.id]: "running" };
          }, at),
        );
        at += beat.ms;
        timers.push(
          window.setTimeout(() => {
            const landed: Record<string, FlowStatus> = { [beat.id]: "done" };
            for (const id of beat.skip) landed[id] = "skipped";
            status.value = { ...status.value, ...landed };
          }, at),
        );
        at += GAP;
      }
      timers.push(
        window.setTimeout(() => {
          if (!stopped) {
            cycle += 1;
            storyboard();
          }
        }, at + LOOP_GAP),
      );
    };

    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
    let auto = 0;
    if (!bare) {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        status.value = reducedStatus(STEPS);
      } else {
        auto = window.setTimeout(() => {
          if (!stopped && cycle === 0) {
            cycle += 1;
            storyboard();
          }
        }, AUTO_RUN);
      }
    }
    onUnmounted(() => {
      stopped = true;
      window.clearTimeout(auto);
      clearTimers();
    });

    const freeze = (): void => {
      stopped = true;
      cycle = 0;
      clearTimers();
    };

    return () =>
      h(
        "div",
        {
          class: "gallery-stack",
          onPointerdownCapture: freeze,
          onPointercancelCapture: freeze,
          onKeydownCapture: freeze,
        },
        [
          h(FlowBuilder, {
            name: "Onboard new signups",
            steps: steps.value,
            status: status.value,
            onStepsChange: (next: FlowStep[]) => {
              steps.value = next;
              cycle = 0;
              status.value = {};
              clearTimers();
            },
            onRun: start,
            onStop: stop,
            onSelect: () => undefined,
          }),
        ],
      );
  },
});
