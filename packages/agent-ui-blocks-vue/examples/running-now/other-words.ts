import { defineComponent, h, shallowRef } from "vue";
import { RunningNow, type RunningTask } from "@danzatsu/agent-ui-blocks-vue/running-now";

const INITIAL: RunningTask[] = [
  {
    id: "refund",
    title: "Refund review",
    step: "Approve a $240 refund to Acme",
    done: 1,
    total: 3,
    state: "needs-you",
  },
  {
    id: "ingest",
    title: "Ingest pipeline",
    step: "Embedding chunks",
    done: 2,
    total: 4,
    state: "running",
  },
  {
    id: "docs",
    title: "Evalkit docs",
    step: "Published 14 pages",
    done: 3,
    total: 3,
    state: "done",
  },
  {
    id: "deps",
    title: "Dependency upgrade",
    step: "Running 212 tests",
    done: 1,
    total: 4,
    state: "paused",
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const tasks = shallowRef(INITIAL);
    const open = shallowRef(true);

    const patch = (id: string, state: RunningTask["state"]) => {
      tasks.value = tasks.value.map((task) => (task.id === id ? { ...task, state } : task));
    };

    return () =>
      h("div", { style: { width: "100%", maxWidth: "380px" } }, [
        h("div", { style: { minHeight: open.value ? "420px" : undefined } }, [
          h(RunningNow, {
            tasks: tasks.value,
            open: open.value,
            onOpenChange: (next: boolean) => {
              open.value = next;
            },
            align: "start",
            labels: {
              title: "Agents",
              attention: "waiting",
              attentionBadge: "Waiting",
              openAll: "All agents",
            },
            onPause: (id: string) => patch(id, "paused"),
            onResume: (id: string) => patch(id, "running"),
          }),
        ]),
      ]);
  },
});
