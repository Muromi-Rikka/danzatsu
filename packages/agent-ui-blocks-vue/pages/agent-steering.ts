import { defineComponent, h, onMounted, onUnmounted, shallowRef } from "vue";
import {
  AgentSteering,
  type SteerNote,
  type SteerStatus,
  type SteerStep,
} from "@danzatsu/agent-ui-blocks-vue/agent-steering";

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

function later(bag: number[], run: () => void, ms: number) {
  bag.push(window.setTimeout(run, ms));
}

function clear(bag: number[]) {
  for (const timer of bag) window.clearTimeout(timer);
  bag.length = 0;
}

/** The storyboard reads the clock from timers only, never during render. */
function clockNow(): number {
  return Date.now();
}

function timestampOf(value: number | Date): number {
  return typeof value === "number" ? value : value.getTime();
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const steps = shallowRef<SteerStep[]>(baseSteps());
    const queue = shallowRef<SteerNote[]>([]);
    const status = shallowRef<SteerStatus>("running");
    const draft = shallowRef("");
    const startedAt = shallowRef(clockNow() - CLOCK_START);
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";

    const host = shallowRef<HTMLElement | null>(null);
    let auto = true;
    const stepTimers: number[] = [];
    const typingTimers: number[] = [];
    let counter = 0;

    function click(selector: string) {
      host.value?.querySelector<HTMLElement>(selector)?.click();
    }

    function queueNote(text: string) {
      const id = `n${++counter}`;
      queue.value = [...queue.value, { id, text }];
    }

    function advance(index: number) {
      const list = steps.value;
      if (index >= list.length) {
        status.value = "done";
        // The demo parks the replay in the typing bag when autoplaying, so a real
        // interaction (which clears that bag) cancels the replay instead of resetting the page.
        later(auto ? typingTimers : stepTimers, reset, auto ? 3800 : 4200);
        return;
      }
      const id = list[index]?.id;
      const startedAtNow = clockNow();
      steps.value = steps.value.map((step, i) =>
        i === index ? Object.assign({}, step, { status: "active", startedAt: startedAtNow }) : step,
      );
      later(
        stepTimers,
        () => {
          const picked = queue.value;
          const finishedAt = clockNow();
          steps.value = steps.value.map((step, i) => {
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
          });
          if (picked.length > 0) queue.value = [];
          advance(index + 1);
        },
        DURATION[id ?? ""] ?? 2000,
      );
    }

    function type(text: string, delay: number, after?: () => void) {
      for (let i = 0; i < text.length; i += 1) {
        later(
          typingTimers,
          () => {
            draft.value = text.slice(0, i + 1);
          },
          delay + i * 38,
        );
      }
      if (after) later(typingTimers, after, delay + text.length * 38 + 420);
    }

    function reset() {
      clear(stepTimers);
      clear(typingTimers);
      steps.value = baseSteps();
      queue.value = [];
      draft.value = "";
      status.value = "running";
      startedAt.value = clockNow() - CLOCK_START;
      later(stepTimers, () => advance(1), 200);
      // The capture gate loads ?bare=1 right after network idle; keep the page quiescent.
      if (bare || !auto) return;

      type(FIRST, 900, () => click(".ui-stc__send"));
      const draftEnd = 200 + (DURATION.draft ?? 0);
      type(SECOND, draftEnd + 900, () => click(".ui-stc__send"));
      later(stepTimers, () => click(".ui-stc__chip-btn"), draftEnd + 900 + 1292 + 1400);
    }

    function interrupt(text: string, id?: string) {
      const active = steps.value.findIndex((step) => step.status === "active");
      if (active < 0) {
        queueNote(text);
        return;
      }
      const note: SteerNote = { id: id ?? `n${++counter}`, text, picked: "now" };
      if (id !== undefined) queue.value = queue.value.filter((item) => item.id !== id);
      clear(stepTimers);
      steps.value = steps.value.map((step, i) =>
        i === active ? Object.assign({}, step, { notes: [...(step.notes ?? []), note] }) : step,
      );
      later(stepTimers, () => advance(active), 120);
    }

    function pause() {
      clear(stepTimers);
      status.value = "paused";
    }

    function resume() {
      status.value = "running";
      const active = steps.value.findIndex((step) => step.status === "active");
      later(stepTimers, () => advance(Math.max(0, active)), 200);
    }

    onMounted(() => {
      reset();
    });
    onUnmounted(() => {
      clear(stepTimers);
      clear(typingTimers);
    });

    function stopAutoplay(event: Event) {
      if (!auto || !event.isTrusted) return;
      auto = false;
      clear(typingTimers);
      draft.value = "";
    }

    return () =>
      h(
        "div",
        {
          ref: host,
          class: "steer-demo",
          onPointerdownCapture: stopAutoplay,
          onKeydownCapture: stopAutoplay,
        },
        [
          h(AgentSteering, {
            title: "Migrate users table",
            agent: "Claude Opus 5.5",
            steps: steps.value,
            queue: queue.value,
            status: status.value,
            startedAt: startedAt.value,
            draft: draft.value,
            onDraftChange: (text: string) => {
              draft.value = text;
            },
            onQueue: queueNote,
            onInterrupt: interrupt,
            onRemove: (id: string) => {
              queue.value = queue.value.filter((note) => note.id !== id);
            },
            onPause: pause,
            onResume: resume,
          }),
        ],
      );
  },
});
