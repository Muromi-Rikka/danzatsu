import { defineComponent, h, shallowRef } from "vue";
import { RunningNow, type RunningTask } from "@danzatsu/agent-ui-blocks-vue/running-now";

const INITIAL: RunningTask[] = [
  {
    id: "ingest",
    title: "Ingest pipeline",
    step: "Embedding chunks",
    done: 2,
    total: 4,
    state: "running",
  },
  {
    id: "refund",
    title: "Refund review",
    step: "Approve a $240 refund to Acme",
    done: 1,
    total: 3,
    state: "needs-you",
  },
  {
    id: "deps",
    title: "Dependency upgrade",
    step: "Running 212 tests",
    done: 1,
    total: 4,
    state: "paused",
  },
  {
    id: "leads",
    title: "Lead enrichment",
    step: "Loading 420 leads",
    done: 0,
    total: 6,
    state: "running",
  },
  {
    id: "report",
    title: "Weekly report",
    step: "Drafting the summary",
    done: 1,
    total: 5,
    state: "running",
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const tasks = shallowRef(INITIAL);
    const open = shallowRef(true);
    const notice = shallowRef<string | null>(null);

    const patch = (id: string, state: RunningTask["state"]) => {
      tasks.value = tasks.value.map((task) => (task.id === id ? { ...task, state } : task));
    };

    return () =>
      h("div", { style: { display: "grid", gap: "8px", width: "100%", maxWidth: "380px" } }, [
        h("div", { style: { minHeight: open.value ? "420px" : undefined } }, [
          h(RunningNow, {
            tasks: tasks.value,
            open: open.value,
            onOpenChange: (next: boolean) => {
              open.value = next;
            },
            align: "start",
            onPause: (id: string) => patch(id, "paused"),
            onResume: (id: string) => patch(id, "running"),
            onOpen: (id: string) => {
              const task = tasks.value.find((item) => item.id === id);
              const next = task ? `Opened “${task.title}”` : null;
              if (next) notice.value = notice.value === next ? null : next;
            },
            onOpenAll: () => {
              notice.value =
                notice.value === "Opened all background tasks"
                  ? null
                  : "Opened all background tasks";
            },
          }),
        ]),
        notice.value && h("p", { style: { margin: "0" } }, notice.value),
      ]);
  },
});
