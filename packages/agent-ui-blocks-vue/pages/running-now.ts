import { defineComponent, h, shallowRef } from "vue";
import { RunningNow, type RunningTask } from "@danzatsu/agent-ui-blocks-vue/running-now";

const initial: RunningTask[] = [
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
    id: "report",
    title: "Weekly report",
    step: "Drafting the summary",
    done: 1,
    total: 5,
    state: "running",
  },
  {
    id: "deps",
    title: "Dependency upgrade",
    step: "Paused · Running 212 tests",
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
];

export default defineComponent({
  name: "DzPage",
  setup() {
    const tasks = shallowRef(initial);
    const open = shallowRef(true);
    const patch = (id: string, state: RunningTask["state"]) => {
      tasks.value = tasks.value.map((task) => (task.id === id ? { ...task, state } : task));
    };

    return () =>
      h("div", { style: { display: "flex", justifyContent: "center", width: "100%" } }, [
        h(
          "div",
          {
            style: {
              flex: "none",
              width: "min(340px, calc(100vw - 32px))",
              minHeight: open.value ? "420px" : undefined,
            },
          },
          [
            h(RunningNow, {
              tasks: tasks.value,
              open: open.value,
              onOpenChange: (next: boolean) => {
                open.value = next;
              },
              align: "start",
              onPause: (id: string) => patch(id, "paused"),
              onResume: (id: string) => patch(id, "running"),
              onOpen: () => {},
              onOpenAll: () => {},
            }),
          ],
        ),
      ]);
  },
});
