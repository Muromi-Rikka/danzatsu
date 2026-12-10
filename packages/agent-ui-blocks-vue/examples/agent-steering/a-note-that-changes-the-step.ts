import { defineComponent, h, onUnmounted, shallowRef } from "vue";
import {
  AgentSteering,
  type SteerNote,
  type SteerStep,
} from "@danzatsu/agent-ui-blocks-vue/agent-steering";

const TITLE_AFTER: Record<string, string> = {
  write: "Write migration 0042 for Postgres 16",
};

const PLAN: SteerStep[] = [
  { id: "read", title: "Read schema and 14 migrations", status: "done", duration: 1400 },
  { id: "draft", title: "Plan the split into accounts and profiles", status: "active" },
  { id: "write", title: "Write migration 0042_split_users" },
  { id: "dry", title: "Dry run on staging" },
];

let counter = 0;

export default defineComponent({
  name: "Example",
  setup() {
    const steps = shallowRef<SteerStep[]>(PLAN);
    const queue = shallowRef<SteerNote[]>([]);

    // The queued notes move into the next step, and that step is renamed in the same update.
    const timer = window.setTimeout(() => {
      const picked = queue.value;
      queue.value = [];
      steps.value = steps.value.map((step, at) => {
        if (at === 1) return { ...step, status: "done", duration: 2600 };
        if (at === 2) {
          return Object.assign({}, step, {
            title: TITLE_AFTER[step.id] ?? step.title,
            status: "active",
            startedAt: Date.now(),
            notes: picked.map((note) => Object.assign({}, note, { picked: "next" as const })),
          });
        }
        return step;
      });
    }, 2600);
    onUnmounted(() => window.clearTimeout(timer));

    const note = (text: string) => {
      counter += 1;
      queue.value = [...queue.value, { id: `n${counter}`, text }];
    };

    return () =>
      h("div", { style: { width: "100%", maxWidth: "480px" } }, [
        h(AgentSteering, {
          title: "Migrate users table",
          agent: "Claude Opus 5.5",
          steps: steps.value,
          queue: queue.value,
          status: "running",
          onQueue: note,
          onInterrupt: note,
          onRemove: (id: string) => {
            queue.value = queue.value.filter((item) => item.id !== id);
          },
        }),
      ]);
  },
});
