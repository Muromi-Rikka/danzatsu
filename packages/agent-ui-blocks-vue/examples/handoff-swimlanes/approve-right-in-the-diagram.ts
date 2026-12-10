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
  { id: "reviewer", name: "Reviewer", role: "Reviews PRs" },
  { id: "vercel", name: "Vercel", kind: "tool", role: "Deploys" },
];

const BASE: SwimTask[] = [
  { id: "start", lane: "you", title: "Ship the billing fix", kind: "start", status: "done" },
  { id: "plan", lane: "planner", title: "Split into tasks", status: "done", duration: "14s" },
  {
    id: "fix",
    lane: "coder",
    title: "Fix invoice rounding",
    status: "done",
    after: ["plan"],
    duration: "2m 40s",
  },
  {
    id: "notes",
    lane: "writer",
    title: "Draft the changelog",
    status: "done",
    after: ["plan"],
    duration: "38s",
  },
  {
    id: "review",
    lane: "reviewer",
    title: "Review PR #482",
    status: "done",
    after: ["fix"],
    duration: "1m 05s",
  },
  {
    id: "approve",
    lane: "you",
    title: "Approve deploy",
    kind: "gate",
    status: "waiting",
    after: ["notes", "review"],
    detail: "PR #482 and the changelog are ready to go out together.",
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
    const decision = shallowRef<"waiting" | "allowed" | "rejected">("waiting");

    const tasks = () =>
      BASE.map((task): SwimTask => {
        if (task.id === "approve") {
          const status =
            decision.value === "allowed"
              ? "done"
              : decision.value === "rejected"
                ? "failed"
                : "waiting";
          return Object.assign({}, task, { status });
        }
        if (task.id === "deploy") {
          const status =
            decision.value === "allowed"
              ? "active"
              : decision.value === "rejected"
                ? "skipped"
                : "queued";
          return Object.assign({}, task, { status });
        }
        return task;
      });

    return () =>
      h("div", { style: { display: "grid", gap: "10px", width: "100%" } }, [
        h(HandoffSwimlanes, {
          title: "Ship the billing fix",
          lanes: LANES,
          tasks: tasks(),
          onApprove: () => {
            decision.value = "allowed";
          },
          onReject: () => {
            decision.value = "rejected";
          },
        }),
        h("p", { style: { display: "grid", gap: "4px", padding: "0 4px" } }, [
          decision.value === "waiting"
            ? "The gate is waiting for you – open it to approve or reject."
            : decision.value === "allowed"
              ? "Approved – deploy is running."
              : "Rejected – deploy was skipped.",
        ]),
      ]);
  },
});
