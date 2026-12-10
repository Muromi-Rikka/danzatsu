import { defineComponent, h, shallowRef } from "vue";
import {
  HandoffSwimlanes,
  type SwimLane,
  type SwimTask,
} from "@danzatsu/agent-ui-blocks-vue/handoff-swimlanes";

const LANES: SwimLane[] = [
  { id: "you", name: "You", kind: "person", role: "Owner" },
  { id: "planner", name: "Planner", role: "Splits the work" },
  { id: "coder", name: "Coder", role: "Writes code" },
  { id: "writer", name: "Writer", role: "Docs & changelog" },
  { id: "vercel", name: "Vercel", kind: "tool", role: "Deploys" },
];

const TASKS: SwimTask[] = [
  { id: "start", lane: "you", title: "Ship the billing fix", kind: "start", status: "done" },
  { id: "plan", lane: "planner", title: "Split into tasks", status: "done", duration: "14s" },
  {
    id: "fix",
    lane: "coder",
    title: "Fix invoice rounding",
    status: "active",
    after: ["plan"],
    detail: "Rounds once per invoice instead of per line – PR #482.",
  },
  {
    id: "notes",
    lane: "writer",
    title: "Draft the changelog",
    status: "active",
    after: ["plan"],
    detail: "Invoice totals now match your line items to the cent.",
  },
  {
    id: "approve",
    lane: "you",
    title: "Approve deploy",
    kind: "gate",
    status: "queued",
    after: ["fix", "notes"],
  },
  {
    id: "deploy",
    lane: "vercel",
    title: "Deploy to production",
    status: "queued",
    after: ["approve"],
  },
  { id: "end", lane: "you", title: "Shipped", kind: "end", status: "queued" },
];

export default defineComponent({
  name: "Example",
  setup() {
    const opened = shallowRef<string | null>(null);

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%" } }, [
        h(HandoffSwimlanes, {
          title: "Ship the billing fix",
          lanes: LANES,
          tasks: TASKS,
          onSelect: (task: SwimTask | null) => {
            opened.value = task?.title ?? null;
          },
        }),
        h("p", { style: { display: "grid", gap: "4px", padding: "0 4px" } }, [
          opened.value === null ? "Nothing is open yet – pick any box." : `Opened: ${opened.value}`,
        ]),
      ]);
  },
});
