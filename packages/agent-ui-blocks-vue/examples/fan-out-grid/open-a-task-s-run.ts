import { defineComponent, h, shallowRef } from "vue";
import { FanoutGrid, type FanoutTask } from "@danzatsu/agent-ui-blocks-vue/fan-out-grid";

const TASKS: FanoutTask[] = [
  {
    id: "t1",
    label: "northwind.io",
    status: "done",
    worker: "w3",
    start: 120,
    end: 2800,
    cost: 0.004,
    attempts: 1,
    result: "VP Sales · 240 employees",
  },
  {
    id: "t2",
    label: "lumen.ai",
    status: "done",
    worker: "w7",
    start: 180,
    end: 3400,
    cost: 0.006,
    attempts: 1,
    result: "Head of Growth · 80 employees",
  },
  {
    id: "t3",
    label: "harbor.dev",
    status: "done",
    worker: "w2",
    start: 260,
    end: 3900,
    cost: 0.005,
    attempts: 2,
    result: "CTO · 45 employees",
  },
  {
    id: "t4",
    label: "atlas.co",
    status: "retrying",
    worker: "w9",
    start: 600,
    attempts: 2,
    cost: 0.003,
    error: "Read timed out",
  },
  { id: "t5", label: "summit.com", status: "running", worker: "w4", start: 900, cost: 0.002 },
  {
    id: "t6",
    label: "quartz.io",
    status: "failed",
    worker: "w1",
    start: 1100,
    end: 2600,
    attempts: 2,
    cost: 0.002,
    error: "404 · no about page",
  },
  { id: "t7", label: "river.ai", status: "queued" },
  { id: "t8", label: "vertex.com", status: "queued" },
];

export default defineComponent({
  name: "Example",
  setup() {
    const picked = shallowRef<FanoutTask | null>(null);

    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "640px", maxWidth: "100%" } }, [
        h(FanoutGrid, {
          tasks: TASKS,
          job: "Enrich 240 leads",
          workers: 8,
          now: 2000,
          onSelect: (task: FanoutTask | null) => {
            picked.value = task;
          },
        }),
        h("p", { style: { margin: "0", padding: "0 4px" } }, [
          picked.value
            ? `Run ${picked.value.id} · ${picked.value.label} · ${picked.value.status}${
                picked.value.result
                  ? ` · ${picked.value.result}`
                  : picked.value.error
                    ? ` · ${picked.value.error}`
                    : ""
              }`
            : "Pick a task to open its run.",
        ]),
      ]);
  },
});
