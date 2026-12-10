import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import {
  AgentSteering,
  type SteerNote,
  type SteerStatus,
  type SteerStep,
} from "@danzatsu/agent-ui-blocks-vue/agent-steering";

const PLAN: SteerStep[] = [
  { id: "read", title: "Read schema and 14 migrations", status: "done", duration: 1400 },
  { id: "draft", title: "Plan the split into accounts and profiles", status: "active" },
  { id: "write", title: "Write migration 0042_split_users" },
  { id: "dry", title: "Dry run on staging" },
  { id: "pr", title: "Open a pull request for review" },
];

export default defineComponent({
  name: "Example",
  setup() {
    const steps = shallowRef<SteerStep[]>(PLAN);
    const queue = shallowRef<SteerNote[]>([]);
    const status = shallowRef<SteerStatus>("running");

    // Finish the active step, then move on to the next one.
    let index = 1;
    let timer = 0;
    const advance = () => {
      index += 1;
      if (index >= PLAN.length) {
        steps.value = steps.value.map((step) =>
          step.status === "done" ? step : { ...step, status: "done", duration: 2400 },
        );
        status.value = "done";
        return;
      }
      steps.value = steps.value.map((step, at) =>
        at < index
          ? { ...step, status: "done", duration: 2400 }
          : at === index
            ? { ...step, status: "active", startedAt: Date.now() }
            : step,
      );
      timer = window.setTimeout(advance, 3000);
    };
    timer = window.setTimeout(advance, 3000);
    onUnmounted(() => window.clearTimeout(timer));

    const interrupt = (text: string, queuedId?: string) => {
      if (queuedId) queue.value = queue.value.filter((note) => note.id !== queuedId);
      const id = queuedId ?? `n${Date.now()}`;
      if (!steps.value.some((step) => step.status === "active")) {
        queue.value = [...queue.value, { id, text }];
        return;
      }
      steps.value = steps.value.map((step) =>
        step.status === "active"
          ? {
              ...step,
              startedAt: Date.now(),
              notes: [...(step.notes ?? []), { id, text, picked: "now" as const }],
            }
          : step,
      );
    };

    return () =>
      h("div", { style: { width: "100%", maxWidth: "480px" } }, [
        h(AgentSteering, {
          title: "Migrate users table",
          agent: "Claude Opus 5.5",
          steps: steps.value,
          queue: queue.value,
          status: status.value,
          onQueue: (text: string) => {
            queue.value = [...queue.value, { id: `n${Date.now()}`, text }];
          },
          onInterrupt: interrupt,
          onRemove: (id: string) => {
            queue.value = queue.value.filter((note) => note.id !== id);
          },
        }),
      ]);
  },
});
